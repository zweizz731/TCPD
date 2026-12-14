/* TCPD-V7.57 */
'use strict';

// 圖片識別碼、舊檔相容及復原包靜態檔案
const createImages = app => {
  const { shared } = app;
  const { can } = app.permissions;

  // 鍵盤貼上直接取用事件裡的圖片。只有按下「貼上圖片」才向瀏覽器要求讀取剪貼簿。
  const pasteHint = '請按 Ctrl + V 或 ⌘ + V 貼上，或選擇圖片檔案。';
  const noImage = '剪貼簿中沒有圖片，請先複製圖片本身或螢幕截圖。';
  const formats = ['image/png', 'image/jpeg', 'image/webp'];

  async function readClipboardImage() {
    let items;
    try {
      items = await navigator.clipboard.read();
    } catch {
      throw Error('無法讀取剪貼簿。' + pasteHint);
    }
    for (const item of items) {
      const type = formats.find(t => item.types.includes(t));
      if (type) {
        try {
          return await item.getType(type);
        } catch {
          throw Error('無法讀取剪貼簿圖片。' + pasteHint);
        }
      }
    }
    if (items.some(item => item.types.some(type => type.startsWith('image/'))))
      throw Error('請貼上 PNG、JPG 或 WebP 圖片。');
    throw Error(noImage);
  }

  function bindImagePaste({ button, zone, scope = zone, receive, report, isCurrent }) {
    button.onclick = () => {
      if (button.disabled || !isCurrent()) return;
      zone.focus({ preventScroll: true });
      if (!navigator.clipboard?.read) return report(pasteHint);
      receive(readClipboardImage());
    };
    scope.onpaste = e => {
      if (e.defaultPrevented || !isCurrent()) return;
      const clip = e.clipboardData;
      // 同時帶有文字和圖像的內容，優先保留文字欄位的原生貼上行為。
      if (e.target.matches('input,textarea,[contenteditable]') && clip?.getData('text/plain')) return;
      const file = Array.from(clip?.items || [])
        .find(item => item.kind === 'file' && item.type.startsWith('image/'))?.getAsFile()
        || Array.from(clip?.files || []).find(f => f.type.startsWith('image/'));
      if (!file) {
        if (zone.contains(e.target)) report(noImage);
        return;
      }
      e.preventDefault();
      if (!button.disabled) receive(file);
    };
  }

  // Only local storage deduplicates unchanged embedded images; JSON exports still include complete images.
  const localImageByRef = new Map(),
    localRefByImage = new Map();

  for (const [group, records] of [
    ['base', app.seeds.BASE_UNIFORM_SEED],
    ...Object.entries(app.seeds.DEPT_UNIFORM_SEED),
  ])
    for (const [j, u] of records.entries())
      for (const [i, src] of u.images.entries())
        if (src) {
          const ref = '@tcpd-seed-img:' + group + ':' + j + ':' + i;
          localImageByRef.set(ref, src);
          if (!localRefByImage.has(src)) localRefByImage.set(src, ref);
        }

  for (const [group, records] of [
    ['equipment', app.seeds.EQUIPMENT_CATALOG],
    ['vehicle', app.seeds.VEHICLE_CATALOG],
  ])
    for (const [i, v] of records.entries()) {
      const ref = '@tcpd-seed-img:' + group + ':' + i;
      localImageByRef.set(ref, v.image);
      if (!localRefByImage.has(v.image)) localRefByImage.set(v.image, ref);
    }

  // V7.29：雲端仍使用原來的 @tcpd-seed-img 識別碼，只有畫面使用相對路徑。
  function mapImageFields(key, value, convert) {
    if (key === 'images' && Array.isArray(value)) return value.map(convert);
    if (key === 'image' && typeof value === 'string') return convert(value);
    return value;
  }

  function encodeLocalData(x) {
    return JSON.stringify(x, (key, value) =>
      mapImageFields(key, value, src => localRefByImage.get(src) || src)
    );
  }

  function decodeLocalData(raw) {
    return JSON.parse(raw, (key, value) =>
      mapImageFields(key, value, src => localImageByRef.get(src) || src)
    );
  }

  async function imageDigest(bytes) {
    const result = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(result), n => n.toString(16).padStart(2, '0')).join('');
  }

  // V7.28 匯出檔內的原始圖片，依內容還原識別碼。自訂圖片維持原值。
  async function identifySeedImages(state) {
    if (!globalThis.crypto?.subtle) return state;
    const candidates = new Set();
    const raw = JSON.stringify(state, (key, value) =>
      mapImageFields(key, value, src => {
        if (typeof src === 'string' && src.startsWith('data:image/webp;base64,')) candidates.add(src);
        return src;
      })
    );
    if (!candidates.size) return state;
    const byDigest = new Map(
      [...localRefByImage.keys()].map(path => [path.split('-').pop().split('.')[0], path])
    );
    const paths = new Map();
    for (const src of candidates) {
      const bytes = Uint8Array.from(atob(src.split(',')[1]), c => c.charCodeAt(0));
      const path = byDigest.get(await imageDigest(bytes));
      if (path) paths.set(src, path);
    }
    return paths.size
      ? JSON.parse(raw, (k, v) => mapImageFields(k, v, src => paths.get(src) || src))
      : state;
  }

  async function readSiteFile(path) {
    const response = await fetch(path, { cache: 'no-cache' });
    if (!response.ok) throw Error('無法讀取網站檔案：' + path);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (!bytes.length) throw Error('網站檔案為空：' + path);
    if (
      path.startsWith('assets/') &&
      globalThis.crypto?.subtle &&
      !path.includes('-' + (await imageDigest(bytes)) + '.')
    ) {
      throw Error('圖片內容與版本不符，請重新整理後再匯出。');
    }
    return bytes;
  }

  // 只從內建清單取得圖片，備份檔提供的字串不能用來指定下載網址。
  async function backupJSON(state, files) {
    const refs = new Set();
    const raw = JSON.stringify(state, (key, value) =>
      mapImageFields(key, value, src => {
        const ref = localRefByImage.get(src);
        if (ref) refs.add(ref);
        return ref || src;
      })
    );
    const embedded = new Map();
    await Promise.all(
      [...refs].map(async ref => {
        const path = localImageByRef.get(ref);
        const bytes = files ? files[path] : await readSiteFile(path);
        let binary = '';
        for (let i = 0; i < bytes.length; i += 8192)
          binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
        embedded.set(ref, 'data:image/webp;base64,' + btoa(binary));
      })
    );
    const result = JSON.parse(raw, (key, value) =>
      mapImageFields(key, value, src => embedded.get(src) || src)
    );
    return JSON.stringify(result, null, 2);
  }

  async function downloadSnapshot(state, name) {
    const epoch = shared.accessEpoch;
    try {
      const content = await backupJSON(state);
      if (epoch !== shared.accessEpoch || !can('export') || !shared.authToken) return;
      app.archives.downloadV7(content, name);
      app.navigation.notify('已開始匯出備份');
    } catch (err) {
      if (epoch === shared.accessEpoch) app.navigation.notify('匯出失敗，請確認網路連線並重新整理後再試。');
    }
  }

  // 離線或同步失敗時不必等待網路，即可下載含內建圖片識別碼的草稿。
  function draftJSON(state) {
    return JSON.stringify(JSON.parse(encodeLocalData(state)), null, 2);
  }

  async function recoveryFiles(version) {
    const paths = new Set([
      ...localRefByImage.keys(),
      ...app.seeds.rankInsignias.filter(Boolean),
      ...Object.values(app.station.assets()),
    ]);
    const files = {};
    await Promise.all(
      [...paths].map(async path => {
        if (!/^assets\/[a-z]+\/[a-z0-9-]+\.(png|webp)$/.test(path)) throw Error('網站圖片路徑無效。');
        files[path] = await readSiteFile(path);
      })
    );
    // 依網站版號核對樣式與腳本，避免部署切換時匯出混合版本。

    const links = [
      document.getElementById('tcpdStyles'),
      ...document.querySelectorAll('script[data-tcpd]'),
    ];
    await Promise.all(
      links.map(async el => {
        const url = el.getAttribute('src') || el.getAttribute('href');
        const [path, query] = url.split('?');
        if (!/^(css\/style\.css|js\/[a-z-]+\.js)$/.test(path) || query !== 'v=' + version) {
          throw Error('網站檔案版本不同，請重新整理後再匯出。');
        }
        const bytes = await readSiteFile(url);
        if (!new TextDecoder().decode(bytes.subarray(0, 64)).startsWith('/* TCPD-V' + version + ' */')) {
          throw Error('網站檔案版本不同，請重新整理後再匯出。');
        }
        files[path] = bytes;
      })
    );
    return files;
  }

  return Object.freeze({
    bindImagePaste,
    localRefByImage,
    encodeLocalData,
    decodeLocalData,
    identifySeedImages,
    backupJSON,
    downloadSnapshot,
    draftJSON,
    recoveryFiles,
  });
};
