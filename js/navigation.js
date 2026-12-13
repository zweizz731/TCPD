/* TCPD-V7.48 */
'use strict';

// 頁面切換、導覽與共用對話框
const createNavigation = app => {
  const { shared } = app;
  const { ranks } = app.seeds;
  const { roles, $, esc } = app.core;
  const { fullAdmin, can } = app.permissions;

  function warn(s) {
    $('warning').textContent = s;
    $('warning').hidden = false;
    $('status').classList.add('bad');
    $('statusText').textContent = 'STORAGE WARNING / 儲存異常';
  }

  function save() {
    return app.supabase.queueCloudSave();
  }

  function notify(s) {
    if (
      typeof shared.offlineMode !== 'undefined' &&
      shared.offlineMode &&
      shared.isAdmin &&
      /^已/.test(s) &&
      !s.includes('匯出') &&
      !s.includes('下載')
    )
      s = '已暫存於本機（尚未上傳）';
    if (shared.cloudWriting && /^已/.test(s)) s = '已暫存變更，正在上傳雲端…';
    $('toast').textContent = s;
    $('toast').hidden = false;
    clearTimeout(shared.toastTimer);
    shared.toastTimer = setTimeout(() => ($('toast').hidden = true), 3200);
  }

  function clock() {
    const now = new Date();
    $('clock').textContent =
      now.toLocaleDateString('sv-SE') + ' / ' + now.toLocaleTimeString('en-GB', { hour12: false });
  }

  function options(items, selected) {
    return items
      .map(
        (r, i) =>
          `<option value="${i}" ${i === selected ? 'selected' : ''}>${esc(r[0])} · ${esc(r[1])}</option>`
      )
      .join('');
  }

  function metrics() {
    const el = $('metrics');
    el.innerHTML = '';
    el.style.display = 'none';
  }

  const pages = {
    former: ['02 / FORMER PERSONNEL', '離職／革職名冊', '獨立歷史人事檔案 · 保留原有資料及離職日期', ''],
    officers: [
      '01 / PERSONNEL RECORDS',
      '時間警察局',
      '警員人事檔案 · 職位、聯絡資訊、獎懲及在職日數',
      '＋ 新增警員',
    ],
    departments: ['04 / DIVISION RECORDS', '部門管理', '部門編制 · 成員及部門職位', '＋ 新增部門'],
    documents: ['08 / POLICE DOCUMENTS', '警用文件', '內部文件 · 參考資料及離線工具', '＋ 新增文件'],
    robbery: ['08B / ROBBERY RULES', '搶案規則', '人數、車輛及火力上限 · 「—」表示未指定', '＋ 新增案件'],
    ranks: ['09 / RANK STRUCTURE', '階級制度', '由最高階至最低階排列', ''],
    equipment: [
      '05 / EQUIPMENT RECORDS',
      '警用裝備清單',
      '警用裝備 · 物品管理及職位購買資格',
      '＋ 新增資格表',
    ],
    issuance: [
      '06 / EQUIPMENT ISSUE',
      '警員領用裝備表',
      '遊戲內裝備領用登記 · 已領用警員名冊',
      '＋ 新增領用表',
    ],
    signups: ['06B / OPERATION SIGN-UP', '行動報名', '輸入警編報名，額滿後依序列入備選。', '＋ 新增行動'],
    vehicles: ['07 / VEHICLE REGISTER', '警用車輛', '遊戲內警車圖鑑 · A、B、C、D 級車輛', '＋ 新增車輛'],
    uniform: ['03 / UNIFORM STANDARDS', '基礎警服', '警服規範 · 階級、性別、服裝編號及款式', '＋ 新增警服'],
    history: ['11 / AUDIT TRAIL', '歷史更動紀錄', '更動前後比對 · 依後台設定保留紀錄', ''],
    archives: ['12 / BACKUP & RECOVERY', '備份與還原', '雲端備份、容量及復原', ''],
    settings: ['10 / DATA ARCHIVE', '資料管理', '雲端儲存 · 備份及資料還原', ''],
  };

  function setMenu(open) {
    $('menuToggle').setAttribute('aria-expanded', String(open));
    $('siteMenu').classList.toggle('menu-open', open);
  }

  function setTab(tab) {
    if (tab === 'history' && !can('history')) return;
    if (
      (!shared.isAdmin && ['settings', 'history', 'archives'].includes(tab)) ||
      (tab === 'archives' && !fullAdmin()) ||
      (shared.offlineMode && ['history', 'archives'].includes(tab))
    )
      return;
    if (shared.active === 'uniform' || app.uniforms.inDepartmentUniform()) {
      if (!app.uniforms.leaveUniformEdit()) return;
      shared.uniformEditing = false;
    }
    if (shared.departmentUniformOpen) {
      shared.departmentUniformOpen = false;
      shared.selectedUniformRank = 0;
      shared.selectedUniform = null;
    }
    if (tab !== 'equipment') shared.equipmentFilter = 'all';
    shared.profileId = null;
    shared.active = tab;
    shared.query = shared.rankFilter = shared.deptFilter = shared.personnelFilter = '';
    render();
    if ($('menuToggle').offsetWidth) {
      setMenu(false);
      $('pageTitle').focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }

  function render() {
    if (shared.active === 'history' && !can('history')) shared.active = 'officers';
    $('permissionAdmin').hidden = !fullAdmin() || shared.offlineMode;
    if (
      (!shared.isAdmin && ['settings', 'history', 'archives'].includes(shared.active)) ||
      (shared.active === 'archives' && !fullAdmin())
    ) {
      shared.active = 'officers';
      shared.profileId = null;
      shared.query = shared.rankFilter = shared.deptFilter = shared.personnelFilter = '';
    }
    document.querySelector('[data-tab="settings"]').hidden = !shared.isAdmin;
    document.querySelector('[data-tab="history"]').hidden = !can('history') || shared.offlineMode;
    document.querySelector('[data-tab="archives"]').hidden = !fullAdmin() || shared.offlineMode;
    app.offline.offlineButtons();
    const p = pages[shared.active];
    document.body.classList.toggle('readonly', !shared.isAdmin);
    document.body.classList.toggle('admin-active', shared.isAdmin);
    const showLogout = shared.isAdmin || !!shared.localPreview;
    $('adminToggle').textContent = showLogout ? '登出管理' : '登入管理';
    $('adminToggle').classList.toggle('logout', showLogout);
    $('accessMode').textContent = app.permissions.currentRoleName();
    $('sectionCode').textContent = p[0];
    $('pageTitle').textContent = p[1];
    if (shared.active === 'officers') {
      const prefix = document.createElement('span');
      prefix.className = 'department-prefix';
      prefix.textContent = 'Time City Police Department / ';
      $('pageTitle').prepend(prefix);
    }
    $('pageSub').textContent = shared.active === 'settings' && !fullAdmin() ? '雲端儲存 · 備份匯出' : p[2];
    $('mainAction').hidden = !shared.isAdmin || !app.permissions.canPage() || !p[3];
    $('mainAction').textContent = p[3];
    document.querySelectorAll('[data-tab], [data-shortcut]').forEach(b => {
      const active = (b.dataset.tab || b.dataset.shortcut) === shared.active;
      b.classList.toggle('active', active);
      if (active) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    metrics();
    if (shared.active === 'officers' || shared.active === 'former') {
      if (shared.profileId && shared.data.officers.some(o => o.id === shared.profileId))
        app.profile.renderOfficerProfile();
      else {
        shared.profileId = null;
        app.roster.renderOfficers();
      }
    }
    if (shared.active === 'departments') {
      if (app.uniforms.inDepartmentUniform()) {
        shared.profileId = null;
        $('mainAction').hidden = !can('uniforms');
        $('mainAction').textContent = '＋ 新增部門服裝';
        app.uniforms.renderUniform();
      } else if (shared.profileId && shared.data.officers.some(o => o.id === shared.profileId))
        app.profile.renderOfficerProfile();
      else {
        shared.profileId = null;
        app.departments.renderDepartments();
      }
    }
    if (shared.active === 'documents') app.documents.renderDocuments();
    if (shared.active === 'robbery') app.robbery.render();
    if (shared.active === 'ranks') renderRanks();
    if (shared.active === 'settings') app.archives.renderSettings();
    if (shared.active === 'history') app.archives.renderHistory();
    if (shared.active === 'archives') app.archives.renderArchives();
    if (shared.active === 'equipment') app.equipment.renderEquipment();
    if (shared.active === 'issuance') app.issuance.renderIssues();
    if (shared.active === 'signups') app.signups.render();
    if (shared.active === 'vehicles') app.vehicles.renderVehicles();
    if (shared.active === 'uniform') app.uniforms.renderUniform();
  }

  function empty(title, detail, action, label) {
    return `<div class="empty"><span class="stamp">NO RECORDS</span><strong>${title}</strong><p>${detail}</p>${action ? `<button class="primary" data-action="${action}">${label}</button>` : ''}</div>`;
  }

  function renderRanks() {
    const items = arr =>
      arr
        .map(
          (r, i) =>
            `<div class="rank-item"><span class="ranknum">${String(i + 1).padStart(2, '0')}</span><div><strong>${esc(r[0])}</strong><span class="english">${esc(r[1])}</span></div>${arr === ranks ? app.core.rankInsignia(i) : ''}</div>`
        )
        .join('');
    $('view').innerHTML =
      `<div class="panel"><div class="panel-head"><h2>警察階級 / POLICE RANK</h2><span class="sortnote">01 最高階 · 13 最低階</span></div><div class="rank-list">${items(ranks)}</div></div><div class="panel spaced"><div class="panel-head"><h2>部門職位 / DIVISION ROLE</h2><span class="sortnote">01 最高階 · 04 最低階</span></div><div class="rank-list">${items(roles)}</div></div>`;
  }

  function openModal(code, title, body, handler, saveLabel = '儲存', readOnly = false) {
    if (!shared.isAdmin && !readOnly) return;
    shared.modalReadOnly = readOnly;
    $('modalSave').disabled = false;
    $('modalBody').onpaste = null;
    $('cancelModal').hidden = readOnly;
    $('modalCode').textContent = code;
    $('modalTitle').textContent = title;
    $('modalBody').innerHTML = body + '<div id="formError" class="error" role="alert" hidden></div>';
    $('modalSave').textContent = saveLabel;
    shared.submitHandler = handler;
    $('modal').showModal();
    $('modalBody').querySelector('input,select')?.focus();
  }

  function fieldError(msg) {
    $('formError').textContent = msg;
    $('formError').hidden = false;
    return false;
  }

  function commit(msg) {
    save();
    $('modal').close();
    render();
    notify(msg);
  }

  function confirmModal(title, desc, handler) {
    openModal(
      'ARCHIVE / CONFIRMATION',
      title,
      `<p>${esc(desc)}</p><p class="error">請確認此操作是否正確。</p>`,
      () => {
        handler();
      },
      '確認'
    );
  }

  const renderBeforeAnnouncements = render;

  render = function (...args) {
    const r = renderBeforeAnnouncements.apply(this, args);
    if (app.announcements.annRoleChanged()) void app.announcements.annCheck();
    return r;
  };

  pages.dashboard = ['00 / PERSONNEL OVERVIEW', '警務總覽', '即時名冊統計 · 職位分布 · 人事異動', ''];

  const renderV78Previous = render;

  render = function (...args) {
    const r = renderV78Previous.apply(this, args);
    if (shared.active === 'dashboard') app.dashboard.renderDashboard();
    $('highlightSettings').hidden = !shared.isAdmin || !shared.authToken || shared.offlineMode;
    if (!shared.isAdmin || shared.offlineMode) {
      $('systemSettingsDialog')?.close();
    }
    if (!can('history') || shared.offlineMode) {
      $('careerDialog')?.close();
    }
    return r;
  };

  function bindEvents() {
    clock();
    setInterval(clock, 1000);
    const toggle = $('menuToggle');
    const sidebar = toggle.closest('.sidebar');
    const menuOpen = () => toggle.getAttribute('aria-expanded') === 'true';
    $('pageTitle').tabIndex = -1;
    toggle.onclick = () => setMenu(!menuOpen());
    sidebar.querySelectorAll('[data-shortcut]').forEach(b => {
      b.onclick = () => setTab(b.dataset.shortcut);
    });
    const dismiss = e => {
      if (menuOpen() && !sidebar.contains(e.target)) setMenu(false);
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && menuOpen()) {
        setMenu(false);
        toggle.focus();
      }
    });
    window.addEventListener('resize', () => {
      if (menuOpen() && !toggle.offsetWidth) setMenu(false);
    });
  }

  return Object.freeze({
    save,
    notify,
    options,
    metrics,
    setTab,
    render,
    empty,
    openModal,
    fieldError,
    commit,
    confirmModal,
    bindEvents,
  });
};
