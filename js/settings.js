/* TCPD-V7.57 */
'use strict';

// 系統參數與更新週期
const createSettings = app => {
  const { shared } = app;
  const { $, esc } = app.core;
  const { fullAdmin } = app.permissions;

  // V7.8 Dashboard / system settings / career timeline
  const V78_DEFAULTS = {
    promotion_hours: 48,
    demotion_hours: 48,
    former_hours: 48,
    hire_hours: 48,
    mature_days: 7,
    promotion_color: '#55472e',
    demotion_color: '#532f34',
    former_color: '#532f34',
    hire_color: '#29445d',
    mature_color: '#29483b',
    announcement_undo_hours: 4,
    announcement_display_hours: 48,
    incremental_minutes: 30,
    full_hours: 12,
    backup_days: 30,
    history_days: 90,
  };

  const V78_PRIVATE = ['incremental_minutes', 'full_hours', 'backup_days', 'history_days'];

  shared.systemConfig = { ...V78_DEFAULTS };
  let systemRevision = 0;
  let configBusy = false;
  let configRefreshPending = false;

  function v78Valid(k, v) {
    if (k.endsWith('_color')) return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
    if (!Number.isInteger(v) || v < 1) return false;
    if (k === 'incremental_minutes') return [5, 10, 15, 20, 30, 60].includes(v);
    if (k === 'full_hours') return [1, 2, 3, 4, 6, 8, 12, 24].includes(v);
    return (
      v <=
      (k.startsWith('announcement_') ? 365 : k === 'mature_days' ? 90 : k.endsWith('_hours') ? 168 : 365)
    );
  }

  function applyV78Config(payload, privateRead = false) {
    if (!payload || !Number.isSafeInteger(payload.revision) || payload.revision < 1 || !payload.config)
      return false;
    const old = JSON.stringify(shared.systemConfig),
      next = { ...shared.systemConfig };
    for (const k of Object.keys(V78_DEFAULTS)) {
      if (V78_PRIVATE.includes(k) && !privateRead) continue;
      if (!v78Valid(k, payload.config[k])) throw Error('系統參數格式錯誤：' + k);
      next[k] = payload.config[k];
    }
    shared.systemConfig = next;
    systemRevision = payload.revision;
    app.ticker.sync(payload);
    for (const k of Object.keys(next).filter(k => k.endsWith('_color')))
      document.documentElement.style.setProperty('--v78-' + k.replaceAll('_', '-'), next[k]);
    return old !== JSON.stringify(next);
  }

  async function refreshV78Config() {
    if (configBusy || shared.offlineMode || document.hidden) return;
    configBusy = true;
    const token = shared.isAdmin ? shared.authToken : null,
      priv = fullAdmin(),
      epoch = shared.accessEpoch;
    try {
      const r = await app.supabase.cloudRPC('tcpd_system_settings', {}, token);
      if (epoch !== shared.accessEpoch || token !== (shared.isAdmin ? shared.authToken : null)) return;
      if (applyV78Config(r, priv)) configRefreshPending = true;
      if (configRefreshPending && !app.supabase.editingNow() && !document.querySelector('dialog[open]')) {
        configRefreshPending = false;
        if (shared.active === 'dashboard') app.dashboard.renderDashboard();
        else if (['officers', 'former'].includes(shared.active) && !shared.profileId) {
          app.roster.updateV78Legend();
          const filters = $('view').querySelector('.personnel-filters');
          if (filters && app.roster.canFilterPersonnel()) {
            filters.outerHTML = app.roster.personnelFilterBar();
            if (shared.personnelFilter) app.roster.renderOfficerRows();
          }
          app.personnel.refreshRankHighlights();
        } else if (shared.active === 'archives') app.archives.renderArchives();
      }
    } catch (e) {
      /* retain last valid config; retry */
    } finally {
      configBusy = false;
    }
  }

  function makeV78Dialog(id, title) {
    const old = $(id);
    if (old) {
      old.close();
      old.remove();
    }
    const dialog = document.createElement('dialog');
    dialog.id = id;
    dialog.className = 'modal v78-dialog';
    dialog.innerHTML = `<div class="v78-dialog-inner"><div class="panel-head"><div><div class="eyebrow">${esc(app.station.identity().code)} / SYSTEM</div><h2>${esc(title)}</h2></div><button type="button" data-v78-close>關閉</button></div><div class="settings" data-v78-body></div></div>`;
    document.body.append(dialog);
    dialog.querySelector('[data-v78-close]').onclick = () => dialog.close();
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    dialog.showModal();
    return dialog;
  }

  async function openSystemSettings({ highlightsOnly = false } = {}) {
    if (!shared.isAdmin || shared.offlineMode || !shared.authToken) return;
    const priv = fullAdmin(),
      showBackup = priv && !highlightsOnly,
      keys = Object.keys(V78_DEFAULTS).filter(k => showBackup || !V78_PRIVATE.includes(k)),
      epoch = shared.accessEpoch,
      token = shared.authToken,
      dlg = makeV78Dialog('systemSettingsDialog', showBackup ? '系統參數設定' : '高亮／公告設定'),
      body = dlg.querySelector('[data-v78-body]');
    body.textContent = '讀取雲端設定中…';
    try {
      const r = await app.supabase.cloudRPC('tcpd_system_settings', {}, token);
      if (!dlg.open || epoch !== shared.accessEpoch || !shared.isAdmin || fullAdmin() !== priv) return;
      applyV78Config(r, priv);
      const revision = r.revision,
        initial = { ...shared.systemConfig };
      const labels = {
        promotion: '升職',
        demotion: '降職',
        former: '離職／革職',
        hire: '新入職',
        mature: '升職滿指定天數',
      };
      const select = (k, values) =>
        `<select name="${k}">${values.map(v => `<option value="${v}">${v}</option>`).join('')}</select>`;
      body.innerHTML = `<form id="v78SettingsForm"><h3>高亮顏色及持續時間</h3><p class="sub">成熟高亮持續到下一次升職、降職或離職。日期起算與原本 48 小時誤調回復規則不變。</p><div class="v78-config-grid">${Object.entries(
        labels
      )
        .map(
          ([k, label]) =>
            `<label>${label}<input type="color" name="${k}_color"></label><label>${k === 'mature' ? '等待天數' : '持續小時'}<input type="number" name="${k === 'mature' ? 'mature_days' : k + '_hours'}" min="1" max="${k === 'mature' ? 90 : 168}" step="1" required></label>`
        )
        .join(
          ''
        )}</div><h3>人事異動公告設定</h3><div class="v78-config-grid"><label>回復原職位的撤回時限（小時）<input name="announcement_undo_hours" type="number" min="1" max="365" step="1" required></label><label>公告顯示時間（小時）<input name="announcement_display_hours" type="number" min="1" max="365" step="1" required></label></div><p class="sub">從每則公告發布時間起算，時限內調回原職位才撤回；逾時則另發異動公告。公告顯示期限適用所有尚未撤回的公告，延長期限可能讓先前到期公告重新顯示。</p>${showBackup ? `<h3>雲端備份與 LOG</h3><div class="v78-config-grid"><label>增量備份（分鐘）${select('incremental_minutes', [5, 10, 15, 20, 30, 60])}</label><label>完整備份（小時）${select('full_hours', [1, 2, 3, 4, 6, 8, 12, 24])}</label><label>備份保留（天）<input name="backup_days" type="number" min="1" max="365" required></label><label>LOG 保留（天）<input name="history_days" type="number" min="1" max="365" required></label></div><p class="notice">縮短保留期限會在下次排程永久清理到期資料，無法復原。仍然僅有變更才備份，95% 容量保護不變。完整備份依台灣時間 00:00 起每隔指定小時檢查。</p>` : ''}<div class="v7-buttons"><button type="button" id="v78Defaults">填入預設值</button><button type="submit" class="primary">儲存雲端設定</button></div><p role="status" id="v78Result"></p></form>`;
      const f = $('v78SettingsForm'),
        fill = c => keys.forEach(k => (f.elements[k].value = c[k]));
      fill(initial);
      $('v78Defaults').onclick = () => fill(V78_DEFAULTS);
      f.onsubmit = async e => {
        e.preventDefault();
        if (
          !shared.isAdmin ||
          fullAdmin() !== priv ||
          shared.authToken !== token ||
          epoch !== shared.accessEpoch
        )
          return;
        const n = Object.fromEntries(
          keys.map(k => [k, k.endsWith('_color') ? f.elements[k].value : Number(f.elements[k].value)])
        );
        // 完整管理員的設定 API 要求完整參數。快捷視窗只回填同一版次的備份原值。
        if (priv && highlightsOnly) {
          for (const key of V78_PRIVATE) n[key] = initial[key];
        }
        if (!Object.entries(n).every(([k, v]) => v78Valid(k, v))) return;
        $('v78Result').textContent = '';
        const shortened =
          showBackup && (n.backup_days < initial.backup_days || n.history_days < initial.history_days);
        if (
          !confirm(
            shortened ? '確定儲存？縮短保留期限將永久清除超期備份或 LOG。' : '確定儲存並同步系統參數？'
          )
        )
          return;
        const b = f.querySelector('[type=submit]');
        b.disabled = true;
        try {
          const saved = await app.supabase.cloudRPC(
            'tcpd_system_settings',
            { new_config: n, expected_revision: revision },
            token
          );
          if (epoch !== shared.accessEpoch || !shared.isAdmin || fullAdmin() !== priv) return;
          applyV78Config(saved, priv);
          dlg.close();
          configRefreshPending = true;
          app.navigation.render();
          app.navigation.notify('已儲存系統參數');
        } catch (err) {
          if (dlg.open)
            $('v78Result').textContent = '儲存失敗：' + err.message + '。若設定已更新，請關閉後重新開啟。';
        } finally {
          b.disabled = false;
        }
      };
    } catch (e) {
      if (dlg.open) body.textContent = '讀取失敗：' + e.message;
    }
  }

  return Object.freeze({ refreshV78Config, makeV78Dialog, openSystemSettings });
};
