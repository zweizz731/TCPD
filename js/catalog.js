/* TCPD-V7.54 */
'use strict';

// 清單共用的圖片、名稱編輯與辨識
const createCatalog = app => {
  const { shared } = app;
  const { $, esc } = app.core;
  const { can } = app.permissions;
  const { openModal, fieldError } = app.navigation;

  function catalogImageValue(v) {
    if (
      typeof v !== 'string' ||
      v.length > 250000 ||
      (v &&
        !app.images.localRefByImage.has(v) &&
        !/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(v))
    )
      throw Error('圖例資料無效。');
    return v;
  }

  async function prepareUniformImage(file, maxSide = 1000) {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
      throw Error('請選擇 PNG、JPG 或 WebP 圖片。');
    if (file.size > 20 * 1024 * 1024) throw Error('單張原始圖片不得超過 20 MB。');
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      try {
        await img.decode();
      } catch {
        throw Error('無法讀取圖片，請重新選擇。');
      }
      if (!img.naturalWidth || !img.naturalHeight) throw Error('圖片無效。');
      const canvas = document.createElement('canvas');
      let limit = maxSide;
      while (limit >= (maxSide < 1000 ? 80 : 160)) {
        const scale = Math.min(1, limit / Math.max(img.naturalWidth, img.naturalHeight));
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        for (const q of [0.84, 0.7, 0.55, 0.4]) {
          const result = canvas.toDataURL('image/webp', q);
          const supported = result.startsWith('data:image/webp;base64,') ||
            (maxSide < 1000 && result.startsWith('data:image/png;base64,'));
          if (supported && result.length <= 85000) return result;
        }
        limit = Math.floor(limit * 0.8);
      }
      throw Error('圖片仍過大，請先縮小後再上傳。');
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  let ocrLibraryPromise;

  function getOcrLibrary() {
    if (window.Tesseract?.createWorker) return Promise.resolve(window.Tesseract);
    if (!ocrLibraryPromise) {
      ocrLibraryPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
        const timer = setTimeout(() => {
          script.remove();
          reject(Error('辨識模組下載逾時，請檢查網路。'));
        }, 20000);
        script.onload = () => {
          clearTimeout(timer);
          window.Tesseract?.createWorker ? resolve(window.Tesseract) : reject(Error('辨識模組無法啟動。'));
        };
        script.onerror = () => {
          clearTimeout(timer);
          script.remove();
          reject(Error('無法下載辨識模組，請檢查網路。'));
        };
        document.head.append(script);
      }).catch(e => {
        ocrLibraryPromise = null;
        throw e;
      });
    }
    return ocrLibraryPromise;
  }

  function cleanCatalogName(text, kind) {
    const lines = String(text || '')
      .split(/\r?\n/)
      .map(x =>
        x
          .trim()
          .replace(/^[|｜\s]+|[|｜\s]+$/g, '')
          .replace(/\s*[$＄]\s*\d[\d,.]*\s*$/, '')
          .trim()
      )
      .filter(
        x =>
          x &&
          /[A-Za-z\u3400-\u9fff]/.test(x) &&
          !/^(?:[ABCD]\s*級車|新市民車|\d+\s*存貨|\d+(?:\.\d+)?\s*(?:kg|g))$/i.test(x)
      );
    let name = lines.at(-1) || '';
    if (kind === 'equipment') name = name.replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g, '$1');
    return name.slice(0, 100);
  }

  async function recognizeCatalogImage(file, kind, onProgress) {
    const lib = await getOcrLibrary();
    let worker;
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const w = img.naturalWidth,
        h = img.naturalHeight;
      const canvas = document.createElement('canvas');
      const y = Math.floor(h * 0.73),
        cw = kind === 'vehicle' ? Math.floor(w * 0.79) : w,
        ch = h - y;
      const scale = Math.min(5, Math.max(1, 100 / ch));
      canvas.width = Math.max(1, Math.round(cw * scale));
      canvas.height = Math.max(1, Math.round(ch * scale));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, y, cw, ch, 0, 0, canvas.width, canvas.height);
      worker = await lib.createWorker(kind === 'vehicle' ? 'eng' : ['chi_tra', 'eng'], 1, {
        logger: m =>
          onProgress(
            m.status === 'recognizing text'
              ? '正在辨識名稱 ' + Math.round(m.progress * 100) + '%'
              : '正在載入文字辨識模組…'
          ),
      });
      await worker.setParameters({ tessedit_pageseg_mode: '7' });
      let result = await worker.recognize(canvas);
      let name = cleanCatalogName(result.data.text, kind);
      if (!name || result.data.confidence < 45) {
        await worker.setParameters({ tessedit_pageseg_mode: '6' });
        const alt = await worker.recognize(canvas);
        const n = cleanCatalogName(alt.data.text, kind);
        if (n && (!name || alt.data.confidence > result.data.confidence)) {
          name = n;
          result = alt;
        }
      }
      return { name, confidence: result.data.confidence };
    } finally {
      URL.revokeObjectURL(url);
      if (worker) await worker.terminate().catch(() => {});
    }
  }

  function catalogEntryModal(kind, item, onSave) {
    if (!shared.isAdmin) return;
    const vehicle = kind === 'vehicle',
      label = vehicle ? '車輛' : '物品';
    let image = item?.image || '',
      seq = 0,
      processing = false,
      originalFile = null;
    const epoch = shared.accessEpoch;
    openModal(
      vehicle ? 'FLEET / IMAGE ENTRY' : 'EQUIPMENT / IMAGE ENTRY',
      `${item ? '編輯' : '新增'}${label}`,
      `<div class="catalog-entry"><label class="field">${label}圖例</label><div id="catalogPaste" class="catalog-paste" tabindex="0" role="button" aria-label="點擊後按 Ctrl+V 貼上圖片"><img id="catalogPreview" alt="${label}預覽" ${image ? `src="${esc(image)}"` : 'hidden'}><span id="catalogPlaceholder" ${image ? 'hidden' : ''}>點擊此處，再按 Ctrl + V 貼上圖片<br>或拖曳圖片到此處</span></div><div class="actions catalog-upload-actions"><button type="button" id="catalogUpload">上傳圖片</button><button type="button" id="catalogRecognize" ${image ? '' : 'disabled'}>重新辨識名稱</button><button type="button" id="catalogSkip" hidden>停止辨識（保留圖片）</button><button type="button" id="catalogRemove" class="danger" ${image ? '' : 'disabled'}>移除圖片</button></div><input type="file" id="catalogFile" accept="image/png,image/jpeg,image/webp" hidden><div id="catalogStatus" class="sub" role="status">建議一次貼上一張包含底部名稱的完整遊戲道具／車輛卡片。文字辨識需要網路載入模組，辨識在瀏覽器內進行。</div><label class="field">${label}名稱（自動辨識，可修改）<input id="catalogName" required maxlength="100" value="${esc(item?.name ?? '')}" placeholder="圖片載入後自動帶入名稱"></label>${vehicle ? `<label class="field">車輛級別<select id="catalogGrade" required><option value="" disabled ${!item && shared.vehicleFilter === 'all' ? 'selected' : ''}>請選擇級別</option>${['A', 'B', 'C', 'D'].map(g => `<option value="${g}" ${(item?.grade ?? shared.vehicleFilter) === g ? 'selected' : ''}>${g} 級車</option>`).join('')}</select></label>` : app.equipment.itemCategoryField(item)}<p class="sub">辨識完成後確認名稱，再按儲存；無法辨識時可自行修正。圖片可離線顯示。</p></div>`,
      () => {
        if (!shared.isAdmin || epoch !== shared.accessEpoch || processing) return;
        const name = $('catalogName').value.trim();
        if (!name) return fieldError('請確認辨識出的名稱。');
        const record = { name, image };
        let created;
        if (vehicle) {
          record.grade = $('catalogGrade').value;
          if (!['A', 'B', 'C', 'D'].includes(record.grade)) return fieldError('請選擇車輛級別。');
        } else {
          if (!can('equipment')) return;
          const category = $('catalogCategory').value;
          if (category === 'new') {
            created = app.equipment.readCategory();
            if (!created) return;
          }
          record.category =
            created?.id ?? (category === 'auto' ? app.equipment.defaultItemCategory({ name }) : category);
        }
        onSave(record, created);
      }
    );
    if (!vehicle)
      $('catalogCategory').onchange = () => {
        const creating = $('catalogCategory').value === 'new',
          input = $('equipmentCategoryName');
        $('categoryNameField').hidden = !creating;
        input.disabled = !creating;
        input.required = creating;
        $('formError').hidden = true;
        if (creating) input.focus();
      };
    const box = $('catalogPaste'),
      status = $('catalogStatus'),
      nameInput = $('catalogName'),
      saveButton = $('modalSave');
    let nameVersion = 0;
    nameInput.addEventListener('input', () => nameVersion++);
    const alive = n =>
      shared.isAdmin &&
      epoch === shared.accessEpoch &&
      $('modal').open &&
      $('catalogPaste') === box &&
      seq === n;
    const setBusy = b => {
      processing = b;
      saveButton.disabled = b;
      const retry = $('catalogRecognize');
      if (retry) retry.disabled = b || !image;
      const skip = $('catalogSkip');
      if (skip) skip.hidden = !b || !image;
    };
    const display = () => {
      $('catalogPreview').hidden = !image;
      $('catalogPlaceholder').hidden = !!image;
      if (image) $('catalogPreview').src = image;
      else $('catalogPreview').removeAttribute('src');
      $('catalogRemove').disabled = !image;
      $('catalogRecognize').disabled = !image || processing;
      $('catalogSkip').hidden = !processing || !image;
    };
    async function recognize(file, n, version) {
      try {
        const result = await recognizeCatalogImage(file, kind, msg => {
          if (alive(n)) status.textContent = msg;
        });
        if (!alive(n)) return;
        if (result.name) {
          if (nameVersion === version) {
            nameInput.value = result.name;
            status.textContent = `已辨識：${result.name}（請確認文字是否正確）`;
          } else status.textContent = `辨識結果：${result.name}；保留你手動修改的名稱。`;
        } else status.textContent = '未辨識到名稱，請重新截取含名稱的卡片，或手動輸入。';
      } catch (e) {
        if (alive(n)) status.textContent = '圖片已保留，名稱辨識失敗：' + e.message + ' 可手動輸入名稱。';
      } finally {
        if (alive(n)) setBusy(false);
      }
    }
    async function receive(file) {
      if (!file || !shared.isAdmin || epoch !== shared.accessEpoch) return;
      const n = ++seq,
        version = nameVersion;
      setBusy(true);
      status.textContent = '正在讀取圖片…';
      try {
        const prepared = await prepareUniformImage(file);
        if (!alive(n)) return;
        image = prepared;
        originalFile = file;
        display();
        if (!vehicle && nameInput.value.trim()) {
          setBusy(false);
          status.textContent = '已更新圖片並保留名稱。若要讀取圖片文字，請按「重新辨識名稱」。';
          return;
        }
        await recognize(file, n, version);
      } catch (e) {
        if (alive(n)) {
          status.textContent = e.message;
          setBusy(false);
        }
      }
    }
    box.onclick = () => box.focus();
    box.addEventListener('dragover', e => e.preventDefault());
    box.addEventListener('drop', e => {
      e.preventDefault();
      receive(e.dataTransfer.files[0]);
    });
    $('catalogFile').onchange = e => {
      const f = e.target.files[0];
      e.target.value = '';
      receive(f);
    };
    $('catalogUpload').onclick = () => $('catalogFile').click();
    $('catalogSkip').onclick = () => {
      seq++;
      setBusy(false);
      status.textContent = '已停止等待辨識，圖片已保留，可手動輸入名稱。';
    };
    $('catalogRemove').onclick = () => {
      seq++;
      image = '';
      originalFile = null;
      setBusy(false);
      display();
      status.textContent = '已移除圖片。';
    };
    $('catalogRecognize').onclick = async () => {
      if (!image || processing) return;
      const n = ++seq,
        version = nameVersion;
      setBusy(true);
      try {
        const file = originalFile || (await (await fetch(image)).blob());
        if (alive(n)) await recognize(file, n, version);
      } catch (e) {
        if (alive(n)) {
          status.textContent = '無法讀取圖片，請重新上傳。';
          setBusy(false);
        }
      }
    };
    $('modalBody').onpaste = e => {
      if ($('catalogPaste') !== box || !shared.isAdmin) return;
      const file =
        Array.from(e.clipboardData?.items || [])
          .find(i => i.kind === 'file' && i.type.startsWith('image/'))
          ?.getAsFile() || Array.from(e.clipboardData?.files || []).find(f => f.type.startsWith('image/'));
      if (file) {
        e.preventDefault();
        receive(file);
      }
    };
    box.focus();
    display();
  }

  return Object.freeze({ catalogImageValue, prepareUniformImage, catalogEntryModal });
};
