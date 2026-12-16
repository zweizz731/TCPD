/* TCPD-V7.58 */
'use strict';

// 頁面切換、導覽與共用對話框
const createNavigation = app => {
  const { shared } = app;
  const { $, esc } = app.core;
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

  function options(kind, previous) {
    const selected = previous ?? app.station.lowest(kind);
    return app.station.ordered(kind)
      .filter(x => x.enabled || x.id === previous)
      .map(x => `<option value="${x.id}" ${x.id === selected ? 'selected' : ''}>${esc(x.zh)} · ${esc(x.en)}${x.enabled ? '' : '（已停用）'}</option>`)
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
      '',
      '警員人事檔案 · 職位、聯絡資訊、獎懲及在職日數',
      '＋ 新增警員',
    ],
    departments: ['04 / DIVISION RECORDS', '部門管理', '部門編制 · 成員及部門職位', '＋ 新增部門'],
    gallery: ['07B / MEMORY WALL', '照片牆', '', ''],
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
      '06 / ISSUE & EXCHANGE',
      '領用或兌換裝備表',
      '表內名單依職位及警編排列',
      '＋ 新增表格',
    ],
    signups: ['06B / OPERATION SIGN-UP', '行動報名', '一般報名或公平抽選 · 在職警員行動名單', '＋ 新增行動'],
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

  function canVisit(tab) {
    if (!Object.hasOwn(pages, tab)) return false;
    if (tab === 'history') return can('history') && !shared.offlineMode;
    if (tab === 'archives') return fullAdmin() && !shared.offlineMode;
    if (tab === 'settings') return shared.isAdmin;
    return true;
  }

  function addressTab() {
    const tab = location.hash.slice(1);
    return Object.hasOwn(pages, tab) ? tab : 'dashboard';
  }

  function pageLink(tab) {
    const url = new URL(location.href);
    url.search = '';
    url.hash = tab;
    return url.href;
  }

  // 只有點選選單才增加瀏覽紀錄。同步、登出和內部轉頁只校正目前的網址。
  let loginTarget = null;
  function syncAddress(push = false) {
    const hash = '#' + shared.active;
    if (loginTarget || location.hash === hash) return;
    if (!push && !location.hash && shared.active === 'dashboard') return;
    try {
      if (push) history.pushState(null, '', hash);
      else history.replaceState(history.state, '', hash);
    } catch {
      if (push) location.hash = hash;
      else location.replace(hash);
    }
  }

  function followAddress(initial = false) {
    const tab = addressTab();
    if (loginTarget && $('loginDialog').open) {
      // 登入途中切到另一個管理頁連結，沿用目前的登入視窗。
      if (!canVisit(tab)) {
        loginTarget = tab;
        return;
      }
      $('loginDialog').close();
    }
    if (!initial && document.querySelector('dialog[open]')) return syncAddress();
    if (!canVisit(tab)) {
      if (shared.isAdmin || shared.localPreview) return syncAddress();
      loginTarget = tab;
      $('adminToggle').click();
      return;
    }
    if (initial) shared.active = tab;
    else if (shared.active !== tab) setTab(tab, false);
    syncAddress();
  }

  function startRoute() {
    window.addEventListener('hashchange', () => followAddress());
    $('loginDialog').addEventListener('close', () => {
      if (!loginTarget) return;
      const tab = loginTarget;
      loginTarget = null;
      if (addressTab() === tab && canVisit(tab)) setTab(tab, false);
      syncAddress();
      // 初次讀取可能因登入視窗開啟而暫停。
      if (!shared.cloudReady) void app.supabase.pullCloud(true);
    });
    followAddress(true);
  }

  async function copyPageLink() {
    const url = pageLink(shared.active);
    const title = document.querySelector('.nav [aria-current="page"]').textContent;
    try {
      await navigator.clipboard.writeText(url);
      notify(`已複製「${title}」連結`);
    } catch {
      const dialog = app.settings.makeV78Dialog('pageLinkDialog', '複製頁面連結');
      const body = dialog.querySelector('[data-v78-body]');
      body.innerHTML = '<label class="field">請複製下方網址<input type="text" readonly></label>';
      const input = body.querySelector('input');
      input.value = url;
      input.focus();
      input.select();
    }
  }

  function setTab(tab, push = true) {
    if (!canVisit(tab)) return;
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
    if (push) syncAddress(true);
    render();
    if ($('menuToggle').offsetWidth) {
      setMenu(false);
      $('pageTitle').focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }

  let displayedTab;
  function render() {
    app.station.apply();
    $('permissionAdmin').hidden = !fullAdmin() || shared.offlineMode;
    if (!canVisit(shared.active)) {
      shared.active = 'officers';
      shared.profileId = null;
      shared.query = shared.rankFilter = shared.deptFilter = shared.personnelFilter = '';
    }
    if (displayedTab !== shared.active) syncAddress();
    displayedTab = shared.active;
    for (const tab of ['settings', 'history', 'archives'])
      document.querySelector(`[data-tab="${tab}"]`).hidden = !canVisit(tab);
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
      $('pageTitle').textContent = app.station.identity().name;
      prefix.textContent = app.station.identity().english + ' / ';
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
    if (shared.active === 'gallery') app.gallery.render();
    app.gallery?.sync();
    if (shared.active === 'documents') app.documents.renderDocuments();
    if (shared.active === 'robbery') app.robbery.render();
    if (shared.active === 'ranks') app.station.render();
    if (shared.active === 'settings') app.archives.renderSettings();
    if (shared.active === 'history') app.archives.renderHistory();
    if (shared.active === 'archives') app.archives.renderArchives();
    if (shared.active === 'equipment') app.equipment.renderEquipment();
    if (shared.active === 'issuance') app.issuance.renderIssues();
    if (shared.active === 'signups') app.signups.render();
    if (shared.active === 'vehicles') app.vehicles.renderVehicles();
    if (shared.active === 'uniform') app.uniforms.renderUniform();
    app.interview?.sync();
  }

  function empty(title, detail, action, label) {
    return `<div class="empty"><span class="stamp">NO RECORDS</span><strong>${title}</strong><p>${detail}</p>${action ? `<button class="primary" data-action="${action}">${label}</button>` : ''}</div>`;
  }

  function openModal(code, title, body, handler, saveLabel = '儲存', readOnly = false) {
    if (!shared.isAdmin && !readOnly) return;
    shared.modalReadOnly = readOnly;
    $('modalSave').disabled = false;
    $('modalBody').onpaste = null;
    $('cancelModal').hidden = readOnly;
    $('modalCode').textContent = code.replace(/^TCPD(?= \/)/, () => app.station.identity().code);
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
    $('copyPageLink').onclick = copyPageLink;
    sidebar.querySelectorAll('[data-tab], [data-shortcut]').forEach(link => {
      const tab = link.dataset.tab || link.dataset.shortcut;
      if (location.search) link.href = pageLink(tab);
      link.onclick = e => {
        if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        setTab(tab);
      };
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
    startRoute,
    render,
    empty,
    openModal,
    fieldError,
    commit,
    confirmModal,
    bindEvents,
  });
};
