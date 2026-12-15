/* TCPD-V7.58 */
'use strict';

// 名冊資料格式及驗證
const createData = app => {
  const { shared } = app;
  const { uid } = app.core;

  const emptyData = () => ({
    version: 1,
    officers: [],
    departments: [],
    defaultDivisionsAdded: false,
    uniforms: [],
    uniformCategories: [],
    uniformOrder: [],
    equipmentItems: [],
    equipmentCategories: [],
    equipmentRules: [],
    equipmentCatalogAdded: true,
    vehicles: [],
    equipmentIssues: [],
    documents: [],
  });

  function addDefaultDivisions(x) {
    if (x.defaultDivisionsAdded) return false;
    for (const name of app.core.defaultDivisions) {
      const code = name.split(' ')[0].toLowerCase();
      if (!x.departments.some(d => d.name.trim().toLowerCase().split(/\s+/)[0] === code))
        x.departments.push(app.departments.normalizeDivision({ id: uid(), name }));
    }
    x.defaultDivisionsAdded = true;
    return true;
  }

  shared.data = emptyData();
  shared.storageOK = true;
  shared.active = 'dashboard';
  shared.chosen = null;
  shared.query = '';
  shared.rankFilter = '';
  shared.deptFilter = '';
  shared.submitHandler = null;
  shared.toastTimer = undefined;

  // Empty identifiers are not assignments. Check non-empty values on all load/import paths.
  function validateIdentifiers(officers) {
    const numbers = new Set(), lockers = new Set();
    const key = (value, maxLength, pattern, label) => {
      if (value == null) return '';
      if (typeof value !== 'string' || value.length > maxLength)
        throw Error(label + '格式無效。');
      const raw = value.trim();
      if (!raw) return '';
      if (!/^\d+$/.test(raw) || !pattern.test(BigInt(raw).toString()))
        throw Error(label + '超出範圍或格式無效。');
      return BigInt(raw).toString();
    };
    for (const o of officers) {
      if (!o || typeof o !== 'object') throw Error('警員資料無效。');
      const n = key(o.number, 20, /^[1-9][0-9]{2}$/, '警員編號');
      const l = key(o.locker, 80, /^([1-9][0-9]?|100)$/, '私人櫃號碼');
      if (!app.personnel.isFormer(o)) {
        if (n && numbers.has(n)) throw Error('在職警員編號重複：' + n);
        if (n) numbers.add(n);
        if (l && lockers.has(l)) throw Error('在職私人櫃號碼重複：' + l);
        if (l) lockers.add(l);
      }
    }
  }

  function validate(x) {
    if (!x || x.version !== 1 || !Array.isArray(x.officers) || !Array.isArray(x.departments))
      throw Error('不是相容的 TCPD 備份格式。');
    validateIdentifiers(x.officers);
    const { ranks, roles } = app.station.validate(x.station);
    const ds = new Set(),
      dn = new Set(),
      os = new Set();
    const validText = (s, max) => typeof s === 'string' && s.trim() && s.length <= max;
    for (const d of x.departments) {
      if (
        !d ||
        !validText(d.id, 100) ||
        ds.has(d.id) ||
        !validText(d.name, 80) ||
        dn.has(d.name.trim().toLowerCase())
      )
        throw Error('部門資料無效或重複。');
      ds.add(d.id);
      dn.add(d.name.trim().toLowerCase());
    }
    for (const o of x.officers) {
      if (
        !o ||
        !validText(o.id, 100) ||
        os.has(o.id) ||
        !validText(o.name, 80) ||
        !Number.isInteger(o.rank) ||
        o.rank < 0 ||
        o.rank >= ranks.length ||
        !Array.isArray(o.memberships)
      )
        throw Error('警員資料無效或警編重複。');
      os.add(o.id);
      const ms = new Set();
      for (const m of o.memberships) {
        if (
          !m ||
          !ds.has(m.deptId) ||
          ms.has(m.deptId) ||
          !Number.isInteger(m.role) ||
          m.role < 0 ||
          m.role >= roles.length ||
          (m.note !== undefined && (typeof m.note !== 'string' || m.note.length > 1000))
        )
          throw Error('部門成員資料無效。');
        ms.add(m.deptId);
      }
    }
    const uniformCategories = app.uniforms.normalizeUniformCategories(x.uniformCategories),
      count = app.uniforms.baseUniformRanks.length + uniformCategories.length;
    return {
      version: 1,
      ...(x.station ? { station: x.station } : {}),
      documents: app.documents.validateDocuments(x.documents),
      equipmentIssues: app.issuance.validateIssues(x.equipmentIssues, os),
      vehicles: app.vehicles.validateVehicles(x.vehicles),
      equipmentCatalogAdded: x.equipmentCatalogAdded === true,
      ...app.equipment.validateEquipment(x.equipmentItems, x.equipmentRules, x.equipmentCategories),
      uniformCategories,
      uniformOrder: app.uniforms.normalizeUniformOrder(x.uniformOrder, count),
      uniforms: app.uniforms.validateUniforms(x.uniforms, count),
      defaultDivisionsAdded: x.defaultDivisionsAdded === true,
      departments: x.departments.map(app.departments.normalizeDivision),
      officers: x.officers.map(o => ({
        id: o.id,
        ...app.personnel.nameFields(o),
        number: (o.number ?? '').trim(),
        rank: o.rank,
        ...app.personnel.extras(app.personnel.fixOriginalDateTypes(o)),
        locker: (o.locker ?? '').trim(),
        rankHighlight: app.personnel.normalizeRankHighlight(o, ranks.length),
        addedAt: app.personnel.normalizeAddedAt(o),
        formerAt: app.personnel.normalizeFormerAt(o),
        memberships: o.memberships.map(m => ({
          deptId: m.deptId,
          role: m.role,
          note: m.note ?? '',
          ...(m.asdQualifications !== undefined
            ? { asdQualifications: app.departments.normalizeAsdQualifications(m) }
            : {}),
        })),
      })),
    };
  }

  return Object.freeze({ emptyData, addDefaultDivisions, validate, validateIdentifiers });
};
