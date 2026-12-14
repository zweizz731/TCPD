/* TCPD-V7.58 */
'use strict';

// 警務總覽及人數統計
const createDashboard = app => {
  const { shared } = app;
  const { $, esc, getRole } = app.core;

  let dashFilter = 'live';

  function dashboardData(now = Date.now()) {
    const all = shared.data.officers,
      live = all.filter(o => !app.personnel.isFormer(o)),
      former = all.filter(app.personnel.isFormer);
    return {
      live,
      former,
      mature: live.filter(o => app.personnel.promotionMature(o, now)),
      hire: live.filter(o =>
        app.personnel.highlightWithin(o.hireDate, now, shared.systemConfig.hire_hours)
      ),
      promotion: live.filter(o => app.personnel.rankHighlightClass(o, now) === 'rank-highlight-promotion'),
      demotion: live.filter(o => app.personnel.rankHighlightClass(o, now) === 'rank-highlight-demotion'),
      resigned: former.filter(o => app.personnel.formerHighlightClass(o, now)),
      departments: shared.data.departments.map(d => ({
        name: d.name,
        count: live.filter(o => getRole(o, d.id) !== undefined).length,
      })),
      ranks: app.station.ordered('ranks')
        .map(x => ({ name: x.zh, enabled: x.enabled, count: live.filter(o => o.rank === x.id).length }))
        .filter(x => x.enabled || x.count),
    };
  }

  function renderDashboard() {
    const d = dashboardData(),
      c = shared.systemConfig,
      admin = shared.isAdmin;
    const cards = [
      ['live', '在職警員'],
      ['former', '離職／革職人員'],
      ['departments', '現有部門'],
    ];
    if (admin)
      cards.push(
        ['mature', `升職滿 ${c.mature_days} 天`],
        ['hire', `近期入職（${c.hire_hours}h）`],
        ['promotion', `近期升職（${c.promotion_hours}h）`],
        ['demotion', `近期降職（${c.demotion_hours}h）`],
        ['resigned', `近期離職（${c.former_hours}h）`]
      );
    if (!cards.some(x => x[0] === dashFilter)) dashFilter = 'live';
    const rows = d.ranks
      .map(
        x =>
          `<div class="v78-bar"><span>${esc(x.name)}</span><div><i style="width:${d.live.length ? (100 * x.count) / d.live.length : 0}%"></i></div><strong>${x.count}</strong></div>`
      )
      .join('');
    $('view').innerHTML =
      `<section class="panel"><div class="panel-head"><div><div class="eyebrow">PERSONNEL / OVERVIEW</div><h2>警務統計</h2><p class="sub">依目前載入名冊計算 · ${shared.cloudReady && !shared.cloudError && !shared.offlineMode ? '雲端資料' : '本機／尚未完成雲端同步'}</p></div></div><div class="v78-metrics">${cards.map(([k, label]) => `<div class="v78-metric" style="cursor:default"><span>${esc(label)}</span><strong>${d[k].length}</strong></div>`).join('')}</div><div class="settings"><h3>職位分布</h3>${rows}</div></section>`;
  }

  return Object.freeze({ dashboardData, renderDashboard });
};
