/* TCPD-V7.33 */
'use strict';

// 自動人事公告與近期異動
const createNotices = app => {
  const { shared } = app;
  const { ranks } = app.seeds;
  const { $, esc, officerSort } = app.core;

  // V7.21：沿用名冊的異動生效日，從台灣時間 00:00 起算 48 小時。
  function recentRankChanges(now = Date.now()) {
    const changes = [];
    for (const officer of shared.data.officers) {
      if (app.personnel.isFormer(officer)) continue;
      const event = app.personnel.effectiveRankEvent(officer, now);
      if (event && app.personnel.personnelDateHighlight(event.date, now))
        changes.push({ officer, ...event });
    }
    return changes;
  }

  function recentPromotions() {
    const now = Date.now(),
      date = app.personnel.todayDate(now);
    const people = recentRankChanges(now)
      .filter(e => e.type === 'promotion')
      .map(e => e.officer)
      .sort(officerSort)
      .map(({ id, rank, number, name }) => ({ id, rank, number, name }));
    return { date, people };
  }

  // 以雲端公告為準。已由雲端提供的異動，撤回或到期後不再由本次瀏覽的名冊補上。
  const cloudRankEvents = new Set();
  const isRankNotice = a => a.kind === 'promotion' || a.kind === 'demotion';

  function mergedPersonnelNotices(now = Date.now()) {
    const byId = new Map(shared.data.officers.map(o => [o.id, o]));
    const byNumber = new Map(shared.data.officers.map(o => [o.number, o]));
    const officerFor = a =>
      a.officer_id ? byId.get(a.officer_id) : byNumber.get(String(a.officer_number));

    // 發布與編輯時間都不重啟期限。即使公告仍在雲端快取，也要核對名冊上的最新生效日。
    const visible = v79Announcements.filter(a => {
      if (a.withdrawn_at || !(Date.parse(a.expires_at) > now)) return false;
      if (!isRankNotice(a)) return true;
      const officer = officerFor(a);
      const date = a.kind === 'promotion' ? officer?.promotionDate : officer?.demotionDate;
      return app.personnel.personnelDateHighlight(date, now);
    });
    if (
      shared.offlineMode ||
      !shared.cloudReady ||
      shared.cloudError ||
      shared.cloudPending ||
      shared.cloudWriting
    )
      return visible;
    const changes = recentRankChanges(now).sort(
      (a, b) => b.date.localeCompare(a.date) || officerSort(a.officer, b.officer)
    );
    for (const { officer: o, type, date } of changes) {
      const key = JSON.stringify([o.id, type, date, o.rank]);
      const matches = v79Announcements.some(
        a => a.kind === type && Number(a.to_position) === o.rank && officerFor(a) === o
      );
      if (matches) cloudRankEvents.add(key);
      if (cloudRankEvents.has(key)) continue;
      const from = app.personnel.normalizeRankHighlight(o)?.originalRank;
      const known = from != null && (type === 'promotion' ? from > o.rank : from < o.rank);
      visible.push({
        kind: type,
        effective_date: date,
        officer_name: o.name,
        officer_number: o.number,
        from_position: known ? from : null,
        to_position: o.rank,
      });
    }
    return visible.slice(0, 100);
  }

  let v79Announcements = [];
  let v79NoticeEpoch = -1;
  let v79NoticeBusy = false;
  let v79NoticeError = '';
  let v79NoticeLoaded = false;
  let midnightTimer;

  function noticeDate(a) {
    // 雲端公告用台灣發布日，名冊補列的異動只有生效日。
    const created = Date.parse(a.created_at);
    const date = Number.isFinite(created) ? app.personnel.todayDate(created) : a.effective_date;
    if (!app.personnel.validDate(date)) return '<span class="notice-date">—</span>';
    return `<time class="notice-date" datetime="${date}">${date.replaceAll('-', '/')}</time>`;
  }

  function noticeRow(a) {
    const rankLabel = x => (String(x).startsWith('former:') ? '離職' : ranks[Number(x)]?.[0] || '未知職位');
    const officer = `<span>${esc(a.officer_name || '—')} ${esc(a.officer_number || '—')}</span>`;
    const kindClass = `v79-${esc(a.kind)}`;
    const detail = ['department_join', 'department_exit'].includes(a.kind)
      ? `${officer} <strong class="${kindClass}">${a.kind === 'department_exit' ? '退出' : '加入'} ${esc(a.to_position || '—')}</strong>`
      : `<strong class="${kindClass} v713-notice-kind">${esc({ promotion: '升職', demotion: '降職', resignation: '離職', reinstatement: '復職' }[a.kind] || '異動')}</strong>${officer} <span>${a.from_position == null ? '' : esc(rankLabel(a.from_position)) + ' '}<strong class="${kindClass}">${a.from_position == null ? '至' : '⮕'} ${esc(rankLabel(a.to_position))}</strong></span>`;
    return `<article class="v78-career-item v712-notice-line">${noticeDate(a)}<div class="notice-detail">${detail}</div></article>`;
  }

  function renderV79Notices() {
    clearTimeout(midnightTimer);
    const el = $('v79AutoNotices');
    if (!el) return;
    const now = Date.now();
    const visible = mergedPersonnelNotices(now);
    // 名冊日期精確到日，跨台灣午夜時立即重算，不等下一次雲端輪詢。
    if (visible.some(isRankNotice)) {
      const today = Date.parse(app.personnel.todayDate(now) + 'T00:00:00+08:00');
      midnightTimer = setTimeout(renderV79Notices, today + 86400000 - now);
    }
    el.innerHTML = v79NoticeError
      ? `<p class="sub">${esc(v79NoticeError)}</p>`
      : !v79NoticeLoaded
        ? '<p class="sub">讀取公告中…</p>'
        : visible.length
          ? visible.map(noticeRow).join('')
          : '<p class="sub">目前沒有自動人事公告。</p>';
  }

  async function refreshV79Notices() {
    if (shared.active !== 'officers' || shared.profileId || document.hidden) return;
    renderV79Notices();
    if (shared.offlineMode || v79NoticeBusy) return;
    v79NoticeBusy = true;
    try {
      const r = await app.supabase.cloudRPC('tcpd_personnel_announcements', {}, null);
      if (!Array.isArray(r)) throw Error('公告格式錯誤');
      v79Announcements = r;
      v79NoticeLoaded = true;
      v79NoticeError = '';
      v79NoticeEpoch = shared.accessEpoch;
      renderV79Notices();
    } catch (e) {
      v79NoticeError = '公告讀取失敗，將自動重試。';
      renderV79Notices();
    } finally {
      v79NoticeBusy = false;
    }
  }

  return Object.freeze({ recentPromotions, renderV79Notices, refreshV79Notices });
};
