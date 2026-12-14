/* TCPD-V7.56 */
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
    dlg.querySelector('form').prepend(b);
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
