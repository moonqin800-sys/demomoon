(function (root) {
  'use strict';
  const { time, day } = root.LsmData;
  const norm = (s) =>
    String(s ?? '')
      .trim()
      .toLowerCase();
  const same = (a, b) => norm(a) === norm(b);
  const kinds = { activity: '活动禁发', gift: '赠品禁发', material: '物料禁发' };
  const unique = (r) =>
    JSON.stringify([
      norm(r.code),
      r.kind || 'white',
      norm(r.kind === 'gift' ? r.gift : r.kind === 'material' ? r.material : ''),
    ]);
  const batchValues = (s) => [
    ...new Set(
      String(s || '')
        .split(/[\s,，;；、]+/)
        .filter(Boolean),
    ),
  ];
  const sum = (rows) => rows.reduce((v, r) => v + r.qty, 0);
  function allowed(order, db) {
    if (['toc', 'tob'].includes(norm(order.source)) || order.hold || order.shipper === '睿思') return false;
    if (order.dept === 'Digital-CRM' && ['美泰', '中信', '好孩子', 'Hape'].includes(order.shipper))
      return false;
    return (
      db.white.some((r) => r.enabled && same(r.code, order.code)) &&
      !db.black.some(
        (r) =>
          r.enabled &&
          same(r.code, order.code) &&
          (r.kind === 'activity' ||
            (r.kind === 'gift' && same(order.gift, r.gift)) ||
            (r.kind === 'material' &&
              (same(order.material, r.material) || order.parts?.some(([m]) => same(m, r.material))))),
      )
    );
  }
  function matches(r, f) {
    const contains = (v, k) => !f[k] || norm(v).includes(norm(f[k]));
    const oneOf = (v, k) => !f[k] || batchValues(f[k]).includes(v);
    return (
      contains(`${r.code} ${r.name}`, 'activity') &&
      contains(`${r.gift || ''} ${r.giftName || ''}`, 'gift') &&
      contains(r.material, 'material') &&
      contains(r.batch, 'batch') &&
      oneOf(r.phone, 'phone') &&
      oneOf(r.id, 'logistics') &&
      (!f.register || r.register === f.register) &&
      (!f.region || r.region.startsWith(f.region)) &&
      ['kind', 'type', 'status'].every((k) => !f[k] || f[k] === r[k]) &&
      (!f.enabled || f.enabled === (r.enabled ? '启用' : '停用')) &&
      (!f.review || (f.review === '待复核' ? !!r.review : r.review === f.review))
    );
  }
  function query(db, view, f = {}) {
    const rows = view === 'dispatch' ? db.orders.filter((o) => allowed(o, db)) : db[view];
    return rows.filter((r) => matches(r, f));
  }
  function demand(o) {
    if (!['顺丰仓', '顺丰'].includes(o.shipper) || !['Sales-SMKT', 'FrisoGo'].includes(o.dept)) return [];
    const parts = o.parts || [[o.material, 1]],
      totals = new Map();
    for (const [material, count] of parts)
      totals.set(material, (totals.get(material) || 0) + count * o.factor);
    return [...totals].map(([material, per]) => ({
      key: o.dept + '|' + material,
      material,
      per,
      needed: per * o.qty,
    }));
  }
  // Read-only allocation. A skipped logistics order never consumes the remaining components.
  function allocate(rows, stock) {
    const balance = { ...stock },
      allocations = new Map(),
      totals = new Map(),
      ready = [],
      short = [],
      unknown = [];
    const sorted = [...rows].sort((a, b) => a.filled.localeCompare(b.filled) || a.id.localeCompare(b.id));
    for (const o of sorted) {
      const parts = demand(o),
        pending = o.status === '可下发';
      const missing = parts.some((p) => !Number.isFinite(stock[p.key]));
      const availableStock = pending ? balance : stock;
      const available =
        !parts.length || missing
          ? null
          : Math.min(...parts.map((p) => Math.floor(Math.max(0, availableStock[p.key]) / p.per)));
      const lack = parts.some((p) => p.needed > availableStock[p.key]);
      const label = !parts.length ? '无需校验' : missing ? '库存未知' : lack ? '库存不足' : '库存充足';
      allocations.set(o.id, { label, available, parts });
      if (!pending) continue;
      if (missing) {
        unknown.push(o);
        continue;
      }
      for (const p of parts) {
        let total = totals.get(p.key);
        if (!total) {
          total = { ...p, dept: o.dept, names: new Set(), available: Math.max(0, stock[p.key]), needed: 0 };
          totals.set(p.key, total);
        }
        total.names.add(o.giftName);
        total.needed += p.needed;
      }
      if (lack) {
        short.push(o);
        continue;
      }
      ready.push(o);
      for (const p of parts) balance[p.key] -= p.needed;
    }
    const gaps = [...totals.values()]
      .filter((t) => t.needed > t.available)
      .map((t) => ({ ...t, names: [...t.names].join('、'), gap: t.needed - t.available }));
    return {
      allocations,
      ready,
      short,
      unknown,
      gaps,
      eligible: [...ready, ...short],
      pending: [...ready, ...short, ...unknown],
    };
  }
  function start(db, ids, force = false, now = Date.now()) {
    if (db.pending) throw Error('已有批次正在下发，请稍后查看结果。');
    const selected = new Set(ids);
    const rows = db.orders.filter((o) => selected.has(o.id) && allowed(o, db) && o.status === '可下发');
    const plan = allocate(rows, db.stock),
      send = force ? plan.eligible : plan.ready;
    if (!send.length) throw Error('无可提交的物流单，请重新查询。');
    db.pending = {
      id: 'LSM' + now,
      ids: send.map((o) => o.id),
      due: now + 1250,
      force,
      short: force ? 0 : plan.short.length,
      unknown: plan.unknown.length,
    };
    for (const o of send) {
      o.status = '下发中';
      for (const p of demand(o)) db.stock[p.key] -= p.needed;
    }
    return db.pending;
  }
  function finish(db, now = Date.now()) {
    const batch = db.pending;
    if (!batch || now < batch.due) return null;
    const result = { ...batch, success: 0, failed: [], time: time(new Date(now)) };
    for (const o of db.orders.filter((o) => batch.ids.includes(o.id) && o.status === '下发中')) {
      o.execution = batch.id;
      if (o.simulateFailure) {
        o.status = '下发失败';
        o.error = '发货商未受理，请在原物流管理入口处理';
        result.failed.push(o.id);
        for (const p of demand(o)) db.stock[p.key] += p.needed;
      } else {
        o.status = '已下发';
        o.sentAt = result.time;
        result.success++;
      }
    }
    db.history.unshift(result);
    db.history.length = Math.min(db.history.length, 30);
    db.pending = null;
    return result;
  }
  function summary(db, date = day()) {
    const groups = new Map();
    for (const r of db.orders.filter((r) => r.status === '已下发' && r.sentAt.slice(0, 10) === date)) {
      const key = JSON.stringify([r.shipper, r.gift, r.material, r.dept]);
      if (!groups.has(key))
        groups.set(key, {
          date,
          shipper: r.shipper,
          gift: r.gift,
          giftName: r.giftName,
          material: r.material,
          dept: r.dept,
          orders: 0,
          qty: 0,
        });
      const item = groups.get(key);
      item.orders++;
      item.qty += r.qty;
    }
    return [...groups.values()];
  }
  function validate(rule, list) {
    if (!norm(rule.code) || !norm(rule.name)) return '请填写活动代码和名称';
    if (rule.kind && !Object.hasOwn(kinds, rule.kind)) return '禁发类型无效';
    if (rule.kind === 'gift' && !norm(rule.gift)) return '请选择赠品';
    if (rule.kind === 'material' && !norm(rule.material)) return '请填写物料号';
    if (list.some((r) => r.id !== rule.id && unique(r) === unique(rule)))
      return '该规则已存在，请勿重复添加';
    return '';
  }
  function importRows(records, existing) {
    const keys = new Set(existing.map(unique));
    return records.map((r, i) => {
      const text = (...labels) =>
        String(labels.map((k) => r[k]).find((x) => x != null && x !== '') ?? '').trim();
      const legacy = Object.hasOwn(r, '唯都不发货活动');
      const label = text('禁发类型', '类型') || (legacy ? '活动禁发' : '');
      const kind = Object.keys(kinds).find((k) => [kinds[k], kinds[k].slice(0, 2)].includes(label));
      const note = text('禁发原因', '备注', '原因');
      const review = !note
        ? '缺少备注'
        : /双重地址|创建失败|地址错误|地址异常/.test(note)
          ? '历史地址异常'
          : '';
      const rule = {
        kind,
        code: text('活动代码', '活动编码'),
        name: text('活动名称', '唯都不发货活动', '活动名'),
        gift: kind === 'gift' ? text('赠品编码', '赠品编号', '赠品代码') : '',
        giftName: kind === 'gift' ? text('赠品名称') : '',
        material: kind === 'material' ? text('物料号', '物料编码') : '',
        note,
        sourceBy: text('原添加人', '添加人', '操作人'),
        review,
        enabled: !review && !['停用', '已停用', '禁用'].includes(text('状态', '启用状态')),
      };
      let error = !kind ? '请指定禁发类型' : validate(rule, []);
      if (kind === 'activity' && text('赠品编码', '赠品编号', '赠品代码', '物料号', '物料编码')) {
        error = '活动禁发不能同时指定赠品或物料';
      }
      if (!error && keys.has(unique(rule))) error = '重复规则';
      if (!error) keys.add(unique(rule));
      return { line: r._line || i + 2, rule, error };
    });
  }
  root.LsmCore = {
    allowed,
    query,
    demand,
    allocate,
    start,
    finish,
    validate,
    importRows,
    summary,
    batchValues,
    kinds,
    sum,
    norm,
    same,
    unique,
  };
})(globalThis);
