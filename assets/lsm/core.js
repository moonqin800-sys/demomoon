(function (root) {
  'use strict';
  const { time, day } = root.LsmData;
  const norm = (s) =>
    String(s ?? '')
      .trim()
      .toLowerCase();
  const same = (a, b) => norm(a) === norm(b);
  const unique = (r) => JSON.stringify([r.code, r.supplierCode, r.material, r.gift].map(norm));
  const previousCodes = { GYS001: 'LKLK', GYS002: 'GB', GYS003: 'BC', GYS004: 'HW', GYS005: 'HP' };
  // Preserve the old store. Only convert legacy bans for known combinations in existing orders.
  function migrateLegacy(saved) {
    const orders = saved.orders.map((o) => {
      const gift = root.LsmData.gifts.find((g) => same(g.code, o.gift));
      const supplierCode = previousCodes[o.supplierCode] || o.supplierCode || gift?.supplierCode;
      return { ...o, supplierCode, supplierName: o.supplierName || gift?.supplierName };
    });
    if (saved.version === 3) {
      // v3 did not store the gift's material, even for rules created before an order existed.
      const black = saved.black.map((r) => {
        const supplierCode = previousCodes[r.supplierCode] || r.supplierCode;
        const gift = root.LsmData.gifts.find((g) => same(g.code, r.gift) && same(g.supplierCode, supplierCode));
        if (!gift || !r.code)
          return { ...r, supplierCode, enabled: false, review: '旧版规则' };
        return { ...r, supplierCode, supplierName: gift.supplierName, material: gift.material };
      });
      return { ...saved, version: 4, revision: 0, orders, black };
    }
    const rules = new Map();
    for (const r of saved.black) {
      const matches = orders.filter((o) => o.code && o.supplierCode && o.material && o.gift &&
        (!r.code || same(r.code, o.code)) &&
        ((r.kind === 'gift' && same(r.gift, o.gift)) ||
          (r.kind === 'material' && norm(r.material) &&
            (same(r.material, o.material) || o.parts?.some(([m]) => same(m, r.material))))));
      if (!matches.length) {
        rules.set('legacy-' + r.id, {
          ...r, enabled: false, review: '旧版规则', legacy: r.material || r.gift || r.code,
        });
        continue;
      }
      for (const o of matches) {
        const key = unique(o);
        if (rules.has(key) && (rules.get(key).enabled || !r.enabled)) continue;
        rules.set(key, {
          ...r, id: r.id + '-' + o.id, code: o.code, name: o.name,
          supplierCode: o.supplierCode, supplierName: o.supplierName,
          gift: o.gift, giftName: o.giftName, material: o.material,
        });
      }
    }
    return { ...saved, version: 4, revision: 0, orders, black: [...rules.values()] };
  }
  const batchValues = (s) => [
    ...new Set(
      String(s || '')
        .split(/[\s,，;；、]+/)
        .filter(Boolean),
    ),
  ];
  const sum = (rows) => rows.reduce((v, r) => v + r.qty, 0);
  function allowed(order, db) {
    if (['toc', 'tob'].includes(norm(order.source)) || order.hold || order.shipper === '睿思')
      return false;
    if (order.dept === 'Digital-CRM' && ['美泰', '中信', '好孩子', 'Hape'].includes(order.shipper))
      return false;
    return (
      db.white.some((r) => r.enabled && same(r.code, order.code)) &&
      !db.black.some((r) =>
        r.enabled && r.code && r.supplierCode && r.material && r.gift &&
        same(order.code, r.code) && same(order.supplierCode, r.supplierCode) &&
        same(order.material, r.material) && same(order.gift, r.gift),
      )
    );
  }
  function matches(r, f) {
    const contains = (v, k) => !f[k] || norm(v).includes(norm(f[k]));
    const oneOf = (v, k) => !f[k] || batchValues(f[k]).includes(v);
    return (
      contains(`${r.code || ''} ${r.name || ''}`, 'activity') &&
      contains(`${r.supplierCode || ''} ${r.supplierName || ''}`, 'supplier') &&
      contains(`${r.gift || ''} ${r.giftName || ''}`, 'gift') &&
      contains(r.material, 'material') &&
      contains(r.batch, 'batch') &&
      contains(r.execution, 'execution') &&
      (!f.shipper || f.shipper === r.shipper) &&
      (!f.dept || f.dept === r.dept) &&
      oneOf(r.phone, 'phone') &&
      oneOf(r.id, 'logistics') &&
      (!f.register || r.register === f.register) &&
      (!f.region || r.region.startsWith(f.region)) &&
      ['type', 'status'].every((k) => !f[k] || f[k] === r[k]) &&
      (!f.enabled || f.enabled === (r.enabled ? '启用' : '停用')) &&
      (!f.review || (f.review === '待复核' ? !!r.review : r.review === f.review))
    );
  }
  function query(db, view, f = {}) {
    const rows = view === 'dispatch' ? db.orders.filter((o) => allowed(o, db)) : db[view];
    return rows.filter((r) => matches(r, f));
  }
  // Early demo records have a dated batch code but no explicit eligibility date.
  function availableDay(order) {
    const batch = /^(\d{4})(\d{2})(\d{2})/.exec(order.batch || '');
    return order.availableOn || (batch ? batch.slice(1).join('-') : order.filled?.slice(0, 10));
  }
  function candidates(db, date = day()) {
    return db.orders.filter(
      (o) => o.status === '可下发' && allowed(o, db) && (!date || availableDay(o) === date),
    );
  }
  // Older runs saved the task timing but not the individual failure timestamp.
  function failureQuery(db, date = day(), filters = {}) {
    const rows = [];
    for (const o of db.orders) {
      if (o.status !== '下发失败' || !matches(o, filters)) continue;
      let failedAt = o.failedAt;
      if (!failedAt && o.execution) {
        const task = db.history.find((h) => h.id === o.execution && h.failed.includes(o.id));
        if (task) {
          const i = task.ids.indexOf(o.id);
          failedAt = i >= 0 && task.due ? time(new Date(receiptTime(task, i))) : task.time;
        }
      }
      if (failedAt?.slice(0, 10) === date) rows.push({ ...o, failedAt });
    }
    return rows.sort((a, b) => b.failedAt.localeCompare(a.failedAt));
  }
  function dispatchQuery(db, filters = {}, sent = false) {
    // Historical receipts must survive changes to the eligibility rules.
    let rows = sent
      ? db.orders.filter(
          (o) => o.status === '已下发' && (!filters.date || o.sentAt.slice(0, 10) === filters.date),
        )
      : candidates(db, filters.date ?? '');
    rows = rows.filter((o) => matches(o, filters));
    if (sent) return { rows: rows.sort((a, b) => b.sentAt.localeCompare(a.sentAt)) };
    const plan = allocate(rows, db.stock);
    if (filters.stock) rows = rows.filter((o) => plan.allocations.get(o.id).label === filters.stock);
    const groups = new Map();
    for (const o of rows) {
      const key = JSON.stringify([o.code, o.gift, o.shipper, o.material, o.dept]);
      const { label, parts } = plan.allocations.get(o.id);
      let group = groups.get(key);
      if (!group) {
        // A shared item may already be partly allocated before this group's first order.
        group = { orders: [], labels: new Map(), qty: 0, available: availableGifts(parts, db.stock) };
        groups.set(key, group);
      }
      group.orders.push(o);
      group.qty += o.qty;
      group.labels.set(label, (group.labels.get(label) || 0) + 1);
    }
    return { rows, plan, groups: [...groups.values()] };
  }
  function demand(o) {
    if (!['顺丰仓', '顺丰'].includes(o.shipper) || !['Sales-SMKT', 'FrisoGo'].includes(o.dept))
      return [];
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
  function availableGifts(parts, stock) {
    if (!parts.length || parts.some((p) => !Number.isFinite(stock[p.key]))) return null;
    return Math.min(...parts.map((p) => Math.floor(Math.max(0, stock[p.key]) / p.per)));
  }
  // Read-only allocation. A skipped logistics order never consumes the remaining components.
  function allocate(rows, stock) {
    const balance = { ...stock },
      allocations = new Map(),
      totals = new Map(),
      ready = [],
      short = [],
      unknown = [];
    const sorted = [...rows].sort(
      (a, b) => a.filled.localeCompare(b.filled) || a.id.localeCompare(b.id),
    );
    for (const o of sorted) {
      const parts = demand(o),
        pending = o.status === '可下发';
      const availableStock = pending ? balance : stock;
      const available = availableGifts(parts, availableStock);
      const missing = parts.length > 0 && available == null;
      const deficits = missing
        ? []
        : parts.flatMap((p) => {
            const gap = p.needed - Math.max(0, availableStock[p.key]);
            return gap > 0 ? [{ material: p.material, gap }] : [];
          });
      const lack = deficits.length > 0;
      const label = !parts.length ? '无需校验' : missing ? '库存未知' : lack ? '库存不足' : '库存充足';
      allocations.set(o.id, { label, available, parts, deficits });
      if (!pending) continue;
      if (missing) {
        unknown.push(o);
        continue;
      }
      for (const p of parts) {
        let total = totals.get(p.key);
        if (!total) {
          total = {
            ...p,
            dept: o.dept,
            names: new Set(),
            available: Math.max(0, stock[p.key]),
            needed: 0,
          };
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
  function start(db, ids, force = false, now = Date.now(), options = {}) {
    if (db.pending) throw Error('已有批次正在下发，请稍后查看结果。');
    const selected = new Set(ids);
    const rows = db.orders.filter((o) => selected.has(o.id) && allowed(o, db) && o.status === '可下发');
    if (
      options.mode === 'today' &&
      (rows.length !== selected.size || rows.some((o) => availableDay(o) !== day(new Date(now))))
    )
      throw Error('当天可下发范围已变化，请重新核对。');
    const plan = allocate(rows, db.stock),
      send = force ? plan.eligible : plan.ready;
    if (!send.length) throw Error('无可提交的物流单，请重新查询。');
    db.pending = {
      id: 'LSM' + now,
      ids: send.map((o) => o.id),
      started: now,
      due: now + (options.duration ?? 1250),
      mode: options.mode || 'selected',
      operator: '活动运营',
      force,
      short: force ? 0 : plan.short.length,
      unknown: plan.unknown.length,
    };
    for (const o of send) {
      o.status = '下发中';
      o.execution = db.pending.id;
      for (const p of demand(o)) db.stock[p.key] -= p.needed;
    }
    return db.pending;
  }
  function receiptTime(batch, index) {
    const start = batch.started ?? batch.due - 1250;
    return start + Math.ceil(((batch.due - start) * (index + 1)) / batch.ids.length);
  }
  // The demo derives individual receipts from a persisted start time. Reloading never resubmits.
  function progress(db, batch, now = Date.now()) {
    const orders = new Map(db.orders.map((o) => [o.id, o]));
    const items = batch.ids.map((id, i) => {
      const order = orders.get(id);
      const at = receiptTime(batch, i);
      const status =
        now < at
          ? '等待回执'
          : order.simulateUnknown
            ? '待核实'
            : order.simulateFailure
              ? '下发失败'
              : '已受理';
      return { order, status, at };
    });
    const failed = items.filter((o) => o.status === '下发失败').length;
    const success = items.filter((o) => o.status === '已受理').length;
    return {
      items,
      success,
      failed,
      done: success + failed,
      remaining: items.length - success - failed,
    };
  }
  function finish(db, now = Date.now()) {
    const batch = db.pending;
    if (!batch || now < batch.due) return null;
    const receipts = progress(db, batch, now);
    if (receipts.remaining) return null;
    const result = { ...batch, success: 0, failed: [], time: time(new Date(batch.due)) };
    for (const { order: o, at } of receipts.items) {
      if (o.status !== '下发中') continue;
      o.execution = batch.id;
      if (o.simulateFailure) {
        o.status = '下发失败';
        o.failedAt = time(new Date(at));
        o.error = '发货商未受理，请在原物流管理入口处理';
        result.failed.push(o.id);
        for (const p of demand(o)) db.stock[p.key] += p.needed;
      } else {
        o.status = '已下发';
        o.sentAt = time(new Date(at));
        result.success++;
      }
    }
    db.history.unshift(result);
    db.history.length = Math.min(db.history.length, 30);
    db.pending = null;
    return result;
  }
  function summary(db, date = day()) {
    return receiptSummary(db.orders.filter((r) => r.sentAt?.slice(0, 10) === date));
  }
  function receiptSummary(rows) {
    const groups = new Map();
    for (const r of rows.filter((r) => r.status === '已下发')) {
      const date = r.sentAt.slice(0, 10);
      const key = JSON.stringify([date, r.shipper, r.gift, r.material, r.dept]);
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
    if ('gift' in rule || 'supplierCode' in rule) {
      if (!norm(rule.supplierCode) || !norm(rule.supplierName)) return '请选择供应商';
      if (!norm(rule.material)) return '请填写物料号';
      if (!norm(rule.gift) || !norm(rule.giftName)) return '请选择赠品';
      const items = root.LsmData.gifts.filter((g) =>
        same(g.code, rule.gift) && same(g.supplierCode, rule.supplierCode));
      if (!items.length) return '供应商与赠品不匹配';
      if (!items.some((g) => same(g.material, rule.material))) return '物料号与赠品编号不匹配';
    }
    if (list.some((r) => (!rule.id || r.id !== rule.id) && unique(r) === unique(rule)))
      return '该规则已存在，请勿重复添加';
    return '';
  }
  function importRows(records, existing, activities = root.LsmData.activities) {
    const keys = new Set(existing.map(unique));
    return records.map((r, i) => {
      const text = (k) => String(r[k] ?? '').trim();
      const note = text('禁发原因');
      const review = !note
        ? '缺少禁发原因'
        : /双重地址|创建失败|地址错误|地址异常/.test(note) ? '历史地址异常' : '';
      const rule = { material: text('物料号'), note, review, enabled: !review };
      let error = '';
      for (const [items, code, name, codeLabel] of [
        [activities, 'code', 'name', '活动代码'],
        [root.LsmData.suppliers, 'supplierCode', 'supplierName', '供应商代码'],
        [root.LsmData.gifts, 'gift', 'giftName', '赠品编号'],
      ]) {
        const value = text(codeLabel);
        const item = items.find((x) => same(x.code, value));
        rule[code] = item?.code || value;
        rule[name] = item?.name || '';
        if (!value) error ||= '缺少' + codeLabel;
        else if (!item) error ||= codeLabel + '不存在';
      }
      if (!rule.material) error ||= '缺少物料号';
      error ||= validate(rule, []);
      if (!error) rule.material = root.LsmData.gifts.find((g) => same(g.material, rule.material)).material;
      if (!error && keys.has(unique(rule))) error = '重复规则';
      if (!error) keys.add(unique(rule));
      return { line: r._line || i + 2, rule, error };
    });
  }
  root.LsmCore = {
    migrateLegacy,
    allowed,
    query,
    availableDay,
    candidates,
    failureQuery,
    dispatchQuery,
    progress,
    receiptSummary,
    demand,
    allocate,
    start,
    finish,
    validate,
    importRows,
    summary,
    batchValues,
    sum,
    norm,
    same,
    unique,
  };
})(globalThis);
