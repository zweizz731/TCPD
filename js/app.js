/* TCPD-V7.58 */
'use strict';

// 建立功能模組、註冊事件並啟動網站

(() => {
  if (document.documentElement.hasAttribute('data-load-error')) return;
  // 登入資料和狀態只保留在本次啟動的閉包中。
  const shared = {};
  const app = { shared };
  app.config = createConfig();
  app.fines = createFines(app);
  const fineRouteId = new URL(location.href).searchParams.get(app.fines.FINE_ROUTE_PARAM);
  if (fineRouteId !== null) {
    app.fines.startFineLiveRoute(fineRouteId);
  } else {
    // 建好所有功能後才綁定事件，避免載入時讀取尚未建立的介面。
    app.seeds = createSeeds();
    app.core = createCore(app);
    app.permissions = createPermissions(app);
    app.station = createStation(app);
    app.settings = createSettings(app);
    app.data = createData(app);
    app.images = createImages(app);
    app.personnel = createPersonnel(app);
    app.navigation = createNavigation(app);
    app.roster = createRoster(app);
    app.interview = createInterview(app);
    app.profile = createProfile(app);
    app.dashboard = createDashboard(app);
    app.departments = createDepartments(app);
    app.uniforms = createUniforms(app);
    app.catalog = createCatalog(app);
    app.equipment = createEquipment(app);
    app.issuance = createIssuance(app);
    app.signups = createSignups(app);
    app.vehicles = createVehicles(app);
    app.gallery = createGallery(app);
    app.documents = createDocuments(app);
    app.robbery = createRobbery(app);
    app.announcements = createAnnouncements(app);
    app.notices = createNotices(app);
    app.ticker = createTicker(app);
    app.promotions = createPromotions(app);
    app.supabase = createSupabase(app);
    app.archives = createArchives(app);
    app.offline = createOffline(app);
    app.actions = createActions(app);
    Object.freeze(app);
    app.navigation.bindEvents();
    app.roster.bindEvents();
    app.interview.bindEvents();
    app.gallery.bindEvents();
    app.equipment.bindEvents();
    app.actions.bindEvents();
    app.signups.bindEvents();
    app.supabase.bindEvents();
    app.archives.bindEvents();
    app.offline.bindEvents();
    app.permissions.bindEvents();
    app.announcements.bindEvents();
    app.navigation.startRoute();

    // 取得初始資料並維持原本的刷新週期。
    setInterval(() => void app.settings.refreshV78Config(), 10000);
    window.addEventListener('focus', () => void app.settings.refreshV78Config());
    window.addEventListener('online', () => void app.settings.refreshV78Config());
    setInterval(() => {
      if (shared.active === 'dashboard' && !document.hidden && !document.querySelector('dialog[open]'))
        app.dashboard.renderDashboard();
    }, 30000);
    void app.settings.refreshV78Config();
    setInterval(() => void app.notices.refreshV79Notices(), 10000);
    window.addEventListener('focus', () => void app.notices.refreshV79Notices());
    window.addEventListener('online', () => void app.notices.refreshV79Notices());
    app.navigation.render();
    app.supabase.cloudStatus('SYNCING / 讀取雲端…');
    void app.supabase.pullCloud(true);
    app.supabase.startRealtime();
    setInterval(app.personnel.refreshRankHighlights, 1000);
    window.addEventListener('focus', app.personnel.refreshRankHighlights);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) app.personnel.refreshRankHighlights();
    });
    let lastDay = app.personnel.todayDate();
    setInterval(() => {
      const t = app.personnel.todayDate();
      if (t !== lastDay) {
        lastDay = t;
        if (shared.active === 'officers' || shared.active === 'former') {
          if (shared.profileId) app.profile.renderOfficerProfile();
          else app.roster.renderOfficerRows();
        }
      }
    }, 30000);
    window.tcpdSiteUpdateBlocked = () =>
      !!(shared.cloudPending || shared.cloudWriting || shared.offlineMode || app.gallery.editing() || app.supabase.editingNow());
  }
  startVersionWatcher();
})();
