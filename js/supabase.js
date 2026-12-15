/* TCPD-V7.58 */
'use strict';

// 帳戶登入、雲端同步及即時連線
const createSupabase = app => {
  const { shared } = app;
  const { $ } = app.core;
  const { fullAdmin, can } = app.permissions;
  const { notify } = app.navigation;

  // Supabase authentication and cloud state synchronization.
  // Public account identifiers only; passwords are verified exclusively by Supabase Auth.
  const ADMIN_ACCOUNTS = ['tcpd-full@example.com', 'tcpd-standard@example.com'];

  shared.authToken = null;
  let authTimer = null;
  let loginAttempt = 0;

  const authHeaders = () => ({ apikey: app.config.AUTH_KEY, 'Content-Type': 'application/json' });

  // 新增的登入沿用單一密碼欄。內部帳號與後端使用相同規格，不需要下載帳號清單。
  async function standardAccount(password) {
    const bytes = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', bytes.encode(password), 'PBKDF2', false, ['deriveBits']);
    const id = await crypto.subtle.deriveBits({
      name: 'PBKDF2', hash: 'SHA-256', iterations: 600000,
      salt: bytes.encode('tcpd/standard/v1/' + new URL(app.config.AUTH_URL).hostname),
    }, key, 160);
    const hex = Array.from(new Uint8Array(id), n => n.toString(16).padStart(2, '0')).join('');
    return 'tcpd-' + hex + '@example.invalid';
  }

  async function* loginAccounts(password) {
    yield* ADMIN_ACCOUNTS;
    if (validNewPassword(password) && crypto.subtle) yield await standardAccount(password);
  }

  function validNewPassword(password) {
    return /^[!-~]{12,72}$/.test(password) && /[a-z]/i.test(password) && /[0-9]/.test(password);
  }

  async function passwordRequest(data) {
    if (!fullAdmin() || !shared.authToken || shared.offlineMode || shared.localPreview)
      throw Error('請重新登入後再試。');
    const epoch = shared.accessEpoch;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const url = new URL('/functions/v1/tcpd-add-admin', app.config.AUTH_URL);
      const response = await fetch(url, {
        method: 'POST', headers: { ...authHeaders(), Authorization: 'Bearer ' + shared.authToken },
        body: JSON.stringify(data), cache: 'no-store', redirect: 'error', signal: controller.signal,
      });
      if (response.status === 409) throw Error(data.action
        ? '這筆資料已變更，請重新整理後再操作。' : '這組密碼已使用，請換一組。');
      if ([401, 403].includes(response.status) || shared.accessEpoch !== epoch || !fullAdmin())
        throw Error('請重新登入後再試。');
      if (response.status === 422) throw Error('請換一組較難猜測的密碼。');
      if (response.status === 429) throw Error('操作過於頻繁，請稍後再試。');
      if (!response.ok) throw Error(data.action ? '操作未完成，請重新整理後再試。' : '無法完成新增，請稍後再試。');
      const body = await response.json();
      if (data.action === 'list') {
        if (!Array.isArray(body.entries)) throw Error('無法讀取清單，請重新整理。');
        return body.entries;
      }
      if (data.action ? body.changed !== true : body.created !== true) throw Error('無法確認操作結果，請重新整理。');
    } finally {
      clearTimeout(timeout);
    }
  }

  async function addStandardPassword(password, label = '') {
    if (!validNewPassword(password)) throw Error('請確認密碼格式。');
    await passwordRequest(label ? { password, label } : { password });
  }

  const listPasswords = () => passwordRequest({ action: 'list' });
  const renamePassword = (entry, label) =>
    passwordRequest({ action: 'rename', id: entry.id, expectedLabel: entry.label, label });
  const deletePassword = entry =>
    passwordRequest({ action: 'delete', id: entry.id, expectedLabel: entry.label });

  async function revokeAuth(token) {
    if (token) {
      try {
        await fetch(app.config.AUTH_URL + '/logout?scope=local', {
          method: 'POST',
          headers: { ...authHeaders(), Authorization: 'Bearer ' + token },
        });
      } catch {}
    }
  }

  function closeLogin() {
    loginAttempt++;
    $('adminPassword').value = '';
    $('loginError').hidden = true;
    if ($('loginDialog').open) $('loginDialog').close();
  }

  function leaveAdmin(message, revoked = false) {
    if (shared.offlineMode && fullAdmin()) app.offline.persistDraft();
    shared.offlineMode = false;
    shared.offlineBase = null;
    shared.localPreview = null;
    shared.archivePendingAction = 'edit';
    if (shared.cloudWriting) {
      const epoch = shared.accessEpoch;
      setTimeout(() => { if (epoch === shared.accessEpoch) leaveAdmin(message, revoked); }, 500);
      return;
    }
    if (shared.cloudPending) {
      if (!revoked) downloadCloudBackup(shared.cloudPending, 'TCPD-未同步備份');
      shared.cloudPending = null;
    }
    const token = shared.authToken;
    shared.authToken = null;
    clearTimeout(authTimer);
    shared.cloudEpoch++;
    shared.cloudReady = false;
    shared.cloudRevision = null;
    shared.isAdmin = false;
    shared.adminLevel = 'viewer';
    shared.personnelFilter = '';
    shared.promotionCode = '01X';
    $('promotionPreview')?.close();
    shared.roleRules = {};
    shared.restoreSource = null;
    shared.accessEpoch++;
    shared.submitHandler = null;
    shared.modalReadOnly = false;
    shared.uniformEditing = false;
    app.roster.closeQuickEditor();
    if ($('modal').open) $('modal').close();
    $('importFile').value = '';
    $('offlineFile').value = '';
    $('permissionDialog')?.remove();
    $('addPasswordDialog')?.close();
    $('passwordManager')?.close();
    $('systemSettingsDialog')?.remove();
    $('tickerDialog')?.close();
    shared.selectedHistory = null;
    shared.selectedChanges = [];
    shared.backupCursor = shared.historyCursor = null;
    shared.backupTrail = [];
    shared.historyTrail = [];
    shared.archiveRequest++;
    shared.data = app.data.emptyData();
    app.navigation.render();
    notify(message);
    void revokeAuth(token);
    void pullCloud(true);
  }

  // 刪除登入資格不會改動名冊版號，另以原本的權限檢查讓舊分頁退出管理畫面。
  let checkingAccess = false;
  async function checkAdminAccess() {
    if (checkingAccess || document.hidden || shared.offlineMode || !shared.authToken ||
        !shared.isAdmin || fullAdmin() || shared.localPreview) return;
    const token = shared.authToken;
    checkingAccess = true;
    try {
      await cloudRPC('tcpd_permissions', {}, token);
    } catch (error) {
      if (shared.authToken === token && (error.code === '42501' || error.status === 401))
        leaveAdmin('登入已失效，已退出管理模式。', true);
    } finally {
      checkingAccess = false;
    }
  }

  // V6.4.5 (CloudSync retained): read sanitized visitor state, authenticated writes, optimistic revision locking.
  shared.cloudRevision = null;
  shared.cloudReady = false;
  shared.cloudWriting = false;
  let cloudReading = false;
  shared.cloudPending = null;
  shared.cloudError = false;
  shared.cloudConflict = false;
  shared.cloudEpoch = 0;

  const REST_URL = app.config.AUTH_URL.replace(/\/auth\/v1$/, '/rest/v1/rpc/');

  async function cloudRPC(name, args = {}, token = null) {
    const headers = {
      apikey: app.config.AUTH_KEY,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache',
    };
    if (token) headers.Authorization = 'Bearer ' + token;
    const controller = new AbortController(),
      timer = setTimeout(() => controller.abort(), 25000);
    try {
      const r = await fetch(REST_URL + name, {
        method: 'POST',
        headers,
        body: JSON.stringify(args),
        cache: 'no-store',
        signal: controller.signal,
      });
      let body;
      try {
        body = await r.json();
      } catch {
        throw Error('雲端回應格式錯誤 (' + r.status + ')');
      }
      if (!r.ok) {
        const e = Error(
          body.code === '42501' ? '無法執行此操作，請確認登入狀態。' : body.message || 'HTTP ' + r.status
        );
        e.code = body.code;
        e.status = r.status;
        throw e;
      }
      return body;
    } finally {
      clearTimeout(timer);
    }
  }

  function decodeCloud(remote) {
    if (
      !remote ||
      !Number.isSafeInteger(Number(remote.revision)) ||
      remote.revision == null ||
      !remote.state
    )
      throw Error('雲端資料格式錯誤');
    return {
      revision: Number(remote.revision),
      data: app.data.validate(app.images.decodeLocalData(JSON.stringify(remote.state))),
    };
  }

  function cloudStatus(text, warning = '') {
    $('statusText').textContent = text;
    $('status').classList.toggle('bad', !!warning);
    $('warning').hidden = !warning;
    $('warning').textContent = warning;
    $('cloudRetry').hidden =
      !shared.isAdmin || !shared.cloudPending || shared.cloudWriting || shared.cloudConflict;
    $('cloudBackup').hidden = !can('export') || !shared.cloudPending;
    $('cloudBackup').textContent = '匯出備份（未同步）';
    $('cloudDiscard').hidden = !shared.isAdmin || !shared.cloudPending || shared.cloudWriting;
    $('cloudRefresh').disabled = shared.cloudWriting || !!shared.cloudPending || shared.offlineMode;
    app.offline.offlineButtons();
  }

  function editingNow() {
    return (
      shared.uniformEditing ||
      !!shared.quickEditor ||
      $('modal').open ||
      $('loginDialog').open ||
      !!document.querySelector('#view form:focus-within')
    );
  }

  function downloadCloudBackup(obj, prefix) {
    const blob = new Blob([app.images.draftJSON(obj)], { type: 'application/json' }),
      url = URL.createObjectURL(blob),
      a = document.createElement('a');
    a.href = url;
    a.download = prefix + '-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function pullCloud(force = false) {
    if (
      shared.offlineMode ||
      cloudReading ||
      shared.cloudWriting ||
      shared.cloudPending ||
      (!force && editingNow())
    )
      return;
    const epoch = shared.cloudEpoch,
      token = shared.isAdmin ? shared.authToken : null;
    cloudReading = true;
    try {
      if (!force && shared.cloudReady) {
        const v = await cloudRPC('tcpd_revision', {}, token);
        if (epoch !== shared.cloudEpoch || shared.cloudWriting || shared.cloudPending || editingNow())
          return;
        if (Number(v) === shared.cloudRevision) {
          shared.cloudError = false;
          cloudStatus('CLOUD ONLINE / 雲端同步正常');
          return;
        }
      }
      const remote = await cloudRPC('tcpd_read', {}, token);
      if (epoch !== shared.cloudEpoch || shared.cloudWriting || shared.cloudPending || editingNow()) return;
      if (token && remote.role !== 'admin') throw Error('登入已失效，請重新登入。');
      const next = decodeCloud(remote);
      const changed = !shared.cloudReady || next.revision !== shared.cloudRevision;
      if (token && (changed || force)) {
        const rules = await cloudRPC('tcpd_permissions', {}, token);
        if (epoch !== shared.cloudEpoch || shared.cloudWriting || shared.cloudPending || editingNow())
          return;
        shared.roleRules = rules;
      }
      shared.cloudRevision = next.revision;
      shared.cloudReady = true;
      shared.cloudError = false;
      if (changed) {
        shared.data = next.data;
        app.offline.savePublicCache();
        app.navigation.render();
      }
      cloudStatus('CLOUD ONLINE / 雲端同步正常');
    } catch (e) {
      if (epoch === shared.cloudEpoch) {
        shared.cloudError = true;
        const cached = app.offline.restoreCachedView();
        cloudStatus(
          'CLOUD OFFLINE / 同步異常',
          cached
            ? '雲端讀取失敗，目前為上次本機快照（非最新資料）。'
            : '雲端讀取失敗，顯示內容可能不是最新資料。請按「同步最新資料」重試。'
        );
      }
    } finally {
      cloudReading = false;
    }
  }

  function queueCloudSave() {
    if (shared.offlineMode && shared.isAdmin && shared.authToken) {
      app.offline.persistDraft();
      cloudStatus('OFFLINE DRAFT / 本機暫存', '離線修改未上傳；恢復連線後請手動同步。');
      return;
    }
    if (
      !shared.isAdmin ||
      !shared.authToken ||
      !shared.cloudReady ||
      shared.cloudRevision === null ||
      shared.cloudWriting ||
      shared.cloudPending
    ) {
      cloudStatus('CLOUD ERROR / 未能上傳', '尚未完成雲端同步，請重新登入或重試。');
      return;
    }
    shared.cloudPending = JSON.parse(JSON.stringify(shared.data));
    shared.cloudConflict = false;
    void flushCloud();
  }

  async function flushCloud() {
    if (
      !shared.isAdmin ||
      !shared.authToken ||
      !shared.cloudPending ||
      shared.cloudWriting ||
      shared.cloudConflict
    )
      return;
    shared.cloudWriting = true;
    shared.cloudEpoch++;
    const pending = shared.cloudPending,
      expected = shared.cloudRevision,
      token = shared.authToken;
    cloudStatus('SYNCING / 正在上傳…');
    try {
      const state = JSON.parse(app.images.encodeLocalData(pending)),
        action = shared.archivePendingAction;
      if (action !== 'edit' && !fullAdmin()) throw Error('無法儲存備份，請確認登入狀態。');
      const revision =
        action === 'edit'
          ? await cloudRPC('tcpd_write', { new_state: state, expected_revision: expected }, token)
          : (
              await cloudRPC(
                'tcpd_archive',
                {
                  op: 'protected_write',
                  args: {
                    state,
                    action,
                    expected_revision: expected,
                    ...((action === 'restore' || action === 'single_restore') && shared.restoreSource
                      ? shared.restoreSource
                      : {}),
                  },
                },
                token
              )
            ).revision;
      if (!Number.isSafeInteger(Number(revision)) || Number(revision) <= expected)
        throw Error('雲端未確認儲存');
      shared.cloudRevision = Number(revision);
      shared.cloudPending = null;
      shared.cloudError = false;
      shared.cloudWriting = false;
      shared.archivePendingAction = 'edit';
      shared.restoreSource = null;
      const draft = fullAdmin() && app.offline.readLocal(app.archives.V7_DRAFT);
      if (draft && Number(draft.base) === expected && app.archives.equalJSON(draft.state, state)) {
        try {
          localStorage.removeItem(app.archives.V7_DRAFT);
        } catch {}
      }
      app.offline.savePublicCache();
      cloudStatus('CLOUD ONLINE / 雲端同步正常');
      if (shared.active === 'officers' && !shared.profileId) app.notices.renderV79Notices();
      if (['history', 'archives'].includes(shared.active)) app.navigation.render();
      notify('已成功儲存至雲端');
    } catch (e) {
      shared.cloudWriting = false;
      shared.cloudError = true;
      shared.cloudConflict = e.code === '40001' || /revision conflict/i.test(e.message);
      cloudStatus(
        'CLOUD ERROR / 尚未同步',
        shared.cloudConflict
          ? '雲端資料已更新，為防止覆蓋，已停止上傳。請先下載未同步備份，再載入雲端最新版本並重新套用必要更動。'
          : '上傳未獲確認。請重試；若伺服器已接收先前變更，可能出現版本衝突。請先下載未同步備份。'
      );
      const identifierError = String(e.message || '').startsWith('TCPD_IDENTIFIER:');
      if (identifierError) {
        cloudStatus('CLOUD ERROR / 號碼驗證未通過', e.message.replace('TCPD_IDENTIFIER: ', '') + ' 未寫入雲端。請先保留未同步備份，再載入最新資料並修正。');
      }
      notify(identifierError ? e.message.replace('TCPD_IDENTIFIER: ', '') : '雲端尚未確認儲存');
    }
  }

  // Prevent new edits while a write is pending or while the cloud is unavailable. Keep recovery controls usable.
  function blockCloudEdit(e) {
    const target = e.target;
    if (target.closest('[data-fine-open]')) return;
    if (shared.offlineMode && shared.isAdmin) {
      if (target.closest('[data-action="import"],[data-action="reset"],#importFile')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        notify('此操作需要連線並建立雲端備份。');
      }
      return;
    }
    if (
      !shared.isAdmin ||
      (!shared.cloudWriting && !shared.cloudPending && shared.cloudReady && !shared.cloudError)
    )
      return;
    if (target.closest('#cloudTools,#adminToggle,[data-action="export"],#cancelModal,#closeModal')) return;
    if (target.closest('#view,#mainAction,#modal')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      notify('請先完成雲端同步或下載未同步備份');
    }
  }

  // V6.4.7 Realtime: only revision signals are subscribed to; data still comes from tcpd_read.
  let rtClient = null;
  let rtChannel = null;
  let rtLoading = false;
  let rtRetryTimer = null;
  let rtHighest = null;
  let rtCatchup = false;
  let rtBusy = false;
  let rtGeneration = 0;

  function rtStatus(label) {
    $('realtimeStatus').textContent = 'REALTIME / ' + label;
  }

  function rtScheduleRetry() {
    if (rtRetryTimer !== null) return;
    rtRetryTimer = setTimeout(() => {
      rtRetryTimer = null;
      startRealtime();
    }, 30000);
  }

  function rtSignal(revision) {
    const n = Number(revision);
    if (revision == null || !Number.isSafeInteger(n)) return;
    rtHighest = rtHighest === null ? n : Math.max(rtHighest, n);
    void rtDrain();
  }

  async function rtDrain() {
    if (
      shared.offlineMode ||
      rtBusy ||
      cloudReading ||
      shared.cloudWriting ||
      shared.cloudPending ||
      editingNow() ||
      document.hidden
    )
      return;
    if (!rtCatchup && (rtHighest === null || (shared.cloudReady && shared.cloudRevision >= rtHighest)))
      return;
    rtBusy = true;
    const reconnect = rtCatchup;
    rtCatchup = false;
    try {
      await pullCloud(false);
      if (shared.cloudError || !shared.cloudReady) rtCatchup = rtCatchup || reconnect;
    } finally {
      rtBusy = false;
    }
  }

  function startRealtime() {
    if (rtLoading || rtChannel) return;
    if (!window.supabase?.createClient) {
      rtLoading = true;
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.112.2';
      script.async = true;
      script.onload = () => {
        rtLoading = false;
        if (window.supabase?.createClient) startRealtime();
        else {
          rtStatus('備援同步（每 10 秒）');
          rtScheduleRetry();
        }
      };
      script.onerror = () => {
        rtLoading = false;
        script.remove();
        rtStatus('備援同步（每 10 秒）');
        rtScheduleRetry();
      };
      document.head.appendChild(script);
      return;
    }
    try {
      // No shared auth storage or administrator token is used by this read-only signal client.
      rtClient =
        rtClient ||
        window.supabase.createClient(app.config.AUTH_URL.replace(/\/auth\/v1$/, ''), app.config.AUTH_KEY, {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        });
      const generation = ++rtGeneration;
      rtChannel = rtClient
        .channel('tcpd-revision-signal')
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'tcpd_sync_signal', filter: 'id=eq.1' },
          payload => {
            if (generation === rtGeneration) rtSignal(payload.new?.revision);
          }
        )
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'tcpd_signup_signal', filter: 'id=eq.1' },
          payload => {
            if (generation === rtGeneration) app.signups.signal(payload.new?.revision);
          }
        );
      rtChannel.subscribe(status => {
        if (generation !== rtGeneration) return;
        if (status === 'SUBSCRIBED') {
          rtStatus('即時連線正常');
          void app.signups.refresh();
          rtCatchup = true;
          void rtDrain();
        } else if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) {
          rtStatus('備援同步（每 10 秒）');
          // The SDK automatically reconnects after errors; recreate a closed channel.
          if (status === 'CLOSED') {
            const old = rtChannel;
            rtChannel = null;
            rtGeneration++;
            if (old) void rtClient.removeChannel(old).catch(() => {});
            rtScheduleRetry();
          }
        }
      });
    } catch (e) {
      rtGeneration++;
      const old = rtChannel;
      rtChannel = null;
      if (old && rtClient) void rtClient.removeChannel(old).catch(() => {});
      rtStatus('備援同步（每 10 秒）');
      rtScheduleRetry();
    }
  }

  function bindEvents() {
    setInterval(checkAdminAccess, 15000);
    window.addEventListener('focus', checkAdminAccess);
    document.addEventListener('visibilitychange', checkAdminAccess);
    $('loginClose').onclick = $('loginCancel').onclick = closeLogin;
    $('loginDialog').addEventListener('close', () => {
      loginAttempt++;
      $('adminPassword').value = '';
      $('loginError').hidden = true;
    });
    $('adminToggle').onclick = () => {
      if (shared.isAdmin || shared.localPreview) {
        leaveAdmin('已登出');
        return;
      }
      $('adminPassword').value = '';
      $('loginError').hidden = true;
      $('loginDialog').showModal();
      $('adminPassword').focus();
    };
    $('adminPassword').addEventListener('input', () => {
      $('loginError').hidden = true;
    });
    $('loginForm').addEventListener('submit', async e => {
      e.preventDefault();
      const attempt = ++loginAttempt;
      const button = $('loginForm').querySelector('button[type="submit"]');
      button.disabled = true;
      $('loginError').hidden = true;
      const password = $('adminPassword').value.toLowerCase();
      $('adminPassword').value = '';
      let token = null;
      try {
        let result = null;
        for await (const email of loginAccounts(password)) {
          if (attempt !== loginAttempt || !$('loginDialog').open) return;
          const response = await fetch(app.config.AUTH_URL + '/token?grant_type=password', {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify({ email, password }),
            cache: 'no-store',
          });
          const candidate = await response.json();
          token = candidate.access_token || null;
          if (attempt !== loginAttempt || !$('loginDialog').open) {
            void revokeAuth(token);
            return;
          }
          if (response.ok && token) {
            result = candidate;
            break;
          }
          if (token) {
            void revokeAuth(token);
            token = null;
          }
          if (response.status === 429) throw new Error('登入嘗試過於頻繁，請稍後再試。');
          if (
            candidate.error_code !== 'invalid_credentials' &&
            candidate.error !== 'invalid_grant' &&
            !(response.status === 400 && candidate.error_code === 'email_not_confirmed')
          )
            throw new Error('登入服務暫時無法完成驗證，請稍後再試。');
        }
        if (!result || !token) throw new Error('密碼錯誤，請重新輸入。');
        const meta = result.user?.app_metadata || {};
        if (meta.tcpd_role !== 'admin' || result.user?.is_anonymous)
          throw new Error('登入失敗，請確認帳號設定。');
        const level = meta.tcpd_level === 'full' ? 'full' : 'standard';
        const expires = Number(result.expires_in);
        if (!Number.isFinite(expires) || expires <= 0) throw new Error('登入工作階段無效，請重試。');
        shared.authToken = token;
        token = null;
        clearTimeout(authTimer);
        authTimer = setTimeout(
          () => leaveAdmin('登入已逾時，請重新登入。'),
          Math.min(expires * 1000, 2147483647)
        );
        const remote = await cloudRPC('tcpd_read', {}, shared.authToken);
        if (attempt !== loginAttempt || !$('loginDialog').open) {
          const t = shared.authToken;
          shared.authToken = null;
          clearTimeout(authTimer);
          void revokeAuth(t);
          return;
        }
        if (remote.role !== 'admin') throw new Error('登入失敗，請確認雲端帳號設定。');
        const next = decodeCloud(remote);
        shared.roleRules = await cloudRPC('tcpd_permissions', {}, shared.authToken);
        if (attempt !== loginAttempt || !$('loginDialog').open) {
          const t = shared.authToken;
          shared.authToken = null;
          clearTimeout(authTimer);
          void revokeAuth(t);
          return;
        }
        shared.offlineMode = false;
        shared.offlineBase = null;
        shared.isAdmin = true;
        shared.adminLevel = level;
        shared.accessEpoch++;
        shared.cloudEpoch++;
        shared.cloudPending = null;
        shared.cloudRevision = next.revision;
        shared.data = next.data;
        shared.cloudReady = true;
        shared.cloudError = false;
        app.offline.savePublicCache();
        closeLogin();
        app.navigation.render();
        cloudStatus('CLOUD ONLINE / 雲端同步正常');
        notify(app.permissions.currentRoleName() + ' 登入成功');
      } catch (err) {
        void revokeAuth(token);
        if (!shared.isAdmin && shared.authToken) {
          void revokeAuth(shared.authToken);
          shared.authToken = null;
          clearTimeout(authTimer);
        }
        if (attempt === loginAttempt && $('loginDialog').open) {
          $('loginError').textContent =
            err instanceof TypeError ? '無法連線登入服務，請確認網路後重試。' : err.message;
          $('loginError').hidden = false;
        }
      } finally {
        button.disabled = false;
      }
    });
    $('cloudRefresh').onclick = () => {
      if (editingNow()) {
        notify('請先完成或取消目前編輯');
        return;
      }
      void pullCloud(true);
      void app.signups.refresh();
    };
    $('cloudRetry').onclick = () => void flushCloud();
    $('cloudBackup').onclick = () => {
      if (can('export') && shared.authToken && shared.cloudPending)
        downloadCloudBackup(shared.cloudPending, 'TCPD-未同步備份');
    };
    $('cloudDiscard').onclick = () => {
      if (!shared.isAdmin || !shared.cloudPending || shared.cloudWriting) return;
      if (!confirm('確定放棄未同步變更？建議先下載備份。')) return;
      shared.cloudPending = null;
      shared.archivePendingAction = 'edit';
      shared.restoreSource = null;
      shared.cloudConflict = false;
      shared.cloudReady = false;
      shared.data = app.data.emptyData();
      app.navigation.render();
      void pullCloud(true);
    };
    for (const event of ['click', 'change', 'submit', 'input'])
      document.addEventListener(event, blockCloudEdit, true);
    window.addEventListener('beforeunload', e => {
      if (shared.cloudPending || shared.cloudWriting) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
    setInterval(() => {
      if (!document.hidden) void pullCloud();
    }, 10000);
    // Events arriving during editing or writes remain pending until the page is idle.
    setInterval(() => {
      if (!shared.cloudError) void rtDrain();
    }, 750);
    window.addEventListener('online', () => {
      rtCatchup = true;
      void rtDrain();
      startRealtime();
    });
    window.addEventListener('focus', () => void rtDrain());
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) void rtDrain();
    });
    window.addEventListener('focus', () => void pullCloud());
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) void pullCloud();
    });
  }

  return Object.freeze({
    validNewPassword,
    addStandardPassword,
    listPasswords,
    renamePassword,
    deletePassword,
    cloudRPC,
    cloudStatus,
    editingNow,
    pullCloud,
    queueCloudSave,
    startRealtime,
    bindEvents,
  });
};
