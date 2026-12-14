/* TCPD-V7.58 */
'use strict';

// 角色權限、操作檢查及權限設定
const createPermissions = app => {
  const { shared } = app;
  const { $, esc } = app.core;

  shared.isAdmin = false;
  shared.adminLevel = 'viewer';
  shared.accessEpoch = 0;
  shared.modalReadOnly = false;
  shared.profileId = null;

  const fullAdmin = () => shared.isAdmin && shared.adminLevel === 'full';

  // V7.26 顯示名稱依登入身分決定，與各頁的編輯狀態分開。
  const roleNames = { viewer: '警員', standard: '管理警員', full: '琉璃 薇薇' };

  const currentRoleName = () => (shared.localPreview ? roleNames.full : roleNames[shared.adminLevel]);

  const PERMISSION_LABELS = {
    personnel: '警員人事／入離職及職位、獎懲',
    departments: '部門編制／成員、資格、備註',
    uniforms: '基礎及部門警服',
    equipment: '警用裝備及購買資格',
    issuance: '領用或兌換裝備表',
    vehicles: '警用車輛',
    documents: '警用文件／罰金計算器／搶案規則',
    history: '歷史紀錄查看／比對',
    history_export: '歷史 LOG 匯出（介面）',
    single_restore: '單筆歷史還原',
    restore: '完整歷史版本還原',
    manual_backup: '手動建立雲端備份',
    export: '匯出目前資料備份（JSON）',
    import: '匯入完整 JSON（可取代所有資料）',
    reset: '清除全部資料',
    permanent_delete: '永久刪除人事檔案',
    offline: '離線暫存、復原與本機備份預覽',
  };

  shared.roleRules = {};
  shared.restoreSource = null;

  // V7.23 備份權限固定，舊設定或暫存的規則也不能額外開放。
  // 既有權限 API 要求保留 merge 欄位，固定關閉且不再提供合併操作。
  const standardBackupRules = Object.freeze({
    export: true,
    manual_backup: false,
    import: false,
    merge: false,
    reset: false,
    restore: false,
    single_restore: false,
    history_export: false,
    offline: false,
  });

  const can = k =>
    shared.isAdmin && (fullAdmin() || (standardBackupRules[k] ?? shared.roleRules[k]) === true);

  function permissionForPage() {
    return {
      officers: 'personnel',
      former: 'personnel',
      departments: app.uniforms.inDepartmentUniform()
        ? 'uniforms'
        : shared.profileId
          ? 'personnel'
          : 'departments',
      uniform: 'uniforms',
      equipment: 'equipment',
      issuance: 'issuance',
      vehicles: 'vehicles',
      documents: 'documents',
      robbery: 'documents',
    }[shared.active];
  }

  const canPage = () => !permissionForPage() || can(permissionForPage());

  const actionPermission = a =>
    a?.startsWith('equipment-')
      ? 'equipment'
      : { 'fine-rules-edit': 'documents', import: 'import', reset: 'reset', export: 'export' }[a];

  function permissionGuard(k) {
    if (!can(k)) throw Error('無法執行此操作，請確認登入狀態。');
    if (
      !shared.authToken ||
      shared.offlineMode ||
      !shared.cloudReady ||
      shared.cloudWriting ||
      shared.cloudPending ||
      shared.cloudError
    )
      throw Error('請先完成雲端同步。');
  }

  const restrictedArchiveActions = new Set(['import', 'reset']);

  const labelField = `<label class="field">辨識名稱（選填）<input type="text" name="credentialLabel" maxlength="24"
    placeholder="例如：夜班小組，請勿輸入密碼" autocomplete="off"></label>`;
  const passwordAccess = () => fullAdmin() && !!shared.authToken && !shared.offlineMode && !shared.localPreview;

  function openPasswordForm(parent) {
    if (!parent.open || !passwordAccess() || $('addPasswordDialog')) return;
    const epoch = shared.accessEpoch;
    const dlg = document.createElement('dialog');
    dlg.id = 'addPasswordDialog';
    dlg.setAttribute('aria-labelledby', 'addPasswordTitle');
    dlg.innerHTML = `<form autocomplete="off">
      <header class="dialog-head"><h2 id="addPasswordTitle">新增${esc(roleNames.standard)}密碼</h2></header>
      <div class="dialog-body">
        <p>新增一組「${esc(roleNames.standard)}」登入密碼，原有密碼會保留。</p>
        ${labelField}
        <label class="field">新密碼<input type="password" name="password" required autocomplete="new-password" autocapitalize="none" spellcheck="false" aria-describedby="passwordGuide"></label>
        <p class="sub" id="passwordGuide">12 至 72 個半形字元，須包含英文字母與數字，不含空白。英文字母不分大小寫。</p>
        <label class="field">確認新密碼<input type="password" name="repeat" required autocomplete="new-password" autocapitalize="none" spellcheck="false"></label>
        <p class="error" id="addPasswordError" role="alert" hidden></p>
      </div>
      <footer class="dialog-foot"><button type="button">取消</button><button type="submit" class="primary">確認新增</button></footer>
    </form>`;
    document.body.append(dlg);
    const form = dlg.querySelector('form'), first = form.elements.password, repeat = form.elements.repeat;
    const submit = form.querySelector('[type="submit"]'), cancel = form.querySelector('[type="button"]');
    const error = $('addPasswordError');
    const current = () => parent.open && dlg.open && epoch === shared.accessEpoch && passwordAccess();
    const fail = message => {
      error.textContent = message;
      error.hidden = false;
    };
    cancel.onclick = () => dlg.close();
    dlg.oncancel = e => { if (submit.disabled) e.preventDefault(); };
    dlg.onclose = () => {
      form.reset();
      dlg.remove();
    };
    form.oninput = () => { error.hidden = true; };
    form.onsubmit = async e => {
      e.preventDefault();
      if (!current() || submit.disabled) return;
      const label = form.elements.credentialLabel.value.trim();
      const password = first.value.toLowerCase();
      if (!app.supabase.validNewPassword(password)) {
        first.focus();
        return fail('請輸入 12 至 72 個英數字或符號，須包含英文字母及數字。');
      }
      if (first.value !== repeat.value) {
        repeat.select();
        return fail('兩次輸入的密碼不一致。');
      }
      if (label.toLowerCase() === password) return fail('請勿用密碼作為辨識名稱。');
      error.hidden = true;
      submit.disabled = cancel.disabled = first.disabled = repeat.disabled = form.elements.credentialLabel.disabled = true;
      submit.textContent = '新增中…';
      form.reset();
      try {
        await app.supabase.addStandardPassword(password, label);
        if (!current()) return;
        dlg.close();
        $('permissionResult').textContent = '已新增登入密碼，原有密碼仍可使用。';
      } catch (err) {
        if (current()) fail(err.name === 'Error' ? err.message : '無法確認新增結果，請檢查連線後再試。');
      } finally {
        submit.disabled = cancel.disabled = first.disabled = repeat.disabled = form.elements.credentialLabel.disabled = false;
        submit.textContent = '確認新增';
        if (dlg.open) first.focus();
      }
    };
    dlg.showModal();
    first.focus();
  }

  function openPasswordManager(parent) {
    if (!parent.open || !passwordAccess() || $('passwordManager')) return;
    const epoch = shared.accessEpoch;
    const dlg = document.createElement('dialog');
    dlg.id = 'passwordManager';
    dlg.setAttribute('aria-labelledby', 'passwordManagerTitle');
    dlg.innerHTML = `<header class="dialog-head"><h2 id="passwordManagerTitle">${esc(roleNames.standard)}登入密碼</h2>
      <button type="button" data-close>關閉</button></header>
      <div class="dialog-body"><div class="password-summary">
        <strong id="passwordCount">登入密碼</strong><button type="button" class="small" data-reload>重新整理</button>
      </div><p id="passwordStatus" role="status"></p><div id="passwordList"></div></div>`;
    document.body.append(dlg);
    const list = $('passwordList'), status = $('passwordStatus'), count = $('passwordCount');
    const close = dlg.querySelector('[data-close]');
    const current = () => parent.open && dlg.open && epoch === shared.accessEpoch && passwordAccess();
    const displayDate = new Intl.DateTimeFormat('sv-SE', {
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    });
    const date = value => value ? displayDate.format(new Date(value)).replaceAll('-', '/') : '尚未登入';
    let busy = false, entries = [];
    function message(text, error = false) {
      status.classList.toggle('error', error);
      status.textContent = text;
    }
    function draw() {
      count.textContent = `共 ${entries.length} 組`;
      list.innerHTML = '';
      if (!entries.length) list.innerHTML = '<p class="record-empty">目前沒有登入密碼。</p>';
      for (const entry of entries) {
        const row = document.createElement('article');
        row.className = 'password-entry';
        const title = entry.label || (entry.original ? '原始密碼' : '未命名密碼');
        const code = '#' + entry.id.slice(-8).toUpperCase();
        row.innerHTML = `<div class="password-info">
          <div class="password-name"><strong>${esc(title)}</strong><span>${esc(code)}</span></div>
          <div>建立時間　${esc(date(entry.createdAt))}</div>
          <div>最後登入　${esc(date(entry.lastLogin))}</div></div>
          <div class="password-actions"><button type="button" data-rename>修改名稱</button>
          <button type="button" class="danger" data-delete>刪除</button></div>`;
        list.append(row);
        const edit = deleting => {
          if (busy || !current()) return;
          message('');
          list.querySelector('form')?.remove();
          const form = document.createElement('form');
          form.innerHTML = deleting
            ? `<p>確定刪除「${esc(title)}」${esc(code)}？這組密碼將無法再登入，已登入的裝置也會失去管理權限。刪除後無法復原。</p>`
            : labelField;
          if (!deleting) form.elements.credentialLabel.value = entry.label;
          const actions = document.createElement('div');
          actions.className = 'password-actions';
          actions.innerHTML = `<button type="button">取消</button><button type="submit" class="${deleting ? 'danger' : 'primary'}">${deleting ? '確認刪除' : '儲存名稱'}</button>`;
          actions.firstElementChild.onclick = () => form.remove();
          form.append(actions);
          form.onsubmit = e => {
            e.preventDefault();
            if (!row.contains(form) || busy || !current()) return;
            if (deleting) {
              void run(async () => {
                await app.supabase.deletePassword(entry);
                entries = entries.filter(x => x !== entry);
              }, '已刪除這組密碼。');
            } else {
              const label = form.elements.credentialLabel.value.trim();
              void run(async () => {
                await app.supabase.renamePassword(entry, label);
                entry.label = label;
              }, '已更新辨識名稱。');
            }
          };
          row.append(form);
          (deleting ? actions.firstElementChild : form.elements.credentialLabel).focus();
          form.scrollIntoView({ block: 'nearest' });
        };
        row.querySelector('[data-rename]').onclick = () => edit(false);
        row.querySelector('[data-delete]').onclick = () => edit(true);
      }
    }
    async function run(operation, success) {
      if (!current() || busy) return;
      busy = true;
      close.disabled = !!success;
      message(success ? '處理中…' : '讀取中…');
      dlg.querySelectorAll('button:not([data-close]),input').forEach(el => el.disabled = true);
      try {
        await operation();
        if (!current()) return;
        draw();
        message(success);
      } catch (err) {
        if (current()) {
          list.querySelector('form')?.remove();
          message(err.name === 'Error' ? err.message : '無法確認操作結果，請重新整理。', true);
        }
      } finally {
        busy = false;
        dlg.querySelectorAll('button,input').forEach(el => el.disabled = false);
      }
    }
    const reload = () => run(async () => { entries = await app.supabase.listPasswords(); }, '');
    dlg.querySelector('[data-reload]').onclick = reload;
    close.onclick = () => dlg.close();
    dlg.oncancel = e => { if (close.disabled) e.preventDefault(); };
    dlg.onclose = () => dlg.remove();
    dlg.showModal();
    void reload();
  }

  // V7.1 permissions console. Full admin is immutable; viewers remain read-only.
  function openPermissionAdmin() {
    if (!fullAdmin() || shared.offlineMode) return;
    const existing = $('permissionDialog');
    if (existing) existing.remove();
    const dialog = document.createElement('dialog');
    dialog.id = 'permissionDialog';
    dialog.className = 'modal';
    dialog.style.maxWidth = '850px';
    dialog.style.width = 'min(850px,94vw)';
    dialog.innerHTML = `<div class="panel" style="padding:20px"><div class="panel-head"><div><div class="eyebrow">${esc(app.station.identity().code)} / ROLE PERMISSIONS</div><h2>後台 · 權限管理</h2></div><button type="button" id="closePermission">關閉</button></div><form id="permissionForm"><div class="table-wrap"><table><thead><tr><th>功能</th><th>${esc(roleNames.viewer)}</th><th>${esc(roleNames.standard)}</th><th>${esc(roleNames.full)}</th></tr></thead><tbody>${Object.entries(
      PERMISSION_LABELS
    )
      .map(
        ([k, v]) =>
          `<tr><td>${esc(v)}</td><td>—</td><td>${k in standardBackupRules ? (standardBackupRules[k] ? '✓' : '—') : `<label><input type="checkbox" name="${k}" ${shared.roleRules[k] === true ? 'checked' : ''}> 開放</label>`}</td><td>✓</td></tr>`
      )
      .join(
        ''
      )}</tbody></table></div><p class="sub">「歷史紀錄查看」也會同步切換版本比對和人事歷程。儲存後立即生效，並通知其他裝置。</p><button class="primary" type="submit">儲存權限設定</button><p id="permissionResult" role="status"></p></form></div>`;
    document.body.append(dialog);
    dialog.showModal();
    $('closePermission').onclick = () => dialog.close();
    dialog.addEventListener('close', () => dialog.remove());
    $('permissionForm').onsubmit = async e => {
      e.preventDefault();
      if (!fullAdmin() || !shared.authToken || shared.offlineMode || !dialog.open) return;
      const form = e.target,
        rules = {
          ...standardBackupRules,
          ...Object.fromEntries(
            Object.keys(PERMISSION_LABELS)
              .filter(k => !(k in standardBackupRules))
              .map(k => [k, form.elements[k].checked])
          ),
        };
      if (!confirm(`確定儲存 ${roleNames.standard} 的權限設定？`)) return;
      const b = form.querySelector('button[type="submit"]');
      b.disabled = true;
      try {
        const epoch = shared.accessEpoch,
          saved = await app.supabase.cloudRPC('tcpd_permissions', { new_rules: rules }, shared.authToken);
        if (epoch !== shared.accessEpoch || !fullAdmin()) return;
        shared.roleRules = saved;
        dialog.close();
        shared.cloudReady = false;
        await app.supabase.pullCloud(true);
        app.navigation.notify('已儲存雲端權限設定');
      } catch (err) {
        if (dialog.open) $('permissionResult').textContent = '儲存失敗：' + err.message;
      } finally {
        b.disabled = false;
      }
    };
  }

  // Reuse the original read-only renderers for disabled modules. Keep actual login state intact.
  function readonlyRender(fn, key) {
    return function (...args) {
      if (!shared.isAdmin || can(typeof key === 'function' ? key() : key)) return fn.apply(this, args);
      const saved = shared.isAdmin;
      shared.isAdmin = false;
      try {
        return fn.apply(this, args);
      } finally {
        shared.isAdmin = saved;
      }
    };
  }

  const readActions = new Set([
    'view-dept',
    'view-dept-uniform',
    'back-dept-uniform',
    'clear-filter',
    'view-officer',
    'open-profile',
    'back-roster',
    'document-download',
  ]);

  const permissionOpenV78 = openPermissionAdmin;

  openPermissionAdmin = function () {
    permissionOpenV78();
    const dlg = $('permissionDialog');
    if (!dlg) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = '系統參數設定（高亮／公告／備份）';
    b.onclick = () => {
      dlg.close();
      void app.settings.openSystemSettings();
    };
    const tools = document.createElement('div');
    tools.className = 'permission-tools';
    const add = document.createElement('button');
    add.type = 'button';
    add.id = 'addAdminPassword';
    add.textContent = '新增' + roleNames.standard + '密碼';
    add.onclick = () => {
      $('permissionResult').textContent = '';
      openPasswordForm(dlg);
    };
    const manage = document.createElement('button');
    manage.type = 'button';
    manage.id = 'managePasswords';
    manage.textContent = '管理密碼';
    manage.onclick = () => openPasswordManager(dlg);
    tools.append(b, add, manage);
    dlg.querySelector('form').prepend(tools, $('permissionResult'));
  };

  function bindEvents() {
    document.querySelectorAll('[data-role-name]').forEach(el => {
      el.textContent = roleNames[el.dataset.roleName];
    });
    for (const ev of ['click', 'change', 'submit'])
      document.addEventListener(
        ev,
        e => {
          if (!shared.isAdmin || fullAdmin()) return;
          const t = e.target,
            a = t.closest('[data-action]')?.dataset.action;
          if (a && actionPermission(a) && !can(actionPermission(a))) {
            e.preventDefault();
            e.stopImmediatePropagation();
            return;
          }
          if (a && readActions.has(a)) return;
          if (
            t.closest('#view,#mainAction,#modal') &&
            !canPage() &&
            t.closest(
              '#mainAction,#modal form,.quick-edit,[data-action],[data-inline-rank],[data-asd-qualification]'
            )
          ) {
            e.preventDefault();
            e.stopImmediatePropagation();
            app.navigation.notify('無法執行此操作，請確認登入狀態。');
          }
        },
        true
      );
    $('permissionAdmin').onclick = openPermissionAdmin;
    $('highlightSettings').onclick = () => void app.settings.openSystemSettings({ highlightsOnly: true });
  }

  return Object.freeze({
    fullAdmin,
    roleNames,
    currentRoleName,
    can,
    canPage,
    actionPermission,
    permissionGuard,
    restrictedArchiveActions,
    readonlyRender,
    bindEvents,
  });
};
