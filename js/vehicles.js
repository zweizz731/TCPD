/* TCPD-V7.56 */
'use strict';

// 車輛清單與編輯
const createVehicles = app => {
  const { shared } = app;
  const { $, esc, uid } = app.core;
  const { fieldError, commit } = app.navigation;

  function validateVehicles(list) {
    const ids = new Set(),
      names = new Set();
    return (
      list === undefined
        ? app.seeds.VEHICLE_CATALOG.map((v, i) => ({ ...v, id: 'vehicle-seed-' + i }))
        : list
    ).map(v => {
      if (
        !v ||
        typeof v.id !== 'string' ||
        !v.id ||
        v.id.length > 100 ||
        ids.has(v.id) ||
        typeof v.name !== 'string' ||
        !v.name.trim() ||
        v.name.length > 100 ||
        names.has(v.name.trim().toLowerCase()) ||
        !['A', 'B', 'C', 'D'].includes(v.grade)
      )
        throw Error('車輛資料無效或重複。');
      ids.add(v.id);
      names.add(v.name.trim().toLowerCase());
      return {
        id: v.id,
        name: v.name.trim(),
        grade: v.grade,
        image: app.catalog.catalogImageValue(v.image ?? ''),
      };
    });
  }

  shared.vehicleFilter = 'all';

  function renderVehicles() {
    const grades = ['A', 'B', 'C', 'D'];
    $('view').innerHTML =
      `<section class="panel vehicle-panel"><div class="panel-head"><div><div class="eyebrow">FLEET / VEHICLE INDEX</div><h2>警車圖鑑</h2></div><div class="actions"><span class="sortnote">${shared.data.vehicles.length} 輛車型</span>${shared.isAdmin ? '<button class="primary" data-action="vehicle-add">＋ 新增車輛</button>' : ''}</div></div><div class="vehicle-toolbar" aria-label="車輛級別篩選">${['all', ...grades].map(g => `<button type="button" data-vehicle-grade="${g}" class="${shared.vehicleFilter === g ? 'current' : ''}" aria-pressed="${shared.vehicleFilter === g}">${g === 'all' ? '全部車輛' : g + ' 級車'} <span class="muted">${g === 'all' ? shared.data.vehicles.length : shared.data.vehicles.filter(v => v.grade === g).length}</span></button>`).join('')}</div><div class="vehicle-content">${grades
        .filter(g => shared.vehicleFilter === 'all' || shared.vehicleFilter === g)
        .map(
          g =>
            `<section class="vehicle-section"><div class="vehicle-heading"><span class="vehicle-grade grade-${g}">${g}</span><h2>${g} 級車輛</h2><span class="sortnote">${shared.data.vehicles.filter(v => v.grade === g).length} 款</span></div><div class="vehicle-grid">${shared.data.vehicles
              .filter(v => v.grade === g)
              .map(
                v =>
                  `<article class="vehicle-card"><div class="vehicle-photo">${v.image ? `<img src="${esc(v.image)}" alt="${esc(v.name)}" loading="lazy">` : '<span class="muted">尚無圖例</span>'}</div><div class="vehicle-caption"><strong>${esc(v.name)}</strong><span class="vehicle-grade grade-${g}">${g} 級</span></div>${shared.isAdmin ? `<div class="actions catalog-card-actions"><button class="small" data-action="vehicle-edit" data-id="${esc(v.id)}">編輯</button><button class="small danger" data-action="vehicle-delete" data-id="${esc(v.id)}">移除</button></div>` : ''}</article>`
              )
              .join('')}</div></section>`
        )
        .join(
          ''
        )}</div><div class="panel-foot"><span>${esc(app.station.identity().code)} / VEHICLE REGISTER</span><span>遊戲內車輛 · 依提供圖片整理</span></div></section>`;
    document.querySelectorAll('[data-vehicle-grade]').forEach(
      b =>
        (b.onclick = () => {
          shared.vehicleFilter = b.dataset.vehicleGrade;
          renderVehicles();
        })
    );
  }

  function vehicleModal(id) {
    if (!shared.isAdmin) return;
    const item = shared.data.vehicles.find(x => x.id === id);
    app.catalog.catalogEntryModal('vehicle', item, record => {
      if (shared.data.vehicles.some(x => x.id !== id && x.name.toLowerCase() === record.name.toLowerCase()))
        return fieldError('車輛名稱已存在。');
      if (item) Object.assign(item, record);
      else shared.data.vehicles.push({ id: uid(), ...record });
      shared.vehicleFilter = record.grade;
      commit(item ? '已更新車輛' : '已新增車輛');
    });
  }

  renderVehicles = app.permissions.readonlyRender(renderVehicles, 'vehicles');

  return Object.freeze({ validateVehicles, renderVehicles, vehicleModal });
};
