/* TCPD-V7.31 */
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

  function mergedPersonnelNotices(now = Date.now()) {
    const visible = v79Announcements.filter(a => !a.withdrawn_at && Date.parse(a.expires_at) > now);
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
      const matches = v79Announcements.some(a => {
        if (a.kind !== type || Number(a.to_position) !== o.rank) return false;
        return a.officer_id === o.id || String(a.officer_number) === o.number;
      });
      if (matches) cloudRankEvents.add(key);
      if (cloudRankEvents.has(key)) continue;
      const from = app.personnel.normalizeRankHighlight(o)?.originalRank;
      const known = from != null && (type === 'promotion' ? from > o.rank : from < o.rank);
      visible.push({
        kind: type,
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

  function renderV79Notices() {
    const el = $('v79AutoNotices');
    if (!el) return;
    const rankLabel = x => (String(x).startsWith('former:') ? '離職' : ranks[Number(x)]?.[0] || '未知職位');
    const visible = mergedPersonnelNotices();
    el.innerHTML = v79NoticeError
      ? `<p class="sub">${esc(v79NoticeError)}</p>`
      : !v79NoticeLoaded
        ? '<p class="sub">讀取公告中…</p>'
        : visible.length
          ? visible
              .map(a =>
                ['department_join', 'department_exit'].includes(a.kind)
                  ? `<article class="v78-career-item v712-notice-line"><span>${esc(a.officer_name || '—')} ${esc(a.officer_number || '—')}</span> <strong class="v79-${esc(a.kind)}">${a.kind === 'department_exit' ? '退出' : '加入'} ${esc(a.to_position || '—')}</strong></article>`
                  : `<article class="v78-career-item v712-notice-line"><strong class="v79-${esc(a.kind)} v713-notice-kind">${esc({ promotion: '升職', demotion: '降職', resignation: '離職', reinstatement: '復職' }[a.kind] || '異動')}</strong><span>${esc(a.officer_name || '—')} ${esc(a.officer_number || '—')}</span> <span>${a.from_position == null ? '' : esc(rankLabel(a.from_position)) + ' '}<strong class="v79-${esc(a.kind)}">${a.from_position == null ? '至' : '⮕'} ${esc(rankLabel(a.to_position))}</strong></span></article>`
              )
              .join('')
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
