/* TCPD-V7.55 */
'use strict';

// 晉升公告預覽及複製
const createPromotions = app => {
  const { shared } = app;
  const { ranks } = app.station;
  const { $, esc } = app.core;
  const { notify } = app.navigation;

  // 晉升名單只複製到本機，不傳送任何訊息。
  shared.promotionCode = '01X';

  const canCopyPromotion = () =>
    app.roster.canFilterPersonnel() && shared.active === 'officers' && !shared.profileId;

  function promotionMention(name) {
    // 避免姓名中的換行、Markdown 或特殊標註改變公告內容。
    const plain = name.replace(/\s+/g, ' ').trim().replace(/^@+/, '').replace(/@/g, '＠');
    const safe = plain.replace(/([\\*_~`|<>[\]])/g, '\\$1');
    return '@' + (/^(everyone|here)\b/i.test(safe) ? '\u200b' : '') + safe;
  }

  function promotionMessage(date, people) {
    if (!people.length) return '';
    const { heading, template, code, name } = app.station.identity();
    const lines = [];
    let lastRank = null;
    for (const o of people) {
      if (o.rank !== lastRank) {
        if (lines.length) lines.push('');
        lines.push(heading.replace(/\{(中文|英文)階級\}/g, (_, lang) =>
          ranks[o.rank][lang === '中文' ? 0 : 1].replace(/@/g, '＠')));
        lastRank = o.rank;
      }
      lines.push(promotionMention(o.name));
    }
    const tokens = {
      警局簡稱: code, 警局名稱: name, 編號: shared.promotionCode || '01X',
      日期: date.split('-').map(Number).join('-'), 名單: lines.join('\n'),
    };
    return template.replace(/\{(警局簡稱|警局名稱|編號|日期|名單)\}/g, (_, key) => tokens[key]);
  }

  function promotionCodeField() {
    return `<label class="promotion-code">公告編號 <input type="text" data-promotion-code maxlength="12" placeholder="01X" autocomplete="off" value="${esc(shared.promotionCode)}"></label>`;
  }

  function bindPromotionCode(box, refresh) {
    const field = box.querySelector('[data-promotion-code]');
    field.oninput = () => {
      shared.promotionCode = field.value.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 12);
      for (const input of document.querySelectorAll('[data-promotion-code]'))
        input.value = shared.promotionCode;
      refresh?.();
    };
  }

  function updatePromotionBar() {
    const bar = $('promotionDiscord');
    if (!bar || !canCopyPromotion()) return;
    const count = app.notices.recentPromotions().people.length;
    $('promotionCount').textContent = count ? `48 小時內升職 ${count} 人` : '48 小時內無在職警員升職';
    $('copyPromotion').disabled = $('previewPromotion').disabled = !count;
  }

  function mountPromotionBar() {
    if (!canCopyPromotion()) return;
    const bar = document.createElement('div');
    bar.id = 'promotionDiscord';
    bar.innerHTML = `<div class="promotion-heading"><strong>Discord 晉升公告</strong><span id="promotionCount"></span></div>
  <div class="promotion-actions">${promotionCodeField()}<button type="button" id="previewPromotion">預覽與勾選</button>
  <button type="button" class="primary" id="copyPromotion">複製全部</button></div>`;
    $('v79AutoNotices').after(bar);
    bindPromotionCode(bar);
    $('previewPromotion').onclick = () => openPromotionPreview();
    $('copyPromotion').onclick = () => copyPromotions();
    updatePromotionBar();
  }

  function openPromotionPreview() {
    if (!canCopyPromotion()) return;
    const snapshot = app.notices.recentPromotions();
    if (!snapshot.people.length) {
      updatePromotionBar();
      return;
    }
    const dialog = app.settings.makeV78Dialog('promotionPreview', 'Discord 晉升公告');
    const body = dialog.querySelector('[data-v78-body]');
    body.innerHTML = `<div class="promotion-actions">${promotionCodeField()}<span id="promotionSummary"></span></div>
  <div class="promotion-list" role="group" aria-label="48 小時內升職名單">${snapshot.people.map((o, i) => `<label><input type="checkbox" value="${i}" checked><span>${esc(o.name)}</span><small>${esc(o.number)} · ${esc(ranks[o.rank][0])}</small></label>`).join('')}</div>
  <div class="promotion-paper" id="promotionPaper"></div>
  <div class="promotion-actions"><p class="sub">貼上後，請在 Discord 選取對應的成員及身分組，才會發出標註通知。</p>
  <button type="button" class="primary" id="copySelectedPromotion">複製所選</button></div>`;
    const selected = () =>
      Array.from(
        body.querySelectorAll('.promotion-list input:checked'),
        input => snapshot.people[Number(input.value)]
      );
    const refresh = () => {
      const people = selected(),
        message = promotionMessage(snapshot.date, people);
      $('promotionSummary').textContent = `已選 ${people.length} ／ ${snapshot.people.length} 人`;
      $('copySelectedPromotion').disabled = !people.length;
      $('promotionPaper').innerHTML = message
        ? message
            .split('\n')
            .map(line => {
              if (line.startsWith('# '))
                return `<strong class="promotion-title">${esc(line.slice(2))}</strong>`;
              if (line.startsWith('## '))
                return `<strong class="promotion-rank">${esc(line.slice(3))}</strong>`;
              if (line.startsWith('@'))
                return `<span class="promotion-tag">${esc(line.replace(/\\(.)/g, '$1'))}</span>`;
              return esc(line.replace(/\*\*/g, ''));
            })
            .join('\n')
        : '請至少勾選一名警員。';
    };
    bindPromotionCode(body, refresh);
    body.querySelector('.promotion-list').onchange = refresh;
    $('copySelectedPromotion').onclick = () => copyPromotions(snapshot, selected());
    refresh();
  }

  async function copyPromotions(snapshot, selection) {
    if (!canCopyPromotion()) return;
    const current = app.notices.recentPromotions();
    if (snapshot && JSON.stringify(snapshot) !== JSON.stringify(current)) {
      $('promotionPreview')?.close();
      updatePromotionBar();
      notify('48 小時內升職名單已更新，請重新預覽。');
      return;
    }
    const people = selection || current.people;
    if (!people.length) {
      updatePromotionBar();
      notify('48 小時內沒有可複製的晉升名單。');
      return;
    }
    const message = promotionMessage(current.date, people),
      epoch = shared.accessEpoch;
    if (message.length > 2000) {
      if (!snapshot) openPromotionPreview();
      $('promotionSummary').textContent = '超過 2,000 字，請分批勾選複製。';
      return;
    }
    try {
      await navigator.clipboard.writeText(message);
      if (epoch !== shared.accessEpoch) return;
      $('promotionPreview')?.close();
      notify(`已複製 ${people.length} 人的晉升公告，貼上後請確認 Discord 標註。`);
    } catch {
      if (epoch !== shared.accessEpoch || !canCopyPromotion()) return;
      const dlg = app.settings.makeV78Dialog('promotionPreview', '手動複製晉升公告');
      const body = dlg.querySelector('[data-v78-body]');
      body.innerHTML =
        '<p>瀏覽器未允許自動複製，請複製下方已選取的文字。</p><textarea aria-label="晉升公告原文" readonly rows="14"></textarea>';
      const area = body.querySelector('textarea');
      area.value = message;
      area.focus();
      area.select();
    }
  }

  return Object.freeze({ updatePromotionBar, mountPromotionBar });
};
