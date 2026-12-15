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
for (const kind of ['gift', 'material', 'activity']) {
  db.black.push({ kind, code: first.code, enabled: true, gift: first.gift, material: first.material });
  assert(!allowed(first, db));
  assert(allowed(demo({ code: kit.code }), db));
  if (kind !== 'activity') assert(allowed(demo({ gift: 'NEW', material: 'NEW' }), db));
  db.black.pop();
}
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
const item = {
  活动代码: 'B1',
  活动名称: '测试',
  禁发类型: '物料禁发',
  物料号: 'P001',
  禁发原因: '待核实',
};
const checks = importRows(
  [
    item,
    item,
    { ...item, 禁发类型: '' },
    { ...item, 活动代码: 'B2', 禁发原因: '' },
    { ...item, 活动代码: 'B3', 禁发原因: '双重地址' },
  ],
  [],
);
assert(checks[0].rule.enabled && checks[1].error && checks[2].error);
assert(checks.slice(3).every((r) => r.rule.review && !r.rule.enabled));
console.log(
  'PASS: logistics eligibility, scoped rules, FIFO, kit components, idempotency, rollback, daily summary and import',
);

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
const yesterday = { ...demoDb.orders[0], id: 'old', availableOn: '2020-01-01' };
demoDb.orders.push(yesterday);
assert.equal(availableDay({ ...yesterday, availableOn: null, batch: '20261214_LSM' }), '2026-12-14');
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
