const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../assets/selection/domain.js'), 'utf8');
const store = new Map();
const D = Function('localStorage', source + '\nreturn Selection;')({ getItem: (key) => store.get(key) });
const activity = D.activities()[0];
const gift = D.library().find((g) => g.id === 'SP-SF01');
{
  const campaign = { ...activity, start: '2027-12-14T00:00', end: '2027-12-23T23:59' };
  for (const [month, lastDay] of [['2027-11', '30'], ['2027-12', '31'], ['2028-02', '29']]) {
    const plan = D.plan(campaign, month);
    assert.deepEqual([plan.start, plan.end], [month + '-01', month + '-' + lastDay]);
    assert.deepEqual(plan.tiers.map(t => t.n), [3]);
  }
  const source = D.plan(campaign, '2027-12');
  D.selectGifts(source, source.tiers[0], [gift]);
  D.lines(source)[0].qty = 42;
  const before = structuredClone(source);
  const copy = D.copyMonth(campaign, '2028-01', source);
  assert.deepEqual([copy.start, copy.end], ['2028-01-01', '2028-01-31']);
  assert.equal(D.lines(copy)[0].qty, '');
  assert.deepEqual(source, before);
  console.log('PASS independent selection months before, during and after a campaign, leap year and cross-year copy');
}
const p = D.plan(activity, '2026-12');
assert.deepEqual(
  p.tiers.map((t) => t.n),
  [3],
);
assert.equal(D.problems(p).length, 1);
// Simulate optional tiers added by the operator after creating a plan.
p.tiers.push({ n: 6, refs: [] }, { n: 12, refs: [] });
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
  { available: '可用量' },
);
Object.assign(first, { qty: 100, cost: 20 });
Object.assign(second, { qty: 200, cost: 20 });
assert.deepEqual(D.stats(D.lines(p)), { kinds: 1, qty: 300, amount: 6000, missing: 0 });
assert.deepEqual(D.problems(p), []);
assert.deepEqual(D.issue(first), []);
D.submit(p);
assert.equal(D.tasks(p).length, 2);
D.decide(p, first, true);
D.discuss(p, second, '请核实数量');
D.refreshStatus(p);
assert.equal(p.status, '确认中');
const beforeQty = D.clone(p);
second.qty = 150;
D.revise(p, beforeQty);
assert.equal(D.checkStatus(p, second, 'brand'), '待确认');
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
// Completed records stay read-only. Keep an older saved draft as a migration fixture.
assert.equal(D.editable(legacy), false);
assert.equal(D.editable({ status: '确认中' }), true);
assert.deepEqual(D.statuses, ['草稿', '确认中', '确认通过']);
assert.deepEqual(D.taskStatuses, ['待确认', '需再沟通', '已确认']);
assert.equal(D.editable({ status: '草稿' }), true);
const oldSnapshot = JSON.parse(frozen);
delete oldSnapshot.history;
legacy.history = [oldSnapshot];
legacy.status = '草稿';
legacy.version = 2;
D.prepareTiers(legacy);
assert.equal(legacy.history[0].lines[first.id].qty, 100);
assert.equal(D.lines(legacy).length, 2);
assert(D.lines(legacy).every((l) => l.qty === '' && l.previousRows[0].qty === 100));
assert.equal(D.problems(legacy).length, 2);
store.set(D.key, D.serialize({ seq: 1, plans: [legacy, p] }));
const [restored, approved] = D.load().plans;
assert.deepEqual(restored.tiers, legacy.tiers);
assert.deepEqual(restored.history, legacy.history);
assert(D.exportable(approved));
const example = D.sfExample();
assert.deepEqual(D.tiers(example).map((t) => t.n), [3, 6]);
const roles = D.tasks(example);
assert.equal(roles.length, 4);
assert.equal(roles.filter((t) => t.role === 'sf').length, 1);
console.log(
  'PASS tier selection, duplicate control, quantities, approvals, read-only states, old drafts and SF roles',
);

// A correction applies only to the current line and never transfers ownership to another brand.
const correction = D.plan(activity, '2026-12');
assert.equal(correction.tiers.length, 1);
correction.tiers.push({ n: 6, refs: [] });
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
const demo = catalog.find((g) => g.shipperCode === '00812601');
assert.ok(demo && catalog.slice(0, 6).includes(demo));
assert.equal(demo.status, '无效');
assert.deepEqual(D.images(demo), []);
const oldStatuses = catalog.map((g) => ({ ...g, status: g.status === '有效' ? '已上架' : '已下架' }));
store.set('brand-gifts-v1', JSON.stringify(oldStatuses));
assert.deepEqual(D.library(), catalog);
assert.deepEqual(JSON.parse(store.get('brand-gifts-v1')), oldStatuses);
const priorLibrary = catalog.filter((g) => g.id !== demo.id);
store.set('brand-gifts-v1', JSON.stringify(priorLibrary));
assert.deepEqual(D.library(), catalog);
assert.deepEqual(JSON.parse(store.get('brand-gifts-v1')), priorLibrary);
const completed = { ...demo, image: 'uploaded.jpg', shipperCode: 'CHANGED' };
store.set('brand-gifts-v1', JSON.stringify([completed, ...priorLibrary]));
assert.deepEqual(D.library().filter((g) => g.id === demo.id), [completed]);
store.delete('brand-gifts-v1');
console.log('PASS missing photo example, existing library and saved photo');
{
  const enabled = { ...demo, status: '有效' };
  store.set('brand-gifts-v1', JSON.stringify([enabled, ...priorLibrary]));
  const draft = D.plan(activity, '2026-12');
  D.selectGifts(draft, draft.tiers[0], [D.library().find((g) => g.id === demo.id && g.status === '有效')]);
  const line = D.lines(draft)[0];
  line.qty = '5';
  assert.match(D.problems(draft)[0].msg, /主图/);
  const filled = { ...enabled, image: 'front.jpg', extraImages: ['side.jpg'] };
  for (const other of [{ ...filled, status: '无效' }, { ...filled, supplier: 'Friso' }]) {
    D.prefillDraft(draft, new Map([[demo.id, other]]));
    assert.deepEqual(D.images(line.gift), []);
  }
  store.set('brand-gifts-v1', JSON.stringify([filled, ...priorLibrary]));
  D.prefillDraft(draft);
  assert.deepEqual(D.images(line.gift), ['front.jpg', 'side.jpg']);
  assert.deepEqual(D.problems(draft), []);
  D.prefillDraft(draft, new Map([[demo.id, { ...filled, image: 'new.jpg' }]]));
  assert.equal(D.image(line.gift), 'front.jpg');
  store.delete('brand-gifts-v1');
  console.log('PASS active gifts without photos can be selected and missing draft photos filled later');
}
const active = catalog.filter((r) => r.status === '有效');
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
assert.deepEqual(values(row), ['选品测试', '好孩子', '000012', 'brand', '25.90', '0', 0, '', undefined]);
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
assert.deepEqual(values(D.lines(copyDraft)[0]).slice(4), ['20', '40', '', '', undefined]);
// Old saved fields are inert, including malformed values. New lines do not create them.
assert.equal(Object.hasOwn(D.lines(copyDraft)[0], 'po'), false);
assert.deepEqual(D.issueFields({ ...first, qty: '10', po: '旧数据' }), {});
for (const state of [{ status: '确认中' }, { status: '确认通过' }, { version: 2 }]) {
  const prior = Object.assign(structuredClone(current), state);
  D.lines(prior)[0].cost = '';
  D.prefillDraft(prior);
  assert.equal(D.lines(prior)[0].cost, '');
}
row.cost = '';
for (const override of [{ status: '无效' }, { supplier: '顺丰' }, { id: 'BG00000026' }]) {
  store.set('brand-gifts-v1', JSON.stringify([{ ...brandGift, ...override }]));
  D.prefillDraft(current);
  assert.equal(row.cost, '');
}
console.log('PASS brand defaults, zero values, draft-only backfill, manual overrides and delivery isolation');

// Brand uploads no longer allocate a BG number. Material numbers can change or be absent.
const uploadPlan = D.plan(activity, '2026-12');
const newGift = { ...product, id: D.uid(), shipperCode: '000128' };
const secondGift = { ...newGift, id: D.uid(), name: '同号另一款' };
assert.equal(D.legacyGiftCode(newGift), '');
assert.equal(D.giftRef(newGift), '000128');
assert.equal(D.giftRef({ ...newGift, shipperCode: '' }), '—');
assert.equal(D.legacyGiftCode(product), 'BG00002');
D.selectGifts(uploadPlan, uploadPlan.tiers[0], [newGift, secondGift]);
assert.equal(D.stats(D.lines(uploadPlan)).kinds, 2);
assert.equal(D.reportRows([uploadPlan], { gift: '000128' }).length, 2);
assert.equal(D.reportRows([uploadPlan], { gift: newGift.id }).length, 0);
D.lines(uploadPlan)[0].material = 'ACT-002';
assert.equal(D.reportRows([uploadPlan], { gift: 'ACT-002' }).length, 1);
console.log('PASS material search and independent records without new unified gift codes');

// A selection belongs to its tier. Editing one line must not change its siblings or a copied month.
const audiencePlan = D.plan(activity, '2026-12');
const audience = { productBrands: ['皇家', '源悦'], stages: ['2段', '3段'] };
D.selectGifts(audiencePlan, audiencePlan.tiers[0], [newGift, secondGift], audience);
const [one, two] = D.lines(audiencePlan);
const nextMonth = D.copyMonth(activity, '2027-01', audiencePlan);
const oldSignature = D.signature(audiencePlan, one);
one.stages.push('4段');
one.productBrands.pop();
assert.notEqual(D.signature(audiencePlan, one), oldSignature);
assert.deepEqual(two.productBrands, ['皇家', '源悦']);
assert.deepEqual(two.stages, ['2段', '3段']);
assert.deepEqual(D.lines(nextMonth)[0].stages, ['2段', '3段']);
assert.deepEqual(D.lines(nextMonth)[0].productBrands, ['皇家', '源悦']);
console.log('PASS audience selections preserved in copied months and isolated across gifts');

assert.equal(D.supplyBalance({qty: '120', available: '100'}), -20);
assert.equal(D.supplyBalance({qty: '1', available: 0}), -1);
assert.equal(D.supplyBalance({qty: '20', available: '20'}), 0);
for (const qty of ['0', '-1', '1.5', '']) assert.equal(D.supplyBalance({qty, available: '1'}), null);
assert.equal(D.supplyBalance({qty: '50', available: ''}), null);
const baseGift = { ...brandGift, image: 'base', direct: '是', status: '有效', cost: '19.80' };
const priorLine = { ...D.makeLine(baseGift), qty: 120, memo: '独立备注', cost: '10.10', rsp: '38' };
const changedLine = { ...priorLine, available: '0', shipper: '顺丰', materialOwner: 'sf', material: 'SF-123',
  gift: { ...priorLine.gift, name: '新名称', model: 'X1', supplierCode: 'OEM23', image: 'new', extraImages: ['2','3'] } };
const otherBrand = { ...baseGift, id: 'other', name: '新名称', model: 'X1', supplier: 'Friso' };
const [synced, untouched] = D.confirmedLibrary([baseGift, otherBrand], baseGift, priorLine, changedLine);
assert.deepEqual([synced.name, synced.model, synced.supplierCode, synced.shipper, synced.shipperCode,
  synced.available, synced.cost, synced.rsp, synced.qty, synced.memo, D.makeLine(synced).materialOwner],
  ['新名称', 'X1', 'OEM23', '顺丰', 'SF-123', '0', baseGift.cost, baseGift.rsp, undefined, undefined, 'sf']);
assert.deepEqual(D.images(synced), ['new', '2', '3']);
assert.equal(untouched, otherBrand);
assert.equal(baseGift.image, 'base');
assert.throws(() => D.confirmedLibrary([otherBrand], baseGift, priorLine, changedLine), /唯一赠品/);
assert.throws(() => D.confirmedLibrary([{ ...baseGift, cost: '0' }], baseGift, priorLine, changedLine), /其他页面更新/);
assert.throws(() => D.confirmedLibrary([baseGift, { ...otherBrand, supplier: baseGift.supplier, model: 'ｘ１' }],
  baseGift, priorLine, changedLine), /相同名称和型号/);
console.log('PASS supply delta and isolated brand gift updates, duplicate and concurrent edit protection');

assert.deepEqual([...D.productTypes].sort(), ['玩具','餐具','童车','绘本','家纺','小家电','厨具','水杯','箱包'].sort());
console.log('PASS product type options from the gift catalog');

// Adding a batch preserves its selection order without retiming the previous rows.
{
  const draft = D.seed().plans[0], tier = draft.tiers[0];
  const before = structuredClone(draft);
  const batch = D.lines(draft).filter((l) => !tier.refs.includes(l.id)).slice(0, 2).map((l) => l.gift);
  D.selectGifts(draft, tier, batch);
  const [added, sibling, existing] = D.lines(draft);
  assert.deepEqual([added.gift.id, sibling.gift.id], batch.map((g) => g.id));
  assert.deepEqual(tier.refs.slice(2), before.tiers[0].refs);
  const saved = '2026-12-18 13:00', edited = '2026-12-18 14:00', confirmed = '2026-12-18 15:00';
  D.stampLineChanges(draft, before, saved);
  assert.deepEqual(D.lineTimes(draft, existing), D.lineTimes(before, before.lines[existing.id]));
  const previous = structuredClone(draft);
  const created = added.createdAt;
  added.memo = '本次选品备注';
  D.stampLineChanges(draft, previous, edited);
  assert.deepEqual(D.lineTimes(draft, added), [created, edited]);
  assert.deepEqual(D.lineTimes(draft, sibling), [sibling.createdAt, saved]);
  D.decide(draft, added, true, '', '', confirmed);
  assert.deepEqual(D.lineTimes(draft, added), [created, confirmed]);
  assert.deepEqual(D.lineTimes(draft, sibling), [sibling.createdAt, saved]);
  delete added.createdAt;
  delete added.updatedAt;
  assert.deepEqual(D.lineTimes(draft, added), [before.log[0].at, confirmed]);
  delete existing.createdAt;
  delete existing.updatedAt;
  assert.deepEqual(D.lineTimes(draft, existing), [before.log[0].at, before.log[0].at]);
}
console.log('PASS newest tier batch first, isolated detail timestamps and legacy timestamps');

// Older locally added gifts have arbitrary IDs, including lines without any confirmations.
{
  const demo = D.seed().plans[1];
  const [shared, pending] = D.lines(demo);
  const separate = D.lines(demo).find(D.needsSF);
  const first = '2026-12-15 09:30', decision = '2026-12-16 17:16';
  demo.log = [{ at: '2026-12-18 13:09', action: '提交确认' }, { at: first, action: '新建选品' }];
  for (const line of [shared, pending, separate]) {
    delete line.createdAt;
    delete line.updatedAt;
  }
  D.decide(demo, shared, true, '', '', decision);
  delete shared.updatedAt;
  const legacyRow = { ...shared, id: 'local-123' };
  assert.deepEqual(D.lineTimes(demo, legacyRow), [first, decision]);
  assert.deepEqual(D.lineTimes(demo, pending), [first, first]);
  assert.deepEqual(D.lineTimes({ ...demo, log: [] }, pending), [demo.start + ' 00:00', demo.start + ' 00:00']);
  assert.deepEqual(D.lineTimes({ ...demo, log: [] }, shared), [decision, decision]);
  assert.deepEqual(D.lineTimes(demo, { ...shared, updatedAt: '2026-12-16 20:00' }), [first, '2026-12-16 20:00']);
  store.set(D.key, D.serialize({seq: 7, plans: [demo]}));
  const loaded = D.load().plans[0];
  assert.equal(loaded.lines[pending.id].createdAt, first);
  assert.equal(loaded.lines[shared.id].updatedAt, decision);
  assert.deepEqual(loaded.log, demo.log);
  assert.equal(D.checkRole(shared, 'sf'), 'brand');
  assert.equal(D.checkStatus(demo, shared, 'sf'), '已确认');
  assert.equal(D.checkStatus(demo, pending, 'sf'), '待确认');
  assert.equal(D.checkStatus(demo, { ...pending, materialOwner: '' }, 'sf'), '待选择归属');
  assert.equal(D.checkRole(separate, 'sf'), 'sf');
  assert.equal(D.checkStatus(demo, separate, 'brand'), '已确认');
  assert.equal(D.checkStatus(demo, separate, 'sf'), '待确认');
  assert.deepEqual(D.reportRows([demo], { materialStatus: '待确认' }).map(r => r.l.id), [pending.id, separate.id]);
  assert.equal(D.progressSummary(D.reportRows([demo], {})).material, 1);
  D.decide(demo, separate, true, '', '', '2026-12-18 14:00', 'sf');
  assert.equal(D.checkStatus(demo, separate, 'sf'), '已确认');
  assert.equal(D.reportRows([demo], { materialStatus: '随品牌方确认' }).length, D.lines(demo).length - 1);
}
console.log('PASS historical demo dates, linked brand confirmations and independent SF status');

// The tier editor has no owner input. SF delivery alone does not create an SF task.
{
  const plan = D.sfExample();
  const gift = { ...D.library().find(g => g.id === 'SP0001'), image: 'test.png' };
  D.selectGifts(plan, plan.tiers[0], [gift, { ...gift, id: 'sf-code', materialOwner: 'sf' }]);
  const [carrier, separate] = D.lines(plan);
  const roles = (p, l) => D.tasks(p).filter(t => t.l.id === l.id).map(t => t.role);
  carrier.qty = separate.qty = 10;
  assert.equal(carrier.shipper, '顺丰');
  assert.deepEqual(D.issueFields(carrier), {});
  assert.deepEqual(roles(plan, carrier), ['brand']);
  assert.deepEqual(roles(plan, separate), ['brand', 'sf']);
  delete carrier.materialOwner;
  delete separate.materialOwner;
  store.set(D.key, D.serialize({ seq: 0, plans: [plan] }));
  const restored = D.load().plans[0];
  assert.equal(restored.lines[carrier.id].materialOwner, 'brand');
  assert.equal(restored.lines[separate.id].materialOwner, 'sf');
  store.delete(D.key);
}
console.log('PASS in-flight gift addition, legacy code owners and independent SF routing');

{
  // The browser loads photos.js before the domain. Provide thumbnails for the demo activities.
  const D = Function('localStorage', 'demoPhotos', source + '\nreturn Selection;')(
    { getItem: () => null }, Array(64).fill('demo.jpg'),
  );
  const plans = D.seed().plans, month = '2026-12';
  const query = (f) => D.queryPlans(plans, {month, ...f});
  const codes = (f) => query(f).filter(D.exportable).map((p) => p.code);
  assert.equal(query({}).length, 5);
  assert.deepEqual(codes({}), ['DEMO_KID', 'DEMO_PUR', 'DEMO_MUM']);
  assert.deepEqual(codes({ keyword: ' dEmO_kiD ' }), ['DEMO_KID']);
  assert.deepEqual(codes({ keyword: '主题', brand: '莼悦', status: '确认通过' }), ['DEMO_PUR']);
  assert.deepEqual(codes({ brand: '旺玥', keyword: 'DEMO_PUR' }), []);
  assert.equal(query({status:'确认中'}).length, 1);
  assert.deepEqual(codes({status:'确认中'}), []);
  assert.deepEqual(codes({status:'草稿'}), []);
  assert.deepEqual(codes({month:'2027-01'}), []);
}
console.log('PASS activity query and approved workbook scope');


// In-flight changes only reopen tasks whose scope actually changed.
{
  assert.equal(D.nextMonth('2026-12-31 23:59'), '2027-01');
  assert.equal(D.nextMonth('2027-01-31 23:59'), '2027-02');
  const live = D.sfExample();
  const separate = D.lines(live).find(D.needsSF);
  const pending = D.lines(live).find((l) => l.gift.supplier === '顺丰');
  const sent = '2026-12-19 11:10';
  D.decide(live, separate, true);
  D.decide(live, separate, true, '', '', '2026-12-18 12:00', 'sf');
  D.refreshStatus(live);
  assert.equal(live.status, '确认中');
  const change = (mutate) => {
    const copy = D.clone(live);
    const line = copy.lines[separate.id];
    mutate(line, copy);
    D.revise(copy, live, sent);
    const independent = D.lines(live).find(l => l.id !== pending.id && l.id !== separate.id);
    assert.deepEqual(copy.lines[independent.id].submissions, independent.submissions);
    return line;
  };
  const amount = change(l => { l.qty = '42'; });
  assert.equal(amount.checks.brand, undefined);
  assert.deepEqual(amount.checks.sf, separate.checks.sf);
  assert.deepEqual(amount.submissions.brand, { ...D.operator, at: sent });
  assert.deepEqual(amount.submissions.sf, separate.submissions.sf);
  const material = change(l => { l.material = '000123'; });
  assert.equal(material.checks.brand, undefined);
  assert.equal(material.checks.sf, undefined);
  assert.equal(material.submissions.sf.at, sent);
  assert.equal(material.submissions.brand.at, sent);
  const note = change(l => { l.memo = '请核对包装'; });
  assert.deepEqual(note.checks, separate.checks);
  assert.deepEqual(note.submissions, separate.submissions);
  const reverted = change((l, plan) => {
    l.qty = '25';
    D.clearChanged(plan, l);
    l.qty = String(separate.qty);
  });
  assert.deepEqual(reverted.checks, separate.checks);
  assert.deepEqual(change(l => { l.shipper = '测试'; }).checks, {});
  const home = change(l => { l.materialOwner = 'brand'; });
  assert.deepEqual(home.checks, {});
  assert.equal(home.submissions.sf, undefined);
  const tier = change((l, plan) => { D.uses(plan, l.id)[0].t.n = 4; });
  assert.equal(tier.checks.brand, undefined);
  assert.deepEqual(tier.checks.sf, separate.checks.sf);
  assert.throws(() => D.discuss(live, pending, '  '), /沟通内容/);
  D.discuss(live, pending, ' 请核对包装规格 ', sent);
  assert.equal(D.checkStatus(live, pending, 'brand'), '需再沟通');
  assert.equal(D.checkStatus(live, pending, 'sf'), '需再沟通');
  assert.equal(D.reportRows([live], {brandStatus:'需再沟通'}).length, 1);
  assert(!D.exportable(live));
  const memo = D.clone(live);
  memo.lines[pending.id].memo = '补充说明';
  D.revise(memo, live, sent);
  assert.deepEqual(memo.lines[pending.id].discussion, pending.discussion);
  assert.deepEqual(memo.lines[pending.id].submissions, pending.submissions);
  const reenter = D.clone(live);
  reenter.lines[pending.id].qty = '222';
  D.revise(reenter, live, sent);
  assert.equal(D.checkStatus(reenter, reenter.lines[pending.id], 'brand'), '待确认');
  assert.equal(reenter.lines[pending.id].discussion, undefined);
  D.decide(live, pending, true);
  assert.equal(pending.discussion, undefined);
  const done = D.clone(live);
  done.tiers = done.tiers.filter(t => t.n === 3);
  D.revise(done, live);
  assert.equal(done.status, '确认通过');
  assert.equal(D.tasks(done).length, 3);
  const empty = D.clone(live);
  empty.tiers = [];
  D.revise(empty, live);
  assert.equal(empty.status, '草稿');
  assert.equal(D.tasks(empty).length, 0);
  console.log('PASS next month, revision scopes, submissions, communication, removing pending and all gifts');
}

// SF only reviews the material it owns. A question leaves other decisions intact.
{
  const live = D.sfExample(), at = '2026-12-22 14:00';
  for (const l of D.lines(live)) l.gift.image = 'gift.jpg';
  const line = D.lines(live).find(D.needsSF);
  const own = D.lines(live).find(l => l.gift.supplier === '顺丰');
  assert.throws(() => D.discuss(live, own, '核对型号', at, 'sf'), /未确认/);
  assert.throws(() => D.discuss(live, line, '  ', at, 'sf'), /填写/);
  assert.throws(() => D.discuss(live, line, '字'.repeat(161), at, 'sf'), /160/);
  assert.throws(() => D.decide(live, line, false, '不匹配', '', at, 'sf'), /需再沟通/);
  D.discuss(live, line, '补充供货说明', at);
  D.discuss(live, line, ' 核对型号 ', at, 'sf');
  assert.equal(line.discussion.remark, '补充供货说明');
  assert.deepEqual(line.sfDiscussion, {by:'顺丰', at, remark:'核对型号'});
  assert.equal(D.checkStatus(live, line, 'sf'), '需再沟通');
  assert.ok(D.abnormal(line));
  const rows = D.reportRows([live], { materialStatus: '需再沟通' });
  assert.deepEqual(rows.map(r => r.l.id), [line.id]);
  assert.equal(D.progressSummary(rows).materialDone, 0);
  const change = patch => {
    const copy = D.clone(live);
    Object.assign(copy.lines[line.id], patch);
    D.revise(copy, live, at);
    return copy.lines[line.id];
  };
  const qty = change({qty: '99'});
  assert.equal(qty.discussion, undefined);
  assert.deepEqual(qty.sfDiscussion, line.sfDiscussion);
  assert.deepEqual(qty.submissions.sf, line.submissions.sf);
  const memo = change({memo:'仅保存备注'});
  assert.deepEqual(memo.discussion, line.discussion);
  assert.deepEqual(memo.sfDiscussion, line.sfDiscussion);
  const material = change({material:'000128'});
  assert.equal(material.sfDiscussion, undefined);
  assert.equal(material.discussion, undefined);
  assert.equal(material.submissions.sf.at, at);
  const ownCode = change({materialOwner:'brand'});
  assert.equal(ownCode.sfDiscussion, undefined);
  assert.equal(ownCode.submissions.sf, undefined);
  const corrected = D.clone(live);
  const product = corrected.lines[line.id];
  D.editConfirmation(corrected, product, {model:'新型号'}, {image:product.gift.image, extraImages:[]});
  assert.equal(product.sfDiscussion, undefined);
  assert.equal(D.checkStatus(corrected, product, 'sf'), '待确认');
  const sfFirst = D.clone(live);
  D.decide(sfFirst, sfFirst.lines[line.id], true, '', '', at, 'sf');
  assert.deepEqual(sfFirst.lines[line.id].discussion, line.discussion);
  for (const l of D.lines(live)) D.decide(live, l, true);
  D.refreshStatus(live);
  assert.equal(live.status, '确认中');
  assert.equal(D.checkStatus(live, line, 'brand'), '已确认');
  assert.equal(D.checkStatus(live, line, 'sf'), '需再沟通');
  assert.equal(D.exportable(live), false);
  D.decide(live, line, true, '', '', at, 'sf');
  D.refreshStatus(live);
  assert.equal(line.sfDiscussion, undefined);
  assert.equal(live.status, '确认通过');
  assert.ok(D.exportable(live));
  console.log('PASS independent SF and brand communication, material corrections and export gating');
}

{
  const old = D.sfExample(), line = D.lines(old).find(D.needsSF);
  const at = '2026-12-21 18:08';
  D.decide(old, line, true);
  const note = {by:'顺丰', at, remark:'请核实原物料号'};
  line.checks.sf = {...note, ok:false};
  old.status = '已退回';
  const snapshot = D.clone(old);
  delete snapshot.history;
  old.history.push(snapshot);
  store.set(D.key, JSON.stringify({schema:8, seq:5, plans:[old]}));
  for (let i = 0; i < 2; i++) {
    const data = D.load(), active = data.plans[0];
    for (const plan of [active, ...active.history]) {
      const l = plan.lines[line.id];
      assert.equal(plan.status, '确认中');
      assert.deepEqual(l.sfDiscussion, note);
      assert.equal(l.checks.sf, undefined);
      assert.deepEqual(l.checks.brand, line.checks.brand);
      assert.deepEqual(l.submissions, line.submissions);
      assert.equal(D.checkStatus(plan, l, 'sf'), '需再沟通');
      assert.equal(D.checkStatus(plan, D.lines(plan).find(x => x.id !== l.id), 'brand'), '待确认');
    }
    store.set(D.key, D.serialize(data));
  }
  console.log('PASS migration of historical material questions, pending tasks and valid approvals');
}

// The same gift in another tier retains its decision. The activity qualifies
// for export again only after the changed line has been confirmed.
{
  const original = D.clone(approved);
  const at = '2027-01-03 10:25';
  const [line, sibling] = D.lines(original);
  assert.equal(line.gift.id, sibling.gift.id);
  assert.ok(D.exportable(original));
  for (const patch of [
    { memo: '请核实包装尺寸', qty: '98' }, { alias: '随行礼' }, { qty: '88' }, { shipper: '发货商A' },
    { material: '000001' }, { productBrands: ['皇家'] }, { stages: ['3段'] },
  ]) {
    const draft = D.clone(original);
    const target = draft.lines[line.id];
    Object.assign(target, patch);
    assert.ok(D.hasSelectionChanges(draft, original));
    assert.ok(D.reviewChanged(draft, original, target));
    assert.equal(D.exportable(draft), false);
    D.revise(draft, original, at);
    D.stampLineChanges(draft, original, at);
    assert.equal(draft.status, '确认中');
    assert.equal(D.checkStatus(draft, target, 'brand'), '待确认');
    assert.equal(D.submission(draft, target, 'brand').at, at);
    assert.equal(target.updatedAt, at);
    assert.deepEqual(draft.lines[sibling.id], sibling);
    assert.equal(D.exportable(draft), false);
    D.decide(draft, target, true);
    D.refreshStatus(draft);
    assert.ok(D.exportable(draft));
  }
  const memo = D.clone(original);
  memo.lines[line.id].memo = '单独包装';
  assert.equal(D.selectionChange(memo, original), 'memo');
  assert.ok(D.hasSelectionChanges(memo, original));
  assert.equal(D.reviewChanged(memo, original, memo.lines[line.id]), false);
  D.revise(memo, original, at);
  D.stampLineChanges(memo, original, at);
  assert.ok(D.exportable(memo));
  assert.equal(memo.lines[line.id].updatedAt, at);
  assert.deepEqual(memo.lines[line.id].checks, line.checks);
  assert.deepEqual(memo.lines[line.id].submissions, line.submissions);
  const cleared = D.clone(memo);
  cleared.lines[line.id].memo = '';
  assert.equal(D.selectionChange(cleared, memo), 'memo');
  assert.equal(D.selectionChange(cleared, original), '');
  memo.lines[sibling.id].qty++;
  assert.equal(D.selectionChange(memo, original), 'submit');
  D.revise(memo, original, at);
  assert.deepEqual(memo.lines[line.id].checks, line.checks);
  assert.equal(memo.lines[sibling.id].checks.brand, undefined);
  const reverted = D.clone(original);
  reverted.lines[line.id].qty = String(line.qty);
  assert.equal(D.hasSelectionChanges(reverted, original), false);
  D.revise(reverted, original);
  assert.deepEqual(reverted, original);
  const invalid = D.clone(original);
  invalid.tiers = [];
  assert.throws(() => D.revise(invalid, original), /已有赠品/);
  assert.throws(() => D.revise({ ...original, status: '确认中' }, original), /状态已变化/);

  // Migrate a v2.92 approval only when it was valid before upgrading.
  const old = JSON.parse(D.serialize({seq: 10, plans:[original]}));
  old.schema = 5;
  for (const l of D.lines(old.plans[0])) l.checks.brand.sig = D.signature(old.plans[0], l, 'brand', 5);
  store.set(D.key, JSON.stringify(old));
  assert.ok(D.exportable(D.load().plans[0]));
  old.plans[0].lines[line.id].qty++;
  store.set(D.key, JSON.stringify(old));
  assert.equal(D.exportable(D.load().plans[0]), false);
  store.delete(D.key);
  console.log('PASS completed activity resubmission, isolated approvals, undo, export and legacy signatures');
}

// Existing approvals include the old tier field. Only migrate decisions that still match their line.
{
  assert.ok(D.seed().plans.every(p => p.tiers.every(t => !('note' in t))));
  const prior = D.clone(approved);
  prior.tiers.forEach((t, i) => { t.note = i === 0 ? '旧坎级说明' : ''; });
  for (const line of D.lines(prior)) line.checks.brand.sig = D.signature(prior, line, 'brand', 6);
  const old = {schema: 6, seq: 1, plans: [prior]};
  store.set(D.key, JSON.stringify(old));
  const migrated = D.load().plans[0];
  assert.ok(D.exportable(migrated));
  assert.deepEqual(migrated, approved);
  assert.equal(D.hasSelectionChanges(migrated, prior), false);
  assert.ok(D.copyMonth(activity, '2027-01', prior).tiers.every(t => !('note' in t)));
  store.set(D.key, D.serialize({seq: 2, plans: [migrated]}));
  assert.deepEqual(D.load().plans[0], migrated);
  D.lines(prior)[0].qty++;
  store.set(D.key, JSON.stringify(old));
  assert.equal(D.exportable(D.load().plans[0]), false);
  store.delete(D.key);
  console.log('PASS removed tier notes, prior approvals, stale decisions, copy and reload');
}

// Retain approvals from v2.96 only if they matched the previously saved memo.
{
  const prior = D.clone(approved);
  for (const l of D.lines(prior)) {
    l.memo = '旧版备注';
    l.checks.brand.sig = D.signature(prior, l, 'brand', 7);
  }
  const old = {schema: 7, seq: 1, plans: [prior]};
  store.set(D.key, JSON.stringify(old));
  const migrated = D.load().plans[0];
  assert.ok(D.exportable(migrated));
  D.lines(migrated)[0].memo = '仅修改备注';
  store.set(D.key, D.serialize({seq: 2, plans: [migrated]}));
  assert.ok(D.exportable(D.load().plans[0]));
  D.lines(prior)[0].memo = '没有对应旧确认的改动';
  store.set(D.key, JSON.stringify(old));
  assert.equal(D.exportable(D.load().plans[0]), false);
  store.delete(D.key);
  console.log('PASS memo-only edits, valid and stale v7 approvals');
}

{
  const renderer = fs.readFileSync(require.resolve('../assets/selection/export.js'), 'utf8');
  const exports = Function('Selection', renderer + '\nreturn SelectionExport;')(D);
  const p = D.clone(approved);
  const [first, second] = D.lines(p);
  for (const l of [first, second]) {
    l.material = '000128';
    Object.assign(l.gift, {image: 'main', extraImages: []});
  }
  const files = () => exports.queryPictures([p]).map(x => x.path);
  assert.deepEqual(files(), ['000128.jpg']);
  for (const l of [first, second]) l.gift.extraImages = ['two'];
  assert.deepEqual(files(), ['000128_1.jpg','000128_2.jpg']);
  for (const l of [first, second]) l.gift.extraImages.push('three');
  assert.deepEqual(files(), ['000128_1.jpg','000128_2.jpg','000128_3.jpg']);
  second.gift.image = 'replacement';
  assert.equal(new Set(files()).size, 6);
  assert.ok(files()[3].endsWith('/000128_1.jpg'));
  second.material = '000128_1';
  second.gift.extraImages = [];
  assert.equal(new Set(files()).size, 4);
  assert.ok(files().at(-1).endsWith('/000128_1.jpg'));
  second.material = '../000128';
  assert.ok(!files().at(-1).includes('/'));
  console.log('PASS query picture naming, leading zeros, duplicate tiers and filename collisions');
}
