/* TCPD-V7.55 */
'use strict';

// 姓名、日期及人事異動判斷
const createPersonnel = app => {
  const { shared } = app;
  const { ranks } = app.station;
  const { esc } = app.core;

  const extraTextFields = { insignia: 80, phone: 80, bbcall: 80, locker: 80, discord: 100, notes: 2000 };

  const extraDates = ['hireDate', 'promotionDate', 'resignationDate', 'demotionDate'];

  function validDate(v) {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
    const d = new Date(v + 'T00:00:00Z');
    return !isNaN(d) && d.toISOString().slice(0, 10) === v && v.slice(0, 4) !== '0000';
  }

  function todayDate(now = Date.now()) {
    return new Date(now + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
  }

  function extras(o) {
    const x = { former: o.former === true };
    for (const [k, max] of Object.entries(extraTextFields)) {
      const v = o[k] ?? '';
      if (typeof v !== 'string' || v.length > max) throw Error('警員額外欄位資料無效：' + k);
      x[k] = v;
    }
    for (const k of extraDates) {
      const v = o[k] ?? '';
      if (v !== '' && !validDate(v)) throw Error('警員日期資料無效：' + k);
      x[k] = v;
    }
    for (const k of ['rewards', 'penalties']) {
      const v = o[k] ?? 0;
      if (!Number.isInteger(v) || v < 0 || v > 9999) throw Error('獎懲次數必須為 0 至 9999 的整數。');
      x[k] = v;
    }
    return x;
  }

  function dayCount(start, end = todayDate()) {
    if (!validDate(start) || !validDate(end) || start > end) return '—';
    return (
      String(Math.round((Date.parse(end + 'T00:00:00Z') - Date.parse(start + 'T00:00:00Z')) / 86400000)) +
      ' 天'
    );
  }

  function latestRankDate(o) {
    return [o.promotionDate, o.demotionDate].filter(validDate).sort().pop() || '';
  }

  const RANK_HIGHLIGHT_MS = 48 * 60 * 60 * 1000;

  function normalizeRankHighlight(o, count = ranks.length) {
    const h = o.rankHighlight;
    if (
      !h ||
      !Number.isInteger(h.originalRank) ||
      h.originalRank < 0 ||
      h.originalRank >= count ||
      h.originalRank === o.rank ||
      !Number.isSafeInteger(h.changedAt) ||
      h.changedAt < 0
    )
      return null;
    return {
      originalRank: h.originalRank,
      ...(['promotion', 'demotion'].includes(h.direction) ? { direction: h.direction } : {}),
      changedAt: h.changedAt,
      ...(Object.hasOwn(h, 'originalPromotionDate') &&
      Object.hasOwn(h, 'originalDemotionDate') &&
      [h.originalPromotionDate, h.originalDemotionDate].every(v => v === '' || validDate(v))
        ? { originalPromotionDate: h.originalPromotionDate, originalDemotionDate: h.originalDemotionDate }
        : {}),
    };
  }

  // V6.4.6: date-only personnel events start at 00:00 Taiwan time (UTC+08:00).
  function personnelDateHighlight(date, now = Date.now()) {
    if (!validDate(date)) return false;
    const at = Date.parse(date + 'T00:00:00+08:00');
    return now >= at && now - at < RANK_HIGHLIGHT_MS;
  }

  // 舊資料的方向依當時固定的編號，新異動則保留調整當下的判定。
  const wasPromotion = (o, h) => h.direction ? h.direction === 'promotion' : o.rank < h.originalRank;

  function currentRankHighlight(o, now = Date.now()) {
    const h = normalizeRankHighlight(o);
    return h &&
      !isFormer(o) &&
      personnelDateHighlight(wasPromotion(o, h) ? o.promotionDate : o.demotionDate, now)
      ? h
      : null;
  }

  // A pending rank adjustment retains the original rank and both original date fields.
  function applyRankChange(previous, next, now = Date.now()) {
    if (!previous || isFormer(previous) || isFormer(next)) {
      next.rankHighlight = null;
      return next;
    }
    const current = currentRankHighlight(previous, now);
    if (previous.rank === next.rank) {
      next.rankHighlight = normalizeRankHighlight(previous);
      return next;
    }
    const originalRank = current?.originalRank ?? previous.rank;
    const originalPromotionDate = current?.originalPromotionDate ?? previous.promotionDate ?? '';
    const originalDemotionDate = current?.originalDemotionDate ?? previous.demotionDate ?? '';
    const manualPromotion = next.promotionDate !== previous.promotionDate,
      manualDemotion = next.demotionDate !== previous.demotionDate;
    const enteredPromotion = next.promotionDate,
      enteredDemotion = next.demotionDate;
    next.promotionDate = manualPromotion ? enteredPromotion : originalPromotionDate;
    next.demotionDate = manualDemotion ? enteredDemotion : originalDemotionDate;
    if (next.rank === originalRank) {
      next.rankHighlight = null;
      return next;
    }
    const direction = app.station.compare(next.rank, originalRank) < 0 ? 'promotion' : 'demotion';
    if (direction === 'promotion') {
      if (!manualPromotion) next.promotionDate = todayDate(now);
    } else if (!manualDemotion) next.demotionDate = todayDate(now);
    next.rankHighlight = { originalRank, originalPromotionDate, originalDemotionDate, direction, changedAt: now };
    return next;
  }

  function rankHighlightClass(o, now = Date.now()) {
    if (isFormer(o)) return '';
    const p = personnelDateHighlight(o.promotionDate, now),
      d = personnelDateHighlight(o.demotionDate, now);
    if (!p && !d) return '';
    if (p && d && o.promotionDate === o.demotionDate) {
      const h = normalizeRankHighlight(o);
      return h && wasPromotion(o, h) ? 'rank-highlight-promotion' : 'rank-highlight-demotion';
    }
    return p && (!d || o.promotionDate > o.demotionDate)
      ? 'rank-highlight-promotion'
      : 'rank-highlight-demotion';
  }

  function normalizeFormerAt(o) {
    return Number.isSafeInteger(o.formerAt) && o.formerAt > 0 ? o.formerAt : null;
  }

  function formerHighlightClass(o, now = Date.now()) {
    return isFormer(o) && personnelDateHighlight(o.resignationDate, now) ? 'former-highlight' : '';
  }

  function normalizeAddedAt(o) {
    return Number.isSafeInteger(o.addedAt) && o.addedAt > 0 ? o.addedAt : null;
  }

  // V7.3: green starts seven full Taiwan-time days after the latest effective promotion and ends at the next effective rank change or resignation.
  const PROMOTION_MATURE_MS = 7 * 24 * 60 * 60 * 1000;

  function promotionMature(o, now = Date.now()) {
    if (o.former === true || !validDate(o.promotionDate)) return false;
    const p = Date.parse(o.promotionDate + 'T00:00:00+08:00');
    if (now - p < PROMOTION_MATURE_MS) return false;
    if (validDate(o.resignationDate) && Date.parse(o.resignationDate + 'T00:00:00+08:00') <= now)
      return false;
    if (validDate(o.demotionDate)) {
      const d = Date.parse(o.demotionDate + 'T00:00:00+08:00');
      if (d <= now) {
        if (d > p) return false;
        if (d === p) {
          const h = normalizeRankHighlight(o);
          if (!h || !wasPromotion(o, h)) return false;
        }
      }
    }
    return true;
  }

  function officerHighlightClass(o, now = Date.now()) {
    if (isFormer(o)) return '';
    const rankClass = rankHighlightClass(o, now);
    if (rankClass) return rankClass;
    if (personnelDateHighlight(o.hireDate, now)) return 'new-officer-highlight';
    return promotionMature(o, now) ? 'promotion-mature-highlight' : '';
  }

  function refreshRankHighlights() {
    if (!['officers', 'former'].includes(shared.active) || shared.profileId) return;
    // 異動期限以台灣時間整點為界，避免更新篩選時中斷欄位編輯。
    if (
      shared.personnelFilter &&
      app.roster.canFilterPersonnel() &&
      shared.personnelFilterHour !== Math.floor(Date.now() / 3600000) &&
      !app.supabase.editingNow()
    )
      app.roster.renderOfficerRows();
    const byId = new Map(shared.data.officers.map(o => [o.id, o]));
    const now = Date.now();
    document.querySelectorAll('.roster-table tbody tr[data-officer-id]').forEach(row => {
      const o = byId.get(row.dataset.officerId),
        cl = o
          ? shared.active === 'former'
            ? formerHighlightClass(o, now)
            : officerHighlightClass(o, now)
          : '';
      row.classList.toggle('former-highlight', cl === 'former-highlight');
      row.classList.toggle('rank-highlight-promotion', cl === 'rank-highlight-promotion');
      row.classList.toggle('rank-highlight-demotion', cl === 'rank-highlight-demotion');
      row.classList.toggle('new-officer-highlight', cl === 'new-officer-highlight');
      row.classList.toggle('promotion-mature-highlight', cl === 'promotion-mature-highlight');
    });
  }

  function isFormer(o) {
    return o.former === true || !!(o.resignationDate && o.resignationDate <= todayDate());
  }

  function countEnd(o) {
    const t = todayDate();
    return o.resignationDate && o.resignationDate <= t ? o.resignationDate : o.former ? '' : t;
  }

  function displayValue(v) {
    return v ? esc(v) : '<span class="muted">—</span>';
  }

  function dateEvents(o) {
    if (isFormer(o)) return displayValue(o.resignationDate);
    return (
      [
        ['升職', o.promotionDate],
        ['降職', o.demotionDate],
      ]
        .filter(x => x[1])
        .map(
          ([k, v]) =>
            `<span class="event ${k === '升職' ? 'event-promotion' : 'event-demotion'}" title="${k}" aria-label="${k} ${esc(v)}">${esc(v)}</span>`
        )
        .join('') || '<span class="muted">—</span>'
    );
  }

  function fixOriginalDateTypes(o) {
    for (const [number, name, date, field] of [
      ['115', 'J.H. Wu 吳 建宏', '2026-12-08', 'demotionDate'],
      ['401', 'H.Y. Chien 簡 心怡', '2026-12-10', 'promotionDate'],
    ]) {
      const marker = '原表升/離職日期：' + date + '（類型待確認）';
      if (
        o.number === number &&
        (o.name === name || fullName(o) === name) &&
        typeof o.notes === 'string' &&
        o.notes.includes(marker) &&
        !o[field] &&
        !o.promotionDate &&
        !o.demotionDate
      ) {
        return { ...o, [field]: date, notes: o.notes.replace(marker, '').trim() };
      }
    }
    return o;
  }

  function nameFields(o) {
    const original = o.name.trim();
    if (o.englishName !== undefined) {
      if (typeof o.englishName !== 'string' || o.englishName.length > 100)
        throw Error('警員英文簡稱資料無效。');
      return { name: original, englishName: o.englishName.trim() };
    }
    const han = original.search(/\p{Script=Han}/u);
    if (han > 0) {
      const prefix = original.slice(0, han).trim();
      if (/[A-Za-z]/.test(prefix)) return { name: original.slice(han).trim(), englishName: prefix };
    }
    return { name: original, englishName: '' };
  }

  function fullName(o) {
    return [o.englishName, o.name].filter(Boolean).join(' ');
  }

  function englishNameLine(o, cls = 'officer-english') {
    return o.englishName ? `<span class="${cls}">${esc(o.englishName)}</span>` : '';
  }

  function highlightWithin(date, now, hours) {
    return (
      validDate(date) &&
      now >= Date.parse(date + 'T00:00:00+08:00') &&
      now - Date.parse(date + 'T00:00:00+08:00') < hours * 3600000
    );
  }

  function effectiveRankEvent(o, now = Date.now()) {
    const p =
        validDate(o.promotionDate) && Date.parse(o.promotionDate + 'T00:00:00+08:00') <= now
          ? o.promotionDate
          : '',
      d =
        validDate(o.demotionDate) && Date.parse(o.demotionDate + 'T00:00:00+08:00') <= now
          ? o.demotionDate
          : '';
    if (!p && !d) return null;
    if (p === d) {
      const h = normalizeRankHighlight(o);
      return h && wasPromotion(o, h) ? { type: 'promotion', date: p } : { type: 'demotion', date: d };
    }
    return p > d ? { type: 'promotion', date: p } : { type: 'demotion', date: d };
  }

  rankHighlightClass = function (o, now = Date.now()) {
    if (isFormer(o)) return '';
    const e = effectiveRankEvent(o, now);
    return e && highlightWithin(e.date, now, shared.systemConfig[e.type + '_hours'])
      ? 'rank-highlight-' + e.type
      : '';
  };

  formerHighlightClass = function (o, now = Date.now()) {
    return isFormer(o) && highlightWithin(o.resignationDate, now, shared.systemConfig.former_hours)
      ? 'former-highlight'
      : '';
  };

  promotionMature = function (o, now = Date.now()) {
    if (
      o.former === true ||
      (validDate(o.resignationDate) && Date.parse(o.resignationDate + 'T00:00:00+08:00') <= now)
    )
      return false;
    const e = effectiveRankEvent(o, now);
    return (
      !!e &&
      e.type === 'promotion' &&
      now - Date.parse(e.date + 'T00:00:00+08:00') >= shared.systemConfig.mature_days * 86400000
    );
  };

  officerHighlightClass = function (o, now = Date.now()) {
    if (isFormer(o)) return '';
    return (
      rankHighlightClass(o, now) ||
      (highlightWithin(o.hireDate, now, shared.systemConfig.hire_hours)
        ? 'new-officer-highlight'
        : promotionMature(o, now)
          ? 'promotion-mature-highlight'
          : '')
    );
  };

  return Object.freeze({
    extraTextFields,
    extraDates,
    validDate,
    todayDate,
    extras,
    dayCount,
    latestRankDate,
    normalizeRankHighlight,
    personnelDateHighlight,
    currentRankHighlight,
    applyRankChange,
    rankHighlightClass,
    normalizeFormerAt,
    formerHighlightClass,
    normalizeAddedAt,
    promotionMature,
    officerHighlightClass,
    refreshRankHighlights,
    isFormer,
    displayValue,
    dateEvents,
    fixOriginalDateTypes,
    nameFields,
    fullName,
    englishNameLine,
    highlightWithin,
    effectiveRankEvent,
  });
};
