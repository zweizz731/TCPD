/* TCPD-V7.39 */
'use strict';

// 名冊跑馬燈與預覽共用相同的移動速度，文字較長時只延長播放時間。
const createTicker = app => {
  const { shared } = app;
  const { $ } = app.core;
  const defaults = { text: '在下方搜尋欄輸入警員姓名或編號，即可快速查詢名冊。', speed: 32 };
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduceMotion.matches;
  let current = null;
  let revision = 0;

  const editable = () =>
    shared.isAdmin && ['standard', 'full'].includes(shared.adminLevel) &&
    !!shared.authToken && !shared.offlineMode;

  const speaker = `<svg class="ticker-icon" width="18" height="18" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"
    aria-hidden="true"><path d="M3 9h4l11-5v15L7 14H3zM7 9v5l2 6h3l-2-5M21 9v5"/></svg>`;

  function play(track, message, speed, stopped) {
    const line = track.firstElementChild;
    line.getAnimations().forEach(animation => animation.cancel());
    line.textContent = message;
    track.classList.toggle('ticker-static', stopped);
    if (!message || stopped || !track.clientWidth) return;
    const width = track.clientWidth, length = line.offsetWidth;
    // 首次顯示時已有文字可讀，之後每一輪從右側完整進場。
    const start = Math.max((width - length) / 2, Math.min(80, width / 5));
    line.animate(
      [{ transform: `translateX(${width}px)` }, { transform: `translateX(-${length}px)` }],
      { duration: (width + length) * 1000 / speed, delay: (start - width) * 1000 / speed,
        iterations: Infinity, easing: 'linear' }
    );
  }

  function refresh() {
    const bar = $('rosterTicker');
    if (!bar) return;
    const message = current?.text;
    bar.hidden = !message && !editable();
    if (bar.hidden) return;
    const toggle = $('tickerToggle');
    toggle.hidden = !message;
    toggle.title = paused ? '播放跑馬燈' : '暫停並顯示全文';
    toggle.setAttribute('aria-label', toggle.title);
    toggle.classList.toggle('ticker-paused', paused);
    bar.classList.toggle('ticker-empty', !message);
    play(bar.querySelector('.ticker-track'), message || '尚未設定跑馬燈', current?.speed, paused || !message);
  }

  function mount(panel) {
    const bar = document.createElement('div');
    bar.id = 'rosterTicker';
    bar.className = 'ticker-bar';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', '名冊跑馬燈');
    bar.innerHTML = speaker + `<div class="ticker-track"><span></span></div>
      <button id="tickerToggle" type="button"></button>` +
      (editable() ? '<button type="button" id="tickerEdit" aria-label="編輯跑馬燈">編輯</button>' : '');
    panel.prepend(bar);
    $('tickerToggle').onclick = () => {
      paused = !paused;
      refresh();
    };
    if (editable()) $('tickerEdit').onclick = edit;
    refresh();
  }

  // 設定每 10 秒刷新。內容與速度沒有改變時保留正在播放的位置。
  function sync(payload) {
    if (!payload?.config || !Number.isSafeInteger(payload.revision) || payload.revision < revision) return;
    const next = payload.config.roster_ticker ?? defaults;
    if (typeof next.text !== 'string' || Array.from(next.text).length > 300 ||
        !Number.isInteger(next.speed) || next.speed < 16 || next.speed > 80) return;
    revision = payload.revision;
    if (next.text === current?.text && next.speed === current.speed) return;
    current = next;
    refresh();
  }

  async function edit() {
    if (!editable()) return;
    const token = shared.authToken, epoch = shared.accessEpoch;
    const dialog = app.settings.makeV78Dialog('tickerDialog', '編輯跑馬燈');
    const valid = () => dialog.open && editable() && token === shared.authToken && epoch === shared.accessEpoch;
    const body = dialog.querySelector('[data-v78-body]');
    body.textContent = '讀取跑馬燈中…';
    try {
      const result = await app.supabase.cloudRPC('tcpd_system_settings', {}, token);
      if (!valid()) return;
      sync(result);
      if (!current || !revision) throw Error('請稍後重新開啟。');
    } catch (err) {
      if (valid()) body.textContent = '讀取失敗，請關閉後再試。';
      return;
    }
    const initial = current, expected = revision;
    body.innerHTML = `<form id="tickerForm">
      <label class="field">跑馬燈內容<textarea name="message" rows="3" maxlength="300"
        placeholder="輸入要在名冊上方顯示的文字"></textarea>
        <span class="sub">最多 300 字，留空儲存即可隱藏跑馬燈。</span></label>
      <label class="field"><span>捲動速度 <output id="tickerSpeed"></output></span>
        <input type="range" aria-label="捲動速度" name="speed" min="16" max="80" step="1">
        <span class="ticker-scale"><span>慢</span><span>快</span></span></label>
      <div><h3>即時預覽</h3><div class="ticker-bar">${speaker}<div class="ticker-track"><span></span></div></div></div>
      <p class="error" role="alert" hidden></p>
      <div class="ticker-buttons"><button type="button">取消</button><button class="primary" type="submit">儲存</button></div>
    </form>`;
    const form = $('tickerForm'), message = form.elements.message, speed = form.elements.speed;
    const error = form.querySelector('[role="alert"]'), submit = form.querySelector('[type="submit"]');
    message.value = initial.text;
    speed.value = initial.speed;
    const value = () => ({
      text: message.value.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').trim(),
      speed: Number(speed.value),
    });
    function preview() {
      const draft = value();
      $('tickerSpeed').textContent = `${draft.speed} 像素／秒`;
      play(form.querySelector('.ticker-track'), draft.text || '儲存後將隱藏跑馬燈', draft.speed,
        reduceMotion.matches || !draft.text);
    }
    form.oninput = preview;
    form.querySelector('[type="button"]').onclick = () => dialog.close();
    form.onsubmit = async e => {
      e.preventDefault();
      if (!valid() || submit.disabled) return;
      const draft = value();
      if (draft.text === initial.text && draft.speed === initial.speed) return dialog.close();
      submit.disabled = true;
      error.hidden = true;
      try {
        const saved = await app.supabase.cloudRPC('tcpd_system_settings', {
          new_config: { roster_ticker: draft }, expected_revision: expected,
        }, token);
        if (!valid()) return;
        const confirmed = saved?.config?.roster_ticker;
        if (confirmed?.text !== draft.text || confirmed.speed !== draft.speed)
          throw Error('未收到儲存確認。');
        sync(saved);
        dialog.close();
        app.navigation.notify('已更新跑馬燈');
      } catch (err) {
        if (!valid()) return;
        error.textContent = err.code === '40001'
          ? '設定已更新，請先複製內容，再關閉並重新開啟。'
          : '儲存失敗，請確認連線後再試。';
        error.hidden = false;
        submit.disabled = false;
      }
    };
    preview();
    message.focus();
    message.select();
  }

  reduceMotion.addEventListener('change', () => {
    paused = reduceMotion.matches;
    refresh();
  });
  window.addEventListener('resize', refresh);
  return Object.freeze({ mount, sync });
};
