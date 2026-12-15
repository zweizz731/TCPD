/* TCPD-V7.58 */
'use strict';

// 跨頁面操作及表單事件
const createActions = app => {
  const { shared } = app;
  const { ranks } = app.station;
  const { $, esc, getDept } = app.core;
  const { fullAdmin, can } = app.permissions;
  const { notify, openModal, commit, confirmModal } = app.navigation;

  function bindEvents() {
    $('modalForm').addEventListener('submit', e => {
      e.preventDefault();
      if (shared.isAdmin || shared.modalReadOnly) shared.submitHandler?.();
    });
    $('closeModal').onclick = $('cancelModal').onclick = () => $('modal').close();
    $('mainAction').onclick = () => {
      if (!shared.isAdmin) return;
      if (shared.active === 'robbery') return app.robbery.addCase();
      if (shared.active === 'signups') return app.signups.add();
      shared.active === 'officers'
        ? app.roster.officerModal()
        : shared.active === 'uniform' || app.uniforms.inDepartmentUniform()
          ? app.uniforms.newUniform()
          : shared.active === 'equipment'
            ? app.equipment.equipmentRuleModal()
            : shared.active === 'issuance'
              ? app.issuance.issueModal()
              : shared.active === 'vehicles'
                ? app.vehicles.vehicleModal()
                : shared.active === 'documents'
                  ? app.documents.documentModal()
                  : app.departments.departmentModal();
    };
    $('view').addEventListener('change', e => {
      const box = e.target.closest('input[data-asd-qualification]');
      if (box) {
        if (
          !shared.isAdmin ||
          shared.active !== 'departments' ||
          shared.profileId ||
          shared.departmentUniformOpen ||
          box.dataset.department !== shared.chosen ||
          !app.departments.isASD(getDept(shared.chosen))
        )
          return;
        const o = shared.data.officers.find(
            x => x.id === box.dataset.officer && !app.personnel.isFormer(x)
          ),
          m = o?.memberships.find(x => x.deptId === shared.chosen),
          q = app.departments.asdQualifications[Number(box.dataset.asdQualification)];
        if (!m || !q) return;
        const qs = new Set(app.departments.normalizeAsdQualifications(m));
        if (box.checked) qs.add(q);
        else qs.delete(q);
        m.asdQualifications = app.departments.asdQualifications.filter(x => qs.has(x));
        app.navigation.save();
        notify('已更新 ' + o.name + ' 的 ASD 部門資格');
        return;
      }
      const select = e.target.closest('select[data-inline-rank]');
      if (!select || !shared.isAdmin || shared.active !== 'officers' || shared.profileId) return;
      const o = shared.data.officers.find(x => x.id === select.dataset.inlineRank),
        rank = Number(select.value);
      if (
        !o ||
        app.personnel.isFormer(o) ||
        select.value === '' ||
        !Number.isInteger(rank) ||
        rank < 0 ||
        rank >= ranks.length ||
        !app.station.assignable('ranks', rank) ||
        rank === o.rank
      )
        return;
      const current = app.personnel.currentRankHighlight(o),
        restoring = current && rank === current.originalRank;
      const next = app.personnel.applyRankChange(o, { ...o, rank });
      if (next.hireDate && [next.promotionDate, next.demotionDate].some(d => d && d < next.hireDate)) {
        select.value = '';
        notify('升降職日期不可早於入職日期，請先確認人事日期。');
        return;
      }
      Object.assign(o, next);
      app.navigation.save();
      app.roster.renderOfficerRows();
      notify(restoring ? '已恢復原職位及升降職日期' : `已調整 ${o.name} 的職位並更新日期`);
    });
    $('view').addEventListener('click', e => {
      const b = e.target.closest('[data-action]');
      if (!b) return;
      const a = b.dataset.action;
      if (app.permissions.actionPermission(a) && !can(app.permissions.actionPermission(a))) return;
      if (
        app.permissions.restrictedArchiveActions.has(a) &&
        (!fullAdmin() || !shared.authToken || shared.offlineMode)
      )
        return;
      if (
        !shared.isAdmin &&
        ![
          'view-dept',
          'view-dept-uniform',
          'back-dept-uniform',
          'clear-filter',
          'view-officer',
          'open-profile',
          'back-roster',
          'document-download',
        ].includes(a)
      )
        return;
      const id = b.dataset.id,
        o = shared.data.officers.find(x => x.id === id),
        d = getDept(id);
      switch (a) {
        case 'issue-add':
          app.issuance.issueModal();
          break;
        case 'issue-edit':
          app.issuance.issueModal(id);
          break;
        case 'issue-delete':
          app.issuance.removeIssue(id);
          break;
        case 'open-profile':
          if (o) {
            shared.profileId = o.id;
            app.navigation.render();
            $('profileName')?.focus();
            window.scrollTo(0, 0);
          }
          break;
        case 'back-roster': {
          const previous = shared.profileId;
          shared.profileId = null;
          app.navigation.render();
          [...document.querySelectorAll('[data-action="open-profile"]')]
            .find(x => x.dataset.id === previous)
            ?.focus();
          break;
        }
        case 'view-officer':
          if (o)
            openModal(
              'PERSONNEL / RECORD',
              '警員檔案',
              `<p><strong>${esc(o.name)} · ${esc(o.number)}</strong></p><p>${esc(ranks[o.rank][0])} · ${esc(ranks[o.rank][1])}</p><div class="rank-preview">${app.core.rankInsignia(o.rank)}</div><div>${app.core.vehicleQualification(o.rank)}</div>`,
              () => $('modal').close(),
              '關閉',
              true
            );
          break;
        case 'vehicle-add':
          app.vehicles.vehicleModal();
          break;
        case 'vehicle-edit':
          app.vehicles.vehicleModal(id);
          break;
        case 'vehicle-delete': {
          const v = shared.data.vehicles.find(v => v.id === id);
          if (v)
            confirmModal('移除車輛', `確定移除「${v.name}」？`, () => {
              shared.data.vehicles = shared.data.vehicles.filter(x => x.id !== id);
              commit('已移除車輛');
            });
          break;
        }
        case 'equipment-add-category':
          app.equipment.equipmentCategoryModal();
          break;
        case 'equipment-rename-category':
          if (id) app.equipment.equipmentCategoryModal(id);
          break;
        case 'equipment-add-item':
          app.equipment.equipmentItemModal();
          break;
        case 'equipment-edit-item':
          app.equipment.equipmentItemModal(id);
          break;
        case 'equipment-delete-item': {
          const item = shared.data.equipmentItems.find(x => x.id === id);
          if (item)
            confirmModal('移除物品', `確定移除「${item.name}」？所有資格表中的此物品也將一併移除。`, () => {
              shared.data.equipmentIssues
                .filter(r => r.itemId === id)
                .forEach(r => {
                  r.itemName = item.name;
                  r.category = app.equipment.equipmentCategory(item);
                });
              shared.data.equipmentItems = shared.data.equipmentItems.filter(x => x.id !== id);
              shared.data.equipmentRules.forEach(r => {
                r.itemIds = r.itemIds.filter(x => x !== id);
                if (r.quantities) delete r.quantities[id];
              });
              commit('已移除物品');
            });
          break;
        }
        case 'equipment-add-rule':
          app.equipment.equipmentRuleModal();
          break;
        case 'equipment-edit-rule':
          app.equipment.equipmentRuleModal(id);
          break;
        case 'equipment-delete-rule':
          confirmModal('刪除資格表', '確定刪除此資格表？不會刪除物品檔案。', () => {
            shared.data.equipmentRules = shared.data.equipmentRules.filter(r => r.id !== id);
            commit('已刪除資格表');
          });
          break;
        case 'fine-rules-edit':
          app.documents.fineRulesModal(id);
          break;
        case 'document-download':
          app.documents.openFineCalculator();
          break;
        case 'document-add':
          app.documents.documentModal();
          break;
        case 'document-edit':
          app.documents.documentModal(id);
          break;
        case 'document-delete': {
          const doc = shared.data.documents.find(x => x.id === id);
          if (doc && !app.robbery.isRulebook(doc))
            confirmModal('刪除文件', `確定移除「${doc.title}」？`, () => {
              shared.data.documents = shared.data.documents.filter(x => x.id !== id);
              commit('已移除文件');
            });
          break;
        }
        case 'restore-officer':
          if (o && app.personnel.isFormer(o)) {
            if (app.roster.numberConflict(o.number, o.id) || app.roster.lockerConflict(o.locker, o.id)) {
              app.roster.officerModal(o.id);
              notify('原警編或私人櫃號碼已由在職警員使用；恢復在職前請更換衝突號碼或留空。');
              return;
            }
            confirmModal(
              '回復職位',
              `確定將 ${o.number} · ${o.name} 恢復在職？原職位及部門任職紀錄將保留，離職日期與標記將清除。`,
              () => {
                if (app.roster.numberConflict(o.number, o.id) || app.roster.lockerConflict(o.locker, o.id))
                  return app.navigation.fieldError('原警編或私人櫃號碼已被使用，請取消後編輯警員，改用其他號碼或留空再恢復在職。');
                o.former = false;
                o.resignationDate = '';
                o.formerAt = null;
                o.rankHighlight = null;
                shared.active = 'officers';
                shared.profileId = null;
                shared.query = shared.rankFilter = shared.deptFilter = shared.personnelFilter = '';
                commit('已回復職位，並加回警員名冊');
              }
            );
          }
          break;
        case 'add-officer':
          app.roster.officerModal();
          break;
        case 'edit-officer':
          app.roster.officerModal(id);
          break;
        case 'delete-officer':
          if (o) {
            if (app.personnel.isFormer(o)) {
              if (!can('permanent_delete')) return;
              confirmModal(
                '永久刪除歷史人事檔案',
                `確定永久刪除 ${o.number} · ${o.name}？此操作會刪除完整資料及部門任職紀錄，無法復原。若要恢復在職，請取消並選擇「回復職位」。`,
                () => {
                  if (!can('permanent_delete')) return;
                  shared.data.officers = shared.data.officers.filter(x => x.id !== id);
                  shared.data.equipmentIssues.forEach(r => {
                    r.officerIds = r.officerIds.filter(x => x !== id);
                    if (r.quantities) delete r.quantities[id];
                  });
                  commit('已永久刪除歷史檔案');
                }
              );
            } else {
              const departure = app.personnel.todayDate();
              const validDeparture = [o.hireDate, o.promotionDate, o.demotionDate]
                .filter(app.personnel.validDate)
                .every(d => d <= departure);
              confirmModal(
                '轉入離職／革職名冊',
                `確定將 ${o.number} · ${o.name} 移至離職／革職名冊？${validDeparture ? '離職日期將登記為 ' + departure + '。' : '現有人事日期晚於今天，離職日期將留空，請之後確認。'}完整人事與部門任職紀錄均保留，可在離職名冊編輯並恢復在職。`,
                () => {
                  o.former = true;
                  o.formerAt = Date.now();
                  o.rankHighlight = null;
                  o.resignationDate = validDeparture ? departure : '';
                  commit('已轉入離職／革職名冊，原有資料保留');
                }
              );
            }
          }
          break;
        case 'clear-filter':
          shared.query = shared.rankFilter = shared.deptFilter = shared.personnelFilter = '';
          app.roster.renderOfficers();
          break;
        case 'add-dept':
          app.departments.departmentModal();
          break;
        case 'view-dept':
          shared.chosen = id;
          shared.departmentUniformOpen = false;
          app.navigation.render();
          break;
        case 'view-dept-uniform':
          if (d) {
            shared.chosen = id;
            shared.departmentUniformOpen = true;
            shared.selectedUniformRank = 0;
            shared.selectedUniformGender = '男';
            shared.selectedUniform = null;
            shared.uniformEditing = false;
            app.navigation.render();
            window.scrollTo(0, 0);
          }
          break;
        case 'back-dept-uniform':
          if (app.uniforms.leaveUniformEdit()) {
            shared.departmentUniformOpen = false;
            shared.uniformEditing = false;
            shared.selectedUniformRank = 0;
            shared.selectedUniform = null;
            app.navigation.render();
          }
          break;
        case 'edit-dept':
          app.departments.departmentModal(id);
          break;
        case 'edit-dept-guide':
          app.departments.departmentGuideModal(id, b.dataset.field);
          break;
        case 'delete-dept':
          if (d)
            confirmModal(
              '刪除部門',
              `確定刪除「${d.name}」？該部門所有任職關係會移除，但警員及其他部門資料保留。`,
              () => {
                shared.data.departments = shared.data.departments.filter(x => x.id !== id);
                shared.data.officers.forEach(
                  x => (x.memberships = x.memberships.filter(m => m.deptId !== id))
                );
                commit('已刪除部門');
              }
            );
          break;
        case 'add-member':
          app.departments.memberModal(id);
          break;
        case 'edit-member':
          app.departments.memberModal(shared.chosen, id);
          break;
        case 'remove-member':
          if (o)
            confirmModal(
              '移出部門',
              `確定將 ${o.name} 移出「${getDept(shared.chosen).name}」？不影響其警員身分及其他部門。`,
              () => {
                o.memberships = o.memberships.filter(m => m.deptId !== shared.chosen);
                commit('已移出部門');
              }
            );
          break;
        case 'export': {
          if (!shared.authToken || !shared.cloudReady) return notify('請先載入資料再匯出備份。');
          void app.images.downloadSnapshot(
            app.equipment.withEquipmentCategories(shared.data),
            'TCPD-backup-' + new Date().toLocaleDateString('sv-SE') + '.json'
          );
          break;
        }
        case 'import':
          $('importFile').click();
          break;
        case 'reset': {
          const epoch = shared.accessEpoch;
          confirmModal(
            '清除全部資料',
            '確定清除所有警員、部門、警服、裝備及文件資料？此操作會先建立雲端備份，仍建議另行匯出備份。',
            () => {
              if (!fullAdmin() || !shared.authToken || epoch !== shared.accessEpoch || shared.offlineMode)
                return;
              shared.archivePendingAction = 'reset';
              const station = shared.data.station;
              shared.data = app.data.emptyData();
              if (station) shared.data.station = station;
              shared.data.defaultDivisionsAdded = true;
              shared.chosen = null;
              shared.selectedUniform = null;
              shared.uniformEditing = false;
              shared.storageOK = true;
              $('warning').hidden = true;
              $('status').classList.remove('bad');
              $('statusText').textContent = 'CLOUD / 等待同步';
              commit('已清除全部資料');
            }
          );
          break;
        }
      }
    });
  }

  return Object.freeze({ bindEvents });
};
