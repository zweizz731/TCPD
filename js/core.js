/* TCPD-V7.34 */
'use strict';

// 共用欄位、排序與查詢工具
const createCore = app => {
  const { shared } = app;
  const { ranks } = app.seeds;

  function rankInsignia(rank) {
    return app.seeds.rankInsignias[rank]
      ? `<img class="rank-insignia" src="${app.seeds.rankInsignias[rank]}" alt="${esc(ranks[rank][0])}警銜徽章">`
      : '';
  }

  const vehicleClasses = rank => (rank === 12 ? [] : rank === 11 ? ['B', 'C', 'D'] : ['A', 'B', 'C', 'D']);

  function vehicleQualification(rank) {
    const classes = vehicleClasses(rank);
    return classes.length
      ? `<div class="vehicle-caption">可駕駛級別</div><div aria-label="可駕駛 ${classes.join('、')} 級車輛">${classes.map(c => `<span class="vehicle-tag">${c}</span>`).join('')}</div>`
      : '<span class="vehicle-no">不可開車</span>';
  }

  const roles = [
    ['部門長', 'Commander'],
    ['部門主管', 'Supervisor'],
    ['部門副主管', 'Deputy Supervisor'],
    ['部門成員', 'Member'],
  ];

  const $ = id => document.getElementById(id);

  const esc = v =>
    String(v ?? '').replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );

  const uid = () =>
    globalThis.crypto?.randomUUID?.() ||
    Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);

  const defaultDivisions = [
    'FTO 警察學院',
    'COC 調度中心',
    'ASD 空中支援部門',
    'GND 幫派及毒品犯罪部門',
    'CIU 犯罪調查組',
    'SRT 特別應變部隊',
    'SWAT 特種武器及戰術部隊',
    'S7 特別調查小組',
  ];

  const compareNumber = (a, b) =>
    BigInt(a.number) < BigInt(b.number) ? -1 : BigInt(a.number) > BigInt(b.number) ? 1 : 0;

  const officerSort = (a, b) =>
    Number(app.personnel.isFormer(a)) - Number(app.personnel.isFormer(b)) ||
    a.rank - b.rank ||
    compareNumber(a, b);

  const deptOrder = d => {
    const i = defaultDivisions.findIndex(
      n => n.split(' ')[0].toLowerCase() === d.name.trim().toLowerCase().split(/\s+/)[0]
    );
    return i < 0 ? defaultDivisions.length : i;
  };

  const deptSort = (a, b) => deptOrder(a) - deptOrder(b) || a.name.localeCompare(b.name, 'zh-Hant');

  const getDept = id => shared.data.departments.find(d => d.id === id);

  const getRole = (o, id) => o.memberships.find(m => m.deptId === id)?.role;

  const countMembers = id =>
    shared.data.officers.filter(o => !app.personnel.isFormer(o) && o.memberships.some(m => m.deptId === id))
      .length;

  return Object.freeze({
    rankInsignia,
    vehicleQualification,
    roles,
    $,
    esc,
    uid,
    defaultDivisions,
    compareNumber,
    officerSort,
    deptSort,
    getDept,
    getRole,
    countMembers,
  });
};
