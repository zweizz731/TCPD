/* TCPD-V7.69 */
'use strict';

// 檢查部署版本，編輯中暫緩重新載入
const startVersionWatcher = () => {
  'use strict';
  if (!/^https?:$/.test(location.protocol)) return;
  const versionPattern = /<!--\s*TCPD-V([0-9]+(?:\.[0-9]+){1,3})\s*-->/i;
  const marker =
    Array.from(document.childNodes)
      .filter(n => n.nodeType === 8)
      .map(n => n.textContent.match(/^\s*TCPD-V([0-9]+(?:\.[0-9]+){1,3})\s*$/i)?.[1])
      .find(Boolean) || document.querySelector('meta[name="tcpd-site-version"]')?.content;
  // Compare numeric version components, never deployment response headers.
  const parseVersion = value => {
    if (typeof value !== 'string' || !/^[0-9]+(?:\.[0-9]+){1,3}$/.test(value)) return null;
    const parts = value.split('.').map(Number);
    return parts.every(Number.isSafeInteger) ? parts : null;
  };
  const loadedVersion = parseVersion(marker);
  if (!loadedVersion) return;
  const compareVersion = (a, b) => {
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const left = a[i] || 0, right = b[i] || 0;
      if (left !== right) return left > right ? 1 : -1;
    }
    return 0;
  };
  const fine = new URL(location.href).searchParams.has('tcpd_fine');
  const CHECK_MS = 60000;
  let busy = false,
    lastCheck = 0,
    candidate = null,
    pending = null,
    dialog = null,
    banner = null,
    showTimer = null;
  const checkURL = () => {
    const u = new URL(location.href);
    u.search = '';
    u.hash = '';
    u.searchParams.set('_tcpd_version_check', String(Date.now()));
    return u.href;
  };
  function safeToPrompt() {
    try {
      return (
        !window.tcpdSiteUpdateBlocked?.() &&
        !document.querySelector('dialog[open]:not(#tcpdSiteUpdateDialog)')
      );
    } catch {
      return false;
    }
  }
  function ensureBanner() {
    if (banner) return;
    banner = document.createElement('div');
    banner.id = 'tcpdSiteUpdateBanner';
    banner.setAttribute('role', 'status');
    banner.textContent = '網站已有新版本，請先完成目前操作及雲端同步。';
    document.body.append(banner);
  }
  function display() {
    if (!pending || dialog?.open) return;
    if (!safeToPrompt()) {
      ensureBanner();
      if (showTimer === null)
        showTimer = setTimeout(() => {
          showTimer = null;
          display();
        }, 2000);
      return;
    }
    banner?.remove();
    banner = null;
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.id = 'tcpdSiteUpdateDialog';
      dialog.setAttribute('aria-labelledby', 'tcpdSiteUpdateTitle');
      dialog.setAttribute('aria-describedby', 'tcpdSiteUpdateText');
      dialog.innerHTML =
        '<h2 id="tcpdSiteUpdateTitle">網頁更新通知</h2><p id="tcpdSiteUpdateText">網頁已更新，點擊確認後重新整理以套用更新，如造成困擾很抱歉！</p>' +
        (fine ? '<p class="tcpd-update-extra">重新整理會清空目前計算器的案件資料。</p>' : '') +
        '<button type="button" id="tcpdSiteUpdateConfirm">確認</button>';
      dialog.addEventListener('cancel', e => e.preventDefault());
      dialog.querySelector('button').addEventListener('click', () => {
        if (!safeToPrompt()) {
          dialog.close();
          display();
          return;
        }
        dialog.querySelector('button').disabled = true;
        const u = new URL(location.href);
        u.searchParams.set('_tcpd_update', String(Date.now()));
        location.replace(u.href);
      });
      document.body.append(dialog);
    }
    dialog.showModal();
    dialog.querySelector('button').focus();
  }
  async function readPrefix(response) {
    if (!response.body) return (await response.text()).slice(0, 2048);
    const reader = response.body.getReader(),
      decoder = new TextDecoder();
    let text = '';
    try {
      while (text.length < 2048) {
        const { done, value } = await reader.read();
        if (done) break;
        text += decoder.decode(value, { stream: true });
        if (versionPattern.test(text)) break;
      }
      return text.slice(0, 2048);
    } finally {
      try {
        await reader.cancel();
      } catch {}
    }
  }
  async function check(force = false) {
    if (pending) {
      display();
      return;
    }
    if (navigator.onLine === false) {
      candidate = null;
      return;
    }
    if (busy || (!force && Date.now() - lastCheck < 5000)) return;
    busy = true;
    lastCheck = Date.now();
    const controller = new AbortController(),
      timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(checkURL(), {
        method: 'GET',
        headers: { Range: 'bytes=0-2047' },
        cache: 'no-store',
        credentials: 'same-origin',
        signal: controller.signal,
      });
      if (!response.ok) {
        candidate = null;
        return;
      }
      const prefix = await readPrefix(response);
      const found = prefix.match(versionPattern)?.[1];
      const remoteVersion = parseVersion(found);
      if (!remoteVersion || compareVersion(remoteVersion, loadedVersion) <= 0 || navigator.onLine === false) {
        candidate = null;
        return;
      }
      // Two independent successful requests must agree on a newer formal version.
      if (candidate !== found) {
        candidate = found;
        return;
      }
      pending = found;
      candidate = null;
      display();
    } catch {
      candidate = null;
      /* Offline or transient deployment failure: retry, do not show a false update. */
    } finally {
      clearTimeout(timeout);
      busy = false;
    }
  }
  const css = document.createElement('style');
  css.textContent = `#tcpdSiteUpdateDialog{box-sizing:border-box;width:min(440px,calc(100vw - 32px));max-width:calc(100vw - 32px);max-height:calc(100dvh - 32px);margin:auto;padding:24px;border:1px solid #a9956b;border-radius:12px;background:#202a30;color:#f0eee7;box-shadow:0 16px 70px #0009;font:16px/1.65 system-ui,sans-serif}#tcpdSiteUpdateDialog::backdrop{background:#000a}#tcpdSiteUpdateDialog h2{color:#dfc487;font-size:21px;margin:0 0 12px}#tcpdSiteUpdateDialog p{margin:0 0 18px;overflow-wrap:anywhere}#tcpdSiteUpdateDialog .tcpd-update-extra{font-size:14px;color:#e5c69a}#tcpdSiteUpdateDialog button{display:block;width:100%;padding:10px 16px;background:#b7a071;border:1px solid #c7b185;border-radius:6px;color:#161c20;font:600 16px system-ui;cursor:pointer}#tcpdSiteUpdateBanner{position:fixed;bottom:16px;left:50%;transform:translateX(-50%);z-index:9999;width:max-content;max-width:calc(100vw - 32px);padding:10px 16px;border:1px solid #a9956b;border-radius:6px;background:#202a30;color:#e8d3a5;font:14px/1.5 system-ui;pointer-events:none}`;
  document.head.append(css);
  // Strip only our cache-busting navigation parameter, retaining calculator route and other query fields.
  const current = new URL(location.href);
  if (current.searchParams.has('_tcpd_update')) {
    current.searchParams.delete('_tcpd_update');
    try {
      history.replaceState(history.state, '', current.href);
    } catch {}
  }
  setInterval(() => void check(true), CHECK_MS);
  window.addEventListener('focus', () => void check());
  window.addEventListener('offline', () => { candidate = null; });
  window.addEventListener('online', () => void check());
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void check();
  });
  void check(true);
};
