const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../assets/selection/domain.js'), 'utf8');
const store = new Map();
const D = Function('localStorage', source + '\nreturn Selection;')({ getItem: (key) => store.get(key) });
const activity = D.activities()[0];
const gift = D.library().find((g) => g.id === 'SP-SF01');
const p = D.plan(activity, '2026-12');
assert.deepEqual(
  p.tiers.map((t) => t.n),
  [3],
);
assert.equal(D.problems(p).length, 1);
// Simulate optional tiers added by the operator after creating a plan.
p.tiers.push({ n: 6, note: '', refs: [] }, { n: 12, note: '', refs: [] });
const [three, six] = p.tiers;
D.selectGifts(p, three, [gift]);
assert.throws(() => D.selectGifts(p, three, [gift]), /重复/);
assert.throws(() => D.selectGifts(p, six, [gift, gift]), /重复/);
D.selectGifts(p, six, [gift]);
const [first, second] = D.lines(p);
assert.notEqual(first.id, second.id);
assert(D.issue(first).includes('预估量'));
assert.deepEqual(D.issueFields(first), { qty: '预估量' });
assert.deepEqual(
  D.issueFields({ ...first, materialOwner: '', cost: '', rsp: '', qty: '0', available: '', po: '' }),
  { materialOwner: '物料号归属', cost: '采购价', rsp: '零售价', qty: '预估量' },
);
assert.deepEqual(
  D.issueFields({ ...first, qty: '10', available: '-1', po: '0.1' }),
  { available: '可用量', po: '剩余 PO' },
);
Object.assign(first, { qty: 100, cost: 20 });
Object.assign(second, { qty: 200, cost: 20 });
assert.deepEqual(D.stats(D.lines(p)), { kinds: 1, qty: 300, amount: 6000, missing: 0 });
assert.deepEqual(D.problems(p), []);
assert.deepEqual(D.issue(first), []);
D.submit(p);
assert.equal(D.tasks(p).length, 2);
D.decide(p, first, true);
D.decide(p, second, false, '调整数量', 150);
D.refreshStatus(p);
assert.equal(p.status, '已退回');
second.qty = 150;
D.submit(p);
assert(first.checks.brand.ok);
assert(!second.checks.brand);
assert(!D.exportable(p));
D.decide(p, second, true);
D.refreshStatus(p);
assert(D.exportable(p));
assert.throws(() => D.selectGifts(p, p.tiers[2], [gift]), /可编辑/);
const changed = structuredClone(p);
changed.tiers[0].n = 2;
D.submit(changed);
assert(!changed.lines[first.id].checks.brand);
assert(changed.lines[second.id].checks.brand.ok);
const next = D.copyMonth(activity, '2027-01', p);
assert.equal(D.lines(next).length, 2);
assert.deepEqual(D.tiers(next).map((t) => t.n), [3, 6, 12]);
assert(D.lines(next).every((l) => l.qty === '' && l.cost === '' && !l.checks.brand));
const legacy = structuredClone(p);
legacy.scenes = [
  {
    tiers: [
      { n: 3, note: '', refs: [first.id] },
      { n: 6, note: '', refs: [first.id] },
    ],
  },
];
delete legacy.tiers;
delete legacy.lines[second.id];
const frozen = JSON.stringify(legacy);
D.prepareTiers(legacy);
assert.equal(JSON.stringify(legacy), frozen);
D.revise(legacy);
assert.equal(legacy.history[0].lines[first.id].qty, 100);
assert.equal(D.lines(legacy).length, 2);
assert(D.lines(legacy).every((l) => l.qty === '' && l.previousRows[0].qty === 100));
assert.equal(D.problems(legacy).length, 2);
store.set(D.key, D.serialize({ seq: 1, plans: [legacy, p] }));
const [restored, approved] = D.load().plans;
assert.deepEqual(restored.tiers, legacy.tiers);
assert(D.exportable(approved));
const example = D.sfExample();
assert.deepEqual(D.tiers(example).map((t) => t.n), [3, 6]);
const roles = D.tasks(example);
assert.equal(roles.length, 4);
assert.equal(roles.filter((t) => t.role === 'sf').length, 1);
console.log(
  'PASS tier selection, duplicate control, quantities, approvals, revision, old drafts and SF roles',
);

// A correction applies only to the current line and never transfers ownership to another brand.
const correction = D.plan(activity, '2026-12');
assert.equal(correction.tiers.length, 1);
correction.tiers.push({ n: 6, note: '', refs: [] });
const product = D.library().find((item) => item.id === 'BG00002');
for (const tier of correction.tiers.slice(0, 2)) D.selectGifts(correction, tier, [product]);
const [own, other] = D.lines(correction);
for (const line of [own, other])
  Object.assign(line, { cost: 22, rsp: 99, qty: 100, available: 200, materialOwner: 'sf' });
D.submit(correction);
D.decide(correction, own, true, '', '', '2026-12-01', 'sf');
const photos = {
  image: 'data:image/jpeg;base64,AA==',
  extraImages: ['data:image/jpeg;base64,AQ==', 'data:image/jpeg;base64,Ag=='],
};
const form = { tier: '12', qty: '88', alias: '不可覆盖', id: 'tamper', supplier: 'Friso', productType: 'tamper', cost: 0 };
const original = structuredClone(correction);
assert.throws(() => D.editConfirmation(correction, own, { ...form, available: '-1' }, photos), /可用量/);
assert.throws(
  () =>
    D.editConfirmation(correction, own, form, {
      ...photos,
      extraImages: [...photos.extraImages, photos.image],
    }),
  /3 张/,
);
assert.deepEqual(correction, original);
D.editConfirmation(correction, own, form, photos);
assert.equal(own.gift.supplier, product.supplier);
assert.equal(own.gift.id, product.id);
assert.equal(own.gift.productType, product.productType);
assert.equal(own.cost, 22);
assert.equal(own.qty, 100);
assert.equal(own.alias, original.lines[own.id].alias);
assert(own.checks.sf.ok);
assert.deepEqual(other, original.lines[other.id]);
assert.equal(D.uses(correction, own.id)[0].t.n, 3);
D.editConfirmation(correction, own, { ...form, material: '000071' }, photos);
assert(!own.checks.sf);
D.editConfirmation(correction, own, { ...form, materialOwner: 'brand' }, photos);
assert(!D.tasks(correction).some((t) => t.l === own && t.role === 'sf'));
D.editConfirmation(correction, own, { ...form, materialOwner: 'sf' }, photos);
assert.equal(D.tasks(correction).filter((t) => t.l === own && t.role === 'sf').length, 1);
D.decide(correction, own, true);
assert.throws(() => D.editConfirmation(correction, own, form, photos), /待确认/);
store.set(D.key, D.serialize({ seq: 2, plans: [correction] }));
assert.deepEqual(D.images(D.load().plans[0].lines[own.id].gift), [photos.image, ...photos.extraImages]);
const oldState = JSON.parse(D.serialize({ seq: 3, plans: [correction, legacy] }));
oldState.schema = 4;
oldState.plans[0].status = '审核中';
oldState.plans[0].log.push({ action: '审核通过 · 3 听礼' });
oldState.plans[1].history[0].status = '审核通过';
store.set(D.key, JSON.stringify(oldState));
const migrated = D.load();
assert.equal(migrated.plans[0].status, '确认中');
assert.equal(migrated.plans[0].log[0].action, '确认通过 · 3 听礼');
assert.equal(migrated.plans[1].history[0].status, '确认通过');
console.log('PASS confirmation edits, scope, photos, tiers, SF re-check and saved status migration');

const another = D.copyMonth(activity, '2027-01', correction);
another.code = 'TEST-B';
const reports = [correction, another];
assert.equal(D.reportRows(reports, { gift: product.id }).length, 4);
assert.equal(D.reportRows(reports, { activity: 'test-b', tier: '6', status: '草稿' }).length, 1);
assert.equal(D.reportRows(reports, { brandStatus: '未提交' }).length, 2);
assert.equal(D.reportRows(reports, { materialStatus: '待确认' }).length, 2);
assert.equal(D.reportRows(reports, { only: '1' }).length, 2);
const filtered = D.reportRows(reports, { brandStatus: '已确认' });
assert.equal(filtered.length, 1);
assert.equal(D.progressSummary(filtered).brandsDone, 0);
assert.equal(D.progressSummary(D.reportRows(reports, {})).brands, 1);
another.status = '确认中';
assert.equal(D.progressSummary(D.reportRows(reports, {})).brands, 2);
console.log('PASS cross-activity search, status filters, tier isolation and per-activity brand totals');

// Brand management saves a complete copy of the library, including unedited demo gifts.
const supplyKeys = ['cost', 'rsp', 'available'];
const supply = (r) => supplyKeys.map((k) => r[k]);
const catalog = D.library();
const active = catalog.filter((r) => r.status === '已上架');
const allGifts = D.plan(activity, '2026-12');
D.selectGifts(allGifts, allGifts.tiers[0], active);
assert.equal(active.length, 61);
for (const [i, line] of D.lines(allGifts).entries()) {
  assert(supplyKeys.every((k) => D.validNumber(k, line[k])), line.gift.id);
  assert.deepEqual(supply(line), supply(active[i]));
  assert.equal(line.qty, '');
  assert.equal(D.amount(line), null);
}
const oldCatalog = catalog.map(({ cost, rsp, available, ...gift }) => gift);
const byCode = (id) => oldCatalog.find((g) => g.id === id);
Object.assign(byCode('BG00006'), { cost: '', rsp: null });
Object.assign(byCode('SP0001'), { cost: 0, available: 0 });
Object.assign(byCode('SP0002'), { updated: '2026-12-16 11:30', cost: '', available: '' });
Object.assign(byCode('BG00008'), { name: '新上传的水杯' });
store.set('brand-gifts-v1', JSON.stringify(oldCatalog));
const live = new Map(D.library().map((g) => [g.id, g]));
assert.deepEqual(supply(live.get('SP0001')), [0, 109, 0]);
assert.deepEqual(supply(D.makeLine(live.get('SP0002'))), ['', '', '']);
assert.deepEqual(supply(D.makeLine(live.get('BG00008'))), ['', '', '']);
const older = D.plan(activity, '2026-12');
const ids = ['BG00003', 'BG00005', 'BG00006', 'BG00007', 'SP0003'];
D.selectGifts(older, older.tiers[0], ids.map(byCode));
const [manual, ...blank] = D.lines(older);
Object.assign(manual, { cost: '100', rsp: '100', available: '100', qty: '100', materialOwner: 'sf' });
const manualBefore = structuredClone(manual);
D.prefillDraft(older, live);
assert.deepEqual(manual, manualBefore);
for (const line of blank) {
  assert.deepEqual(supply(line), supply(active.find((g) => g.id === line.gift.id)));
  assert.equal(line.qty, '');
}
assert.equal(blank[1].materialOwner, 'brand');
assert.equal(blank[2].materialOwner, '');
assert.deepEqual(JSON.parse(store.get('brand-gifts-v1')), oldCatalog);
console.log('PASS all 61 listed gifts, existing brand library, old draft, missing upload data and saved prices');

const brandGift = {
  ...product, id: 'BG00000025', name: '选品测试', shipperCode: '000012',
  available: 0, cost: '25.90', rsp: '0', direct: '是',
};
store.set('brand-gifts-v1', JSON.stringify([brandGift]));
const current = D.plan(activity, '2026-12');
D.selectGifts(current, current.tiers[0], [D.library()[0]]);
const [row] = D.lines(current);
const values = (l) => [l.alias, l.shipper, l.material, l.materialOwner, l.cost, l.rsp, l.available, l.qty, l.po];
assert.deepEqual(values(row), ['选品测试', '好孩子', '000012', 'brand', '25.90', '0', 0, '', '']);
assert.equal(D.makeLine({ ...brandGift, shipper: '顺丰' }).materialOwner, '');
assert.deepEqual(values(D.makeLine({ ...brandGift, direct: '否' })).slice(1, 4), ['', '', '']);
Object.assign(row, { alias: '活动专属名', cost: 0, rsp: '', available: '', qty: '5', po: '8', materialOwner: 'sf' });
store.set('brand-gifts-v1', JSON.stringify([{ ...brandGift, cost: '20', rsp: '40', available: 33 }]));
D.prefillDraft(current);
assert.deepEqual(values(row), ['活动专属名', '好孩子', '000012', 'sf', 0, '40', 33, '5', '8']);
Object.assign(row, { cost: '', shipper: '顺丰', material: '', available: '', cleared: { available: true } });
D.prefillDraft(current);
assert.deepEqual(values(row), ['活动专属名', '顺丰', '', 'sf', '20', '40', '', '5', '8']);
const copyDraft = D.copyMonth(activity, '2027-01', current);
D.prefillDraft(copyDraft);
assert.deepEqual(values(D.lines(copyDraft)[0]).slice(4), ['', '', '', '', '']);
for (const state of [{ status: '确认中' }, { status: '已退回' }, { status: '确认通过' }, { version: 2 }]) {
  const prior = Object.assign(structuredClone(current), state);
  D.lines(prior)[0].cost = '';
  D.prefillDraft(prior);
  assert.equal(D.lines(prior)[0].cost, '');
}
row.cost = '';
for (const override of [{ status: '已下架' }, { supplier: '顺丰' }, { id: 'BG00000026' }]) {
  store.set('brand-gifts-v1', JSON.stringify([{ ...brandGift, ...override }]));
  D.prefillDraft(current);
  assert.equal(row.cost, '');
}
console.log('PASS brand defaults, zero values, draft-only backfill, manual overrides and delivery isolation');
