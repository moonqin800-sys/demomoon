const assert = require('node:assert/strict');
require('../assets/lsm/data.js');
require('../assets/lsm/core.js');
const { seed } = global.LsmData;
const { allowed, allocate, start, finish, importRows, query, summary } = global.LsmCore;
const db = seed();
const [first, , kit] = db.orders;
const demo = (values) => ({ ...first, ...values });

// An allowlisted activity must still obey source, department and shipping restrictions.
assert(allowed(first, db));
for (const source of ['ToB', 'ToC']) assert(!allowed(demo({ source }), db));
for (const hold of ['已取消', '已拦截', '总部禁发', '暂停下发']) assert(!allowed(demo({ hold }), db));
for (const shipper of ['美泰', '中信', '好孩子', 'Hape']) {
  assert(!allowed(demo({ dept: 'Digital-CRM', shipper }), db));
  assert(allowed(demo({ shipper }), db));
}
assert(!allowed(demo({ shipper: '睿思' }), db));
assert(!allowed(demo({ code: 'NEW' }), db));
assert(!allowed(demo({ code: db.white.at(-1).code }), db));
// The material is part of the activity/supplier/gift key. Shipping and stock remain independent.
const { validate, migrateLegacy } = global.LsmCore;
const rule = {
  id: 'added', enabled: true, code: first.code.toLowerCase(), name: first.name,
  supplierCode: first.supplierCode.toLowerCase(), supplierName: first.supplierName,
  material: first.material.toLowerCase(),
  gift: first.gift.toLowerCase(), giftName: first.giftName, note: '下架',
};
assert.equal(validate(rule, db.black), '');
db.black.push(rule);
assert(!allowed(first, db));
assert(!allowed(demo({ shipper: '顺丰' }), db));
assert(allowed(demo({ code: kit.code }), db));
assert(allowed(demo({ supplierCode: 'OTHER' }), db));
assert(allowed(demo({ material: 'OTHER' }), db));
assert(allowed(demo({ gift: 'NEW' }), db));
assert(allowed(kit, db));
assert.throws(() => start(db, [first.id], true), /无可提交/);
assert.equal(validate(rule, db.black), '');
assert.match(validate({ ...rule, id: 'duplicate', gift: first.gift }, db.black), /已存在/);
assert.match(validate({ ...rule, supplierCode: '' }, []), /供应商/);
assert.match(validate({ ...rule, material: '' }, []), /物料号/);
assert.match(validate({ ...rule, gift: '' }, []), /赠品/);
rule.enabled = false;
assert(allowed(first, db));
db.black.pop();
assert.match(validate({ code: 'B1' }, []), /活动代码和名称/);
assert.match(validate({ code: first.code, name: first.name }, db.white), /已存在/);
assert.equal(query(db, 'black', { gift: '折叠' }).length, 1);
assert.equal(query(db, 'black', { supplier: 'lklk', enabled: '启用' }).length, 2);
assert.equal(query(db, 'black', { material: 'sf006' }).length, 2);
assert.equal(query(db, 'black', { material: 'SF007', supplier: 'GB' }).length, 1);
assert.equal(global.LsmData.suppliers.length, 18);
assert.equal(global.LsmData.suppliers.find((s) => s.code === 'Friso').name, 'Friso（中通仓）');
assert.equal(query(db, 'black', { activity: '皇家冬日', supplier: '乐扣' }).length, 1);
const old = {
  ...seed(), version: 2,
  orders: db.orders.map(({ supplierCode, supplierName, ...o }) => o),
  black: [
    { id: 'a', kind: 'material', material: 'SF001', enabled: true, note: '暂停出库' },
    { id: 'b', kind: 'gift', gift: first.gift, enabled: false },
    { id: 'c', kind: 'gift', gift: 'unknown', enabled: true },
  ],
};
const migrated = migrateLegacy(old);
assert.equal(migrated.version, 4);
assert.equal(migrated.orders[0].supplierCode, first.supplierCode);
assert(!allowed(first, migrated));
assert(!allowed(kit, migrated));
assert(allowed(demo({ code: db.white[5].code }), migrated));
assert.deepEqual(migrated.white, old.white);
assert.equal(old.black.length, 3);
assert.equal(old.orders[0].supplierCode, undefined);
assert(migrated.black.some((r) => !r.enabled && r.legacy === 'unknown' && r.review));
assert.equal(migrated.black.filter((r) => r.code === first.code && r.gift === first.gift).length, 1);
const scoped = migrateLegacy({ ...old, version: 1, black: [{ ...old.black[0], code: first.code }] });
assert(!allowed(first, scoped));
assert(allowed(kit, scoped));
const v3 = {
  ...seed(), version: 3,
  orders: [demo({ supplierCode: 'GYS001' })],
  black: [
    { ...rule, enabled: true, material: undefined, supplierCode: 'GYS001' },
    { ...rule, id: 'orphan', enabled: true, gift: 'OLD' },
  ],
};
const upgraded = migrateLegacy(v3);
assert.equal(upgraded.black[0].material, first.material);
assert.equal(upgraded.orders[0].supplierCode, 'LKLK');
assert(!allowed(upgraded.orders[0], upgraded));
assert(upgraded.black[1].review && !upgraded.black[1].enabled);
assert.equal(v3.orders[0].supplierCode, 'GYS001');
// One component is shared with a standalone gift. Do not partially consume the 3-unit order.
const stock = { 'Sales-SMKT|SF001': 2, 'Sales-SMKT|SF002': 2 };
const small = demo({ id: 'last', qty: 1, filled: '9999' });
const p = allocate([small, kit, first], stock);
assert.deepEqual(p.short, [first]);
assert.deepEqual(p.ready, [kit, small]);
assert.equal(p.allocations.get(small.id).available, 1);
assert.equal(p.gaps[0].gap, 3);
assert.equal(stock['Sales-SMKT|SF001'], 2);
assert.deepEqual(allocate([kit], { 'Sales-SMKT|SF001': 3 }).unknown, [kit]);
assert.deepEqual(allocate([kit], { ...stock, 'Sales-SMKT|SF002': 1 }).short, [kit]);
// Both activities see the same shared stock. Individual orders see their FIFO balances.
{
  const next = demo({ id: 'next', code: kit.code, qty: 1, filled: '9998' });
  const orders = [first, next, small];
  const { groups, plan } = global.LsmCore.dispatchQuery({
    ...db, orders, stock: { 'Sales-SMKT|SF001': 4 },
  });
  assert.deepEqual(groups.map((g) => g.available), [4, 4]);
  assert.deepEqual(orders.map((o) => plan.allocations.get(o.id).available), [4, 1, 0]);
  assert.equal(groups[0].labels.get('库存不足'), 1);
  const kitStock = (stock) =>
    global.LsmCore.dispatchQuery({ ...db, orders: [kit], stock }).groups[0].available;
  assert.equal(kitStock(stock), 1);
  assert.equal(kitStock({ ...stock, 'Sales-SMKT|SF002': 1 }), 0);
  assert.equal(kitStock({}), null);
}
const failed = demo({ simulateFailure: true });
const copy = { ...db, orders: [failed], stock: { ...db.stock }, history: [] };
start(copy, [first.id, first.id], false, 10);
assert.equal(copy.stock['Sales-SMKT|SF001'], 5);
assert.throws(() => start(copy, [first.id], true, 11));
assert.equal(finish(copy, 20), null);
assert.deepEqual(finish(copy, 1500).failed, [first.id]);
assert.deepEqual(copy.stock, db.stock);
assert.equal(finish(copy, 1600), null);
const selected = query(db, 'dispatch');
const preview = allocate(selected, db.stock);
const batch = start(
  db,
  db.orders.map((o) => o.id),
  true,
  20,
);
assert.equal(batch.ids.length, preview.eligible.length);
assert(!preview.unknown.some((row) => batch.ids.includes(row.id)));
const result = finish(db, 1300);
assert.equal(
  summary(db, '1970-01-01').reduce((n, r) => n + r.orders, 0),
  result.success,
);
assert.throws(() => start(db, batch.ids, true, 1400));
const item = { 活动代码: first.code, 供应商代码: first.supplierCode, 物料号: first.material, 赠品编号: first.gift, 禁发原因: '暂停发货' };
const checks = importRows(
  [
    item,
    { ...item, 赠品编号: ' sw_sf_cup ' },
    { ...item, 活动代码: '' },
    { ...item, 活动代码: db.white[1].code, 禁发原因: '' },
    { ...item, 活动代码: db.white[2].code, 禁发原因: '双重地址' },
    { ...item, 活动代码: db.white[3].code, 物料号: first.material.toLowerCase() },
    { ...item, 供应商代码: '' },
    { ...item, 赠品编号: '' },
    { ...item, 供应商代码: kit.supplierCode },
    { ...item, 物料号: '' },
    { ...item, 物料号: 'SF006' },
    { ...item, 赠品编号: 'SW_SF_BOX', 物料号: 'SF006' },
    { 禁发类型: '物料禁发', 物料号: 'SF001' },
  ],
  db.black,
);
assert(!checks[0].error && checks[0].rule.enabled);
assert.equal(checks[0].rule.name, first.name);
assert.equal(checks[0].rule.supplierName, first.supplierName);
assert.equal(checks[0].rule.giftName, first.giftName);
assert(checks.slice(3, 5).every((r) => !r.error && r.rule.review && !r.rule.enabled));
assert(!checks[5].error && checks[5].rule.enabled);
assert.equal(checks[5].rule.material, first.material);
for (const i of [1, 2, 6, 7, 8, 9, 10, 11, 12]) assert(checks[i].error);
assert.match(checks[8].error, /供应商与赠品不匹配/);
assert.match(checks[9].error, /缺少物料号/);
assert.match(checks[10].error, /物料号与赠品编号不匹配/);
assert.match(checks[11].error, /重复/);
console.log('PASS: activity/supplier/material/gift bans, migration, whitelist, FIFO, kits, rollback and imports');

// The daily scope is independent of the submitted filters and checkbox selection.
const { dispatchQuery, candidates, progress, receiptSummary, availableDay } = global.LsmCore;
const today = global.LsmData.day(),
  demoDb = seed();
const all = dispatchQuery(demoDb, { date: today });
assert.equal(all.rows.length, 36);
assert.equal(all.groups.flatMap((g) => g.orders).length, 36);
assert.equal(
  all.groups.reduce((n, g) => n + g.qty, 0),
  43,
);
assert.equal(dispatchQuery(demoDb, { activity: '皇家冬日' }).rows.length, 6);
assert.equal(dispatchQuery(demoDb, { activity: '不存在' }).rows.length, 0);
assert.equal(dispatchQuery(demoDb, { stock: '库存不足' }).rows.length, 9);
assert.equal(dispatchQuery(demoDb, { stock: '库存未知' }).rows.length, 2);
assert.equal(dispatchQuery(demoDb, { date: today }, true).rows.length, 3);
const yesterday = { ...demoDb.orders[0], id: 'old', availableOn: '2020-01-01', batch: '20200101_OLD' };
demoDb.orders.push(yesterday);
assert.equal(availableDay({ ...yesterday, availableOn: null, batch: '20261214_LSM' }), '2026-12-14');
// The regular query spans dates. A different batch alone must not split a visible row.
const selectedFilters = { activity: '皇家冬日', shipper: first.shipper, dept: first.dept };
const fullQuery = dispatchQuery(demoDb, selectedFilters);
const todayQuery = dispatchQuery(demoDb, { ...selectedFilters, date: today });
assert.equal(dispatchQuery(demoDb).rows.length, 37);
assert.equal(fullQuery.rows.length, 6);
assert.equal(todayQuery.rows.length, 5);
assert.deepEqual(fullQuery.rows.filter((o) => o !== yesterday), todayQuery.rows);
assert.equal(fullQuery.groups.length, todayQuery.groups.length);
const merged = fullQuery.groups.find((g) => g.orders.includes(yesterday));
assert(merged.orders.includes(demoDb.orders[0]));
assert.equal(merged.qty, merged.orders.reduce((total, o) => total + o.qty, 0));
assert.deepEqual(dispatchQuery(demoDb, { batch: '20200101_OLD' }).rows, [yesterday]);
assert.equal(dispatchQuery(demoDb, { ...selectedFilters, dept: 'Digital-CRM' }).rows.length, 0);
assert.equal(dispatchQuery(demoDb, { ...selectedFilters, shipper: '宏沃' }).rows.length, 0);
assert.equal(candidates(demoDb).length, 36);
assert.deepEqual(dispatchQuery(demoDb, { date: '2020-01-01' }).rows, [yesterday]);
const now = Date.parse(today + 'T09:12:00+08:00');
assert.throws(() => start(demoDb, [yesterday.id], false, now, { mode: 'today' }));
const job = start(
  demoDb,
  candidates(demoDb).map((o) => o.id),
  false,
  now,
  { mode: 'today', duration: 12000 },
);
assert.equal(job.ids.length, 25);
assert.equal(candidates(demoDb).length, 11);
assert.throws(() => start(demoDb, job.ids, false, now));
const halfway = progress(demoDb, job, now + 7200);
assert.equal(halfway.done, 15);
assert.equal(halfway.remaining, 10);
assert.deepEqual(progress(JSON.parse(JSON.stringify(demoDb)), job, now + 7200), halfway);
assert.equal(finish(demoDb, now + 11000), null);
const finished = finish(demoDb, now + 12000);
assert.equal(finished.success, 24);
assert.equal(finished.failed.length, 1);
assert.equal(finish(demoDb, now + 13000), null);
assert.equal(demoDb.history.length, 1);
demoDb.white = [];
const done = dispatchQuery(demoDb, { date: today }, true).rows;
assert.equal(done.length, 27);
assert.equal(dispatchQuery(demoDb, { execution: job.id }, true).rows.length, 24);
assert.equal(
  receiptSummary(done).reduce((n, g) => n + g.orders, 0),
  27,
);
assert.equal(
  receiptSummary(done).reduce((n, g) => n + g.qty, 0),
  34,
);
const pendingDb = seed();
pendingDb.orders[0].simulateUnknown = true;
const holding = start(pendingDb, [pendingDb.orders[0].id], false, now);
assert.equal(progress(pendingDb, holding, now + 2000).remaining, 1);
assert.equal(finish(pendingDb, now + 2000), null);
assert(pendingDb.pending);
const midnight = seed();
const before = Date.parse(today + 'T23:59:52+08:00');
const rollover = start(
  midnight,
  midnight.orders.slice(0, 2).map((o) => o.id),
  false,
  before,
  { duration: 12000 },
);
finish(midnight, before + 3600000);
assert.equal(dispatchQuery(midnight, { date: today, execution: rollover.id }, true).rows.length, 1);
assert.equal(
  dispatchQuery(
    midnight,
    { date: global.LsmData.day(new Date(before + 12000)), execution: rollover.id },
    true,
  ).rows.length,
  1,
);
console.log(
  'PASS: daily scope, groups, selection, progress, reload, failure, preserved receipts and midnight split',
);

// Only explicit negative receipts count, using each receipt's Beijing date, not task completion.
const { failureQuery } = global.LsmCore;
const failDb = seed();
failDb.orders = failDb.orders.slice(0, 2);
for (const order of failDb.orders) order.simulateFailure = true;
const failJob = start(failDb, failDb.orders.map((o) => o.id), false, before, { duration: 12000 });
const nextDay = global.LsmData.day(new Date(before + 12000));
assert.equal(failureQuery(failDb, today).length, 0);
assert.equal(finish(failDb, before + 20000).failed.length, 2);
assert.equal(failureQuery(failDb, today)[0].failedAt, today + ' 23:59:58');
assert.equal(failureQuery(failDb, nextDay)[0].failedAt, nextDay + ' 00:00:04');
assert.equal(failureQuery(failDb, today, { execution: failJob.id }).length, 1);
assert.equal(failureQuery(failDb, nextDay, { execution: 'another-task' }).length, 0);
assert.equal(candidates(failDb, '').length, 0);
assert.equal(dispatchQuery(failDb, {}, true).rows.length, 0);
assert.equal(failureQuery(pendingDb, today, { execution: holding.id }).length, 0);
delete failDb.orders[0].failedAt;
assert.equal(failureQuery(failDb, today)[0].failedAt, today + ' 23:59:58');
failDb.history = [];
assert.equal(failureQuery(failDb, today).length, 0);
assert.equal(failureQuery(failDb, nextDay).length, 1);
console.log('PASS: daily failures, midnight receipts, legacy timestamps, no re-dispatch and no unknowns');
