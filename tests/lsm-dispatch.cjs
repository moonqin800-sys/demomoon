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
const item = { 活动代码: 'B1', 活动名称: '测试', 禁发类型: '物料禁发', 物料号: 'P001', 禁发原因: '待核实' };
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
