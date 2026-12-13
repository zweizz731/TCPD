/* TCPD-V7.49 */
'use strict';

// 本機快取、備份預覽及離線草稿
const createOffline = app => {
  const { shared } = app;
  const { $ } = app.core;
  const { fullAdmin, can } = app.permissions;
  const { notify } = app.navigation;

  // 本機備份預覽沿用唯讀介面，結束時先恢復原雲端資料。預覽內容不得進入暫存或上傳流程。
  shared.localPreview = null;

  const canPreviewBackup = () =>
    fullAdmin() &&
    !!shared.authToken &&
    !shared.offlineMode &&
    !shared.cloudWriting &&
    !shared.cloudPending &&
    !app.supabase.editingNow();

  function savePublicCache() {
    if (!shared.cloudReady || shared.offlineMode || shared.isAdmin) return;
    try {
      localStorage.setItem(
        app.archives.V7_CACHE,
        JSON.stringify({
          scope: 'public',
          revision: shared.cloudRevision,
          when: Date.now(),
          state: JSON.parse(app.images.encodeLocalData(shared.data)),
        })
      );
    } catch {}
  }

  function readLocal(key) {
    try {
      return JSON.parse(localStorage.getItem(key) || 'null');
    } catch {
      return null;
    }
  }

  function offlineButtons() {
    const allowed = fullAdmin() && !!shared.authToken;
    $('offlineToggle').hidden =
      !allowed || !shared.cloudReady || shared.cloudWriting || !!shared.cloudPending || shared.offlineMode;
    $('offlineExit').hidden = !shared.offlineMode || (!allowed && !shared.localPreview);
    $('offlineExit').textContent = shared.localPreview ? '結束本機預覽' : '離線結束／嘗試同步';
    $('offlineDraft').hidden = !allowed || !readLocal(app.archives.V7_DRAFT);
    $('offlineFileButton').hidden =
      !allowed || shared.offlineMode || shared.cloudWriting || !!shared.cloudPending;
    $('offlineDownload').hidden = !allowed || !shared.offlineMode;
  }

  function persistDraft() {
    if (!shared.offlineMode || !fullAdmin() || !shared.authToken) return;
    try {
      localStorage.setItem(
        app.archives.V7_DRAFT,
        JSON.stringify({
          base: shared.offlineBase,
          when: Date.now(),
          state: JSON.parse(app.images.encodeLocalData(shared.data)),
        })
      );
      return true;
    } catch {
      notify('本機容量不足，請立即下載離線草稿！');
      return false;
    }
  }

  function restoreCachedView() {
    if (shared.cloudReady || shared.isAdmin || shared.offlineMode) return false;
    const c = readLocal(app.archives.V7_CACHE);
    if (c?.scope !== 'public') return false;
    try {
      shared.data = app.archives.archiveValidated(c.state);
      app.navigation.render();
      return true;
    } catch {
      return false;
    }
  }

  function startOffline() {
    if (!can('offline')) return;
    if (
      !shared.isAdmin ||
      !shared.authToken ||
      !shared.cloudReady ||
      shared.cloudWriting ||
      shared.cloudPending ||
      shared.offlineMode
    )
      return;
    if (readLocal(app.archives.V7_DRAFT)) {
      notify('已有離線草稿，請先處理或下載舊草稿。');
      return;
    }
    if (!confirm('進入離線緊急模式？修改只會暫存在本機，不會立即上傳。')) return;
    shared.offlineMode = true;
    shared.offlineBase = shared.cloudRevision;
    shared.active = 'officers';
    persistDraft();
    app.navigation.render();
    app.supabase.cloudStatus(
      'OFFLINE DRAFT / 本機暫存',
      '離線修改未上傳；請下載草稿並於恢復連線後手動同步。'
    );
  }

  async function recoverDraft() {
    if (!can('offline')) throw Error('無法復原草稿，請確認登入狀態。');
    if (!shared.isAdmin || !shared.authToken || shared.cloudWriting || shared.cloudPending)
      throw Error('請先登入及完成現有同步。');
    const d = shared.offlineMode
      ? { base: shared.offlineBase, state: JSON.parse(app.images.encodeLocalData(shared.data)) }
      : readLocal(app.archives.V7_DRAFT);
    if (!d) throw Error('找不到草稿。');
    const epoch = shared.accessEpoch;
    const next = app.archives.archiveValidated(d.state);
    const remote = await app.supabase.cloudRPC('tcpd_read', {}, shared.authToken);
    if (epoch !== shared.accessEpoch || !fullAdmin() || remote.role !== 'admin')
      throw Error('登入已失效。');
    if (Number(remote.revision) !== Number(d.base)) {
      app.archives.downloadV7(
        app.images.draftJSON(next),
        'TCPD-offline-conflict-' + app.personnel.todayDate() + '.json'
      );
      throw Error('雲端版本已變更，已下載草稿；請先載入雲端最新版本，再人工比對合併。');
    }
    if (!confirm('雲端版本與草稿基礎版本一致，確定上傳全部離線更動？')) return;
    shared.offlineMode = false;
    shared.offlineBase = null;
    shared.cloudRevision = Number(remote.revision);
    shared.cloudReady = true;
    shared.cloudError = false;
    shared.cloudConflict = false;
    shared.archivePendingAction = 'offline_recovery';
    shared.data = next;
    shared.active = 'officers';
    app.supabase.queueCloudSave();
    app.navigation.render();
  }

  function bindEvents() {
    $('offlineToggle').onclick = startOffline;
    $('offlineExit').onclick = async () => {
      if (!shared.offlineMode || !shared.authToken) return;
      if (shared.localPreview) {
        shared.data = shared.localPreview.data;
        shared.localPreview = null;
        shared.offlineMode = false;
        shared.isAdmin = true;
        shared.adminLevel = 'full';
        shared.accessEpoch++;
        shared.cloudEpoch++;
        shared.active = 'officers';
        shared.profileId = null;
        shared.chosen = null;
        shared.selectedUniform = null;
        shared.departmentUniformOpen = false;
        shared.query = shared.rankFilter = shared.deptFilter = shared.personnelFilter = '';
        app.navigation.render();
        app.supabase.cloudStatus('CLOUD / 同步中');
        void app.supabase.pullCloud(true);
        return;
      }
      if (!fullAdmin()) return;
      try {
        await recoverDraft();
      } catch (e) {
        notify(app.archives.archiveError(e));
      }
    };
    $('offlineDraft').onclick = async () => {
      if (!fullAdmin() || !shared.authToken) return;
      try {
        const d = readLocal(app.archives.V7_DRAFT);
        if (!d) return;
        const option = prompt('離線草稿：輸入 1 嘗試上傳、2 下載 JSON、3 刪除本機草稿。', '1');
        if (option === '1') await recoverDraft();
        else if (option === '2')
          app.archives.downloadV7(
            app.images.draftJSON(app.archives.archiveValidated(d.state)),
            'TCPD-offline-draft-' + app.personnel.todayDate() + '.json'
          );
        else if (option === '3' && confirm('確定刪除本機離線草稿？未上傳更動將遺失。')) {
          localStorage.removeItem(app.archives.V7_DRAFT);
          if (shared.offlineMode) {
            shared.offlineMode = false;
            shared.offlineBase = null;
            shared.cloudReady = false;
            shared.data = app.data.emptyData();
            app.navigation.render();
            void app.supabase.pullCloud(true);
          }
          offlineButtons();
        }
      } catch (e) {
        notify(app.archives.archiveError(e));
      }
    };
    $('offlineDownload').onclick = () => {
      if (fullAdmin() && shared.authToken && shared.offlineMode)
        app.archives.downloadV7(
          app.images.draftJSON(shared.data),
          'TCPD-offline-draft-' + app.personnel.todayDate() + '.json'
        );
    };
    $('offlineFileButton').onclick = () => {
      if (canPreviewBackup()) $('offlineFile').click();
      else if (fullAdmin()) notify('請先完成編輯與同步。');
    };
    $('offlineFile').onchange = async e => {
      const f = e.target.files[0],
        epoch = shared.accessEpoch;
      e.target.value = '';
      if (!f || !canPreviewBackup()) return;
      try {
        if (f.size > 50000000) throw Error('備份檔案過大。');
        const incoming = app.archives.archiveValidated(JSON.parse(await f.text()));
        if (epoch !== shared.accessEpoch || !canPreviewBackup()) return;
        shared.localPreview = { data: shared.data };
        shared.cloudEpoch++;
        shared.accessEpoch++;
        shared.offlineMode = true;
        shared.isAdmin = false;
        shared.adminLevel = 'viewer';
        shared.data = incoming;
        shared.active = 'officers';
        shared.profileId = null;
        shared.chosen = null;
        shared.selectedUniform = null;
        shared.departmentUniformOpen = false;
        shared.query = shared.rankFilter = shared.deptFilter = shared.personnelFilter = '';
        app.navigation.render();
        app.supabase.cloudStatus(
          'OFFLINE / 本機備份',
          '正在預覽本機備份。按「結束本機預覽」返回雲端資料。'
        );
      } catch (err) {
        notify(app.archives.archiveError(err));
      }
    };
  }

  return Object.freeze({
    savePublicCache,
    readLocal,
    offlineButtons,
    persistDraft,
    restoreCachedView,
    bindEvents,
  });
};
