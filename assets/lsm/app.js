(function () {
  'use strict';
  const host = document.querySelector('.lsm-page.active');
  const ui = host.attachShadow({ mode: 'open' }),
    $ = (s) => ui.querySelector(s);
  const D = LsmData,
    C = LsmCore,
    X = LsmExcel,
    storageKey = 'demomoon.lsm.v1';
  const pages = {
    lsmDispatch: ['dispatch', '一键下发物流'],
    lsmWhitelist: ['white', '白名单管理'],
    lsmBlacklist: ['black', '黑名单管理'],
  };
  const route = host.id.slice(0, -4),
    [view, title] = pages[route],
    dispatch = view === 'dispatch',
    black = view === 'black';
  const esc = (s) =>
    String(s ?? '').replace(
      /[&<>"']/g,
      (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
    );
  const icons = {
    search: 'M20 20l-4.5-4.5 M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0',
    reset: 'M3 11a9 9 0 1 1 2.7 7M3 4v7h7',
    send: 'M21 3L3 10l8 3 3 8 7-18ZM11 13 21 3',
    download: 'M12 3v12m-5-5 5 5 5-5 M4 16v4h16v-4',
    upload: 'M12 15V3M7 8l5-5 5 5M4 16v4h16v-4',
    plus: 'M5 12h14M12 5v14',
    close: 'M5 5l14 14M19 5 5 19',
    info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5m0-9v.2',
    left: 'M15 5l-7 7 7 7',
    right: 'M9 5l7 7-7 7',
    sheet: 'M5 3h14v18H5ZM5 9h14M5 15h14M12 9v12',
  };
  const icon = (k) =>
    k ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[k]}"/></svg>` : '';
  const btn = (act, text, cls = '', ico = '', extra = '') =>
    `<button type="button" data-op="${act}" class="${cls}" ${extra}>${icon(ico)}${text}</button>`;
  const opt = (v, t, s = false) => `<option value="${esc(v)}"${s ? ' selected' : ''}>${esc(t)}</option>`;
  const tag = (t) =>
    `<span class="tag ${{ 全部成功: 'good', 部分失败: 'amber', 全部失败: 'bad', 已受理: 'good', 待核实: 'amber', 已下发: 'good', 库存充足: 'good', 启用: 'good', 可下发: 'blue', 下发中: 'blue', 库存不足: 'amber', 下发失败: 'bad', 库存未知: 'amber', 待复核: 'amber' }[t] || ''}">${esc(t)}</span>`;
  const datalist = (id, items) =>
    `<datalist id="${id}">${items.map((a) => opt(a.code, a.name)).join('')}</datalist>`;
  const codeLine = (name, code) => `${esc(name)}<span class="code">${esc(code)}</span>`;
  const metrics = (entries) =>
    `<div class="metrics">${entries.map(([label, value, color]) => `<div><strong class="${color || ''}">${value}</strong><span>${esc(label)}</span></div>`).join('')}</div>`;
  const newID = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;
  let memory,
    volatile = false;
  function read() {
    if (volatile) return structuredClone(memory);
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (saved?.version === 1) return saved;
    } catch {
      volatile = true;
    }
    memory ??= D.seed();
    return structuredClone(memory);
  }
  function write(next) {
    next.revision++;
    if (!volatile) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        throw Error('浏览器存储空间不足，无法保存本次更改。');
      }
    }
    memory = next;
    db = next;
  }
  let db = read(),
    filters = {},
    rows = [],
    plan,
    page = 1,
    size = 10,
    toastTimer,
    finishTimer,
    importPreview,
    changeRev,
    confirmScope;
  if (!db.revision) {
    try {
      write(db);
    } catch {
      volatile = true;
      memory = db;
    }
  }
  const filterLabels = {
    activity: '活动代码/名称',
    gift: '赠品编码/名称',
    batch: '批次号',
    phone: '收货人手机号',
    stock: '库存状态',
    date: '日期',
    execution: '任务号',
    shipper: '发货商',
    dept: '部门',
    register: '注册人手机号',
    region: '物流省市区',
    logistics: '物流ID',
    type: '活动类型',
    enabled: '启用状态',
    kind: '禁发类型',
    material: '物料号',
    review: '复核标记',
  };
  function field(k, placeholder, choices, batchLabel, list) {
    const label = filterLabels[k];
    const control = choices
      ? `<select name="${k}" id="filter-${k}">${opt('', placeholder)}${choices.map((v) => (Array.isArray(v) ? opt(...v) : opt(v, v))).join('')}</select>`
      : `<input type="search" id="filter-${k}" name="${k}" placeholder="${placeholder}" ${list ? `list="${list}"` : ''} autocomplete="off">`;
    return `<label for="filter-${k}"><span>${label}</span><span class="control">${control}${batchLabel ? btn('batch-' + k, batchLabel, 'link') : ''}</span></label>`;
  }
  function searchForm() {
    const ac = field('activity', '输入代码或名称', null, null, 'activities');
    const gift = field('gift', '输入编码或名称', null, null, 'gifts');
    const state = field('enabled', '全部状态', ['启用', '停用']);
    const controls = black
      ? ac +
        field('kind', '全部类型', Object.entries(C.kinds)) +
        state +
        gift +
        field('material', '请输入物料号') +
        field('review', '全部标记', ['待复核', '缺少备注', '历史地址异常'])
      : ac + state;
    const foot = `<div class="query-footer"><button type="submit" class="primary">${icon('search')}查询</button>${btn('clear', '重置', '', 'reset')}</div>`;
    return `<form id="search" class="box"><div class="filters ${view}">${controls}${view === 'white' ? foot : ''}</div>${view !== 'white' ? foot : ''}</form>`;
  }
  ui.innerHTML = `<link rel="stylesheet" href="assets/lsm/style.css?v=20261215-255">
    <nav class="nav-mobile">${Object.entries(pages)
      .map(([k, [v, t]]) => `<a href="?menu=${k}"${v === view ? ' aria-current="page"' : ''}>${t}</a>`)
      .join('')}</nav>
    <div class="heading"><div class="heading-left"><h1>${title}</h1><span class="demo">演示环境</span></div><div class="row">${dispatch ? btn('history', '下发记录', 'link') : ''}${btn('restore', '恢复演示数据', 'link subtle', 'reset')}</div></div>
    ${dispatch ? '<nav class="box states" id="states" aria-label="下发状态"></nav><section id="jobs" class="box" hidden></section>' : ''}<div id="query-area">${dispatch ? '' : searchForm()}</div><div id="banner" aria-live="polite"></div><section class="box data-panel" aria-label="${title}查询结果"><div class="tools" id="tools"></div><div id="selection" hidden></div><div id="data"></div><div class="foot" id="pager"></div></section>
    <p class="sm-note" id="footerNote"></p><div id="lists"></div><div id="toast" role="status" class="toast" hidden></div>
    <dialog id="dialog" aria-labelledby="dialogTitle"></dialog>`;
  const modal = $('dialog');
  function show(title, body, footer = btn('close', '关闭'), width = '') {
    modal.className = width;
    modal.innerHTML = `<div class="dialog-title"><h2 id="dialogTitle">${esc(title)}</h2>${btn('close', '', '', 'close', 'aria-label="关闭弹窗"')}</div><div class="content">${body}<p class="error" role="alert"></p></div><div class="dialog-foot">${footer}</div>`;
    if (!modal.open) modal.showModal();
    (modal.querySelector('[autofocus]') || modal.querySelector('.dialog-title button'))?.focus();
  }
  function close() {
    modal.close();
  }
  function toast(message, bad = false) {
    if (modal.open && bad) {
      $('.error').textContent = message;
      $('.error').scrollIntoView({ block: 'nearest' });
      return;
    }
    clearTimeout(toastTimer);
    const box = $('#toast');
    box.textContent = message;
    box.hidden = false;
    box.classList.toggle('bad', bad);
    toastTimer = setTimeout(() => (box.hidden = true), 3100);
  }
  const table = (columns, body, cls = '') =>
    `<div class="scroll ${cls}" tabindex="0"><table style="min-width:${columns.reduce((n, c) => n + c[1], 0)}px"><colgroup>${columns.map((c) => `<col style="width:${c[1]}px">`).join('')}</colgroup><thead><tr>${columns.map((c) => `<th scope="col" class="${c[2] || ''}">${c[0]}</th>`).join('')}</tr></thead><tbody>${body.map((line) => `<tr>${line.map((v, i) => `<td class="${columns[i][2] || ''}">${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  function masterActivities() {
    const all = new Map();
    for (const r of [...D.activities, ...db.white, ...db.black])
      if (!r.sample) all.set(C.norm(r.code), r);
    return [...all.values()];
  }
  function listTable(slice) {
    const columns = black
      ? [
          ['禁发类型', 86, 'pin'],
          ['活动名称 / 代码', 168],
          ['赠品名称 / 编码', 135],
          ['物料号', 94],
          ['禁发原因', 151],
          ['状态', 82],
          ['操作人', 80],
          ['操作时间', 155],
          ['操作', 148, 'end'],
        ]
      : [
          ['活动代码', 128, 'pin'],
          ['活动名称', 158],
          ['状态', 82],
          ['备注', 127],
          ['操作人', 82],
          ['添加时间', 155],
          ['更新时间', 155],
          ['操作', 148, 'end'],
        ];
    return table(
      columns,
      slice.map((r) => {
        const actions = `<div class="actions" data-id="${esc(r.id)}">${btn('edit', '编辑', 'link')}${btn('toggle', r.enabled ? '停用' : '启用', 'link')}${btn('remove', '删除', 'link red')}</div>`;
        const status = tag(r.enabled ? '启用' : '停用');
        return black
          ? [
              esc(C.kinds[r.kind]),
              codeLine(r.name, r.code),
              r.gift ? codeLine(r.giftName || '—', r.gift) : '—',
              esc(r.material || '—'),
              `${esc(r.note || '—')}${r.review ? `<span class="code"><span class="tag amber">${esc(r.review)} · 待复核</span></span>` : ''}`,
              status,
              esc(r.by),
              esc(r.updated),
              actions,
            ]
          : [
              esc(r.code),
              esc(r.name),
              status,
              esc(r.note || '—'),
              esc(r.by),
              esc(r.created),
              esc(r.updated),
              actions,
            ];
      }),
      'main-table ' + view,
    );
  }
  const selected = new Set();
  const tabFilters = { ready: { date: D.day() }, sent: { date: D.day() } };
  let dayKey = D.day(),
    tab = db.pending ? 'running' : 'ready',
    groups = [],
    orders = [],
    today = [],
    queriedAt,
    completed,
    submitting = false;
  function dispatchSearch() {
    const sent = tab === 'sent';
    const choices = (key) => [...new Set(db.orders.map((o) => o[key]))];
    const date = `<label><span>${sent ? '成功日期' : '可下发日期'}</span><input type="date" name="date" id="filter-date" value="${D.day()}" max="${D.day()}" required></label>`;
    return `<form id="search" class="box dispatch-form"><div class="filters dispatch">${date}
    ${field('activity', '代码或名称', null, null, 'activities')}${field('gift', '编号或名称', null, null, 'gifts')}
    ${sent ? field('execution', '输入任务号') : field('stock', '全部库存', ['库存充足', '库存不足', '库存未知', '无需校验'])}
    ${field('shipper', '全部发货商', choices('shipper'))}${field('batch', '输入批次号')}
    ${field('dept', '全部部门', choices('dept'))}${field('material', '输入物料号')}
    ${field('logistics', '输入物流ID', null, '批量物流ID')}${field('type', '全部类型', choices('type'))}
    ${field('phone', '输入手机号', null, '批量手机号')}${field('register', '输入手机号')}
    ${field('region', '全部地区', [...new Set(D.regions.flatMap((r) => [r.split(' / ')[0], r.split(' / ').slice(0, 2).join(' / '), r]))])}</div>
    <div class="query-footer"><span class="hint">${icon('info')}${sent ? '按发货商受理成功日期查询，导出包含成功汇总和明细。' : '今日一键下发覆盖今天全部可下发订单，不受筛选和勾选限制。'}</span>${btn('expand', '更多筛选', 'link', '', 'aria-expanded="false"')}<button class="primary" type="submit">${icon('search')}查询</button>${btn('clear', '重置', '', 'reset')}</div></form>`;
  }
  function mountSearch() {
    $('#query-area').innerHTML = tab === 'running' ? '' : dispatchSearch();
    if (tab === 'running') return;
    filters = tabFilters[tab];
    const form = $('#search');
    for (const [k, v] of Object.entries(filters))
      if (form.elements.namedItem(k)) form.elements.namedItem(k).value = v;
    if ([...form.querySelectorAll('label')].slice(4).some((l) => l.querySelector('input,select').value))
      expandFields();
  }
  function expandFields() {
    const expanded = $('#search').classList.toggle('expanded');
    const b = $('[data-op="expand"]');
    b.textContent = expanded ? '收起筛选' : '更多筛选';
    b.setAttribute('aria-expanded', expanded);
  }
  function changeTab(next, reset = false) {
    if (next === 'sent' && reset) tabFilters.sent = { date: D.day() };
    tab = next;
    page = 1;
    db = read();
    mountSearch();
    render();
  }
  function navigation() {
    const success = db.orders.filter((o) => o.status === '已下发' && o.sentAt.startsWith(dayKey));
    $('#states').innerHTML =
      [
        ['ready', '可下发', today.length + ' 单'],
        ['running', '下发中', db.pending ? '1 个任务' : '0 个任务'],
        ['sent', '已下发', success.length + ' 单'],
      ]
        .map(([key, label, count]) =>
          btn(
            'tab',
            `${label}<span>${count}</span>`,
            'state-tab',
            '',
            `data-tab="${key}" aria-pressed="${tab === key}"`,
          ),
        )
        .join('') + `<span class="today-label">今日 · ${dayKey}</span>`;
  }
  const checkbox = (key, name) => `<input type="checkbox" data-pick="${key}" aria-label="${esc(name)}">`;
  const labels = (g) =>
    [...g.labels].map(([k, v]) => tag(k) + (g.labels.size > 1 ? ` ${v} 单` : '')).join('<br>');
  function stockRange(g) {
    return g.available == null
      ? '—'
      : g.available === g.minAvailable
        ? g.available
        : `${g.minAvailable}–${g.available}`;
  }
  function missingParts(o) {
    return plan.allocations
      .get(o.id)
      .deficits.map((p) => `${p.material} 缺 ${p.gap} 件`)
      .join('、');
  }
  function productName(o) {
    return (
      o.parts?.map(([m]) => D.gifts.find((g) => g.material === m)?.name || m).join('、') || o.giftName
    );
  }
  function groupTable(slice) {
    return table(
      [
        [checkbox('page', '全选本页'), 44, 'pin select-cell'],
        ['活动名称 / 代码', 153],
        ['赠品名称 / 编号', 139],
        ['发货商 / 部门', 123],
        ['待下发单数', 91, 'number'],
        ['赠品数量', 79, 'number'],
        ['可用库存', 79, 'number'],
        ['库存状态', 123],
        ['物料号 / 产品名称', 132],
        ['批次号', 125],
      ],
      slice.map((g) => {
        const o = g.orders[0],
          index = groups.indexOf(g);
        return [
          checkbox(index, '选择' + o.name + ' ' + o.giftName + ' ' + g.orders.length + '单'),
          codeLine(o.name, o.code),
          codeLine(o.giftName, o.gift),
          codeLine(o.shipper, o.dept),
          btn('members', g.orders.length + ' 单', 'link record', '', 'data-index="' + index + '"'),
          g.qty,
          stockRange(g),
          labels(g),
          codeLine(o.material, productName(o)),
          esc(o.batch),
        ];
      }),
      'main-table dispatch groups',
    );
  }
  function sentTable(slice) {
    return table(
      [
        ['物流ID', 112, 'pin'],
        ['成功时间 / 任务号', 175],
        ['活动名称 / 代码', 163],
        ['赠品名称 / 编号', 150],
        ['发货商', 86],
        ['成功数量', 90, 'number'],
        ['物料号', 100],
        ['部门', 145],
        ['批次号', 145],
      ],
      slice.map((o) => [
        btn('detail', esc(o.id), 'link record', '', `data-id="${esc(o.id)}"`),
        codeLine(o.sentAt, o.execution || '历史下发'),
        codeLine(o.name, o.code),
        codeLine(o.giftName, o.gift),
        esc(o.shipper),
        o.qty,
        esc(o.material),
        esc(o.dept),
        esc(o.batch),
      ]),
      'main-table dispatch',
    );
  }
  function pickRows(key) {
    if (key === 'page') return groups.slice((page - 1) * size, page * size).flatMap((g) => g.orders);
    if (key.startsWith('id-')) return orders.filter((o) => o.id === key.slice(3));
    return groups[Number(key)]?.orders || [];
  }
  function syncSelection() {
    if (!dispatch || tab !== 'ready') return;
    for (const el of ui.querySelectorAll('[data-pick]')) {
      const list = pickRows(el.dataset.pick),
        n = list.filter((o) => selected.has(o.id)).length;
      el.checked = n > 0 && n === list.length;
      el.indeterminate = n > 0 && n < list.length;
      el.closest('tbody tr')?.classList.toggle('marked', n > 0);
    }
    const n = selected.size;
    $('#tools').innerHTML =
      `<div class="row">${btn('selected', `勾选下发（${n}）`, 'outline-send', 'send', db.pending || !n ? 'disabled' : '')}${btn('export', '查询导出', '', 'download', orders.length ? '' : 'disabled')}</div>
    <div class="row"><span class="total-label">今日全部活动</span>${btn('dispatch', `今日一键下发（${today.length}）`, 'primary', 'send', db.pending || !today.length ? 'disabled' : '')}</div>`;
    const stockCount = (type) => orders.filter((o) => plan.allocations.get(o.id).label === type).length;
    $('#selection').innerHTML =
      `<div class="row"><span>查询命中 <b>${orders.length}</b> 单</span><span>已选 <b>${n}</b> 单</span>${orders.length ? btn('selectAll', n === orders.length ? '取消全选' : `全选本次查询 ${orders.length} 单`, 'link') : ''}${n && n < orders.length ? btn('unpick', '清空已选', 'link') : ''}</div><div class="statline"><span class="warning">库存不足 <b>${stockCount('库存不足')}</b> 单</span><span>库存未知 <b>${stockCount('库存未知')}</b> 单</span></div>`;
  }
  function members(index) {
    const g = groups[index],
      first = g.orders[0];
    show(
      '待下发物流明细',
      `<p>${esc(first.name)} · ${esc(first.giftName)} · ${g.orders.length} 单</p>` +
        table(
          [
            ['选择', 54],
            ['物流ID', 110],
            ['填址时间', 164],
            ['赠品数量', 88, 'number'],
            ['可用库存', 86, 'number'],
            ['库存状态', 106],
          ],
          g.orders.map((o) => {
            const a = plan.allocations.get(o.id);
            return [
              checkbox('id-' + esc(o.id), '勾选物流单 ' + o.id),
              btn('detail', esc(o.id), 'link record', '', `data-id="${esc(o.id)}"`),
              esc(o.filled),
              o.qty,
              a.available ?? '—',
              tag(a.label),
            ];
          }),
        ) +
        `<p class="sm-note">选择即时生效，点击物流 ID 可查看收货与物料明细。</p>`,
      btn('close', '完成', 'primary'),
      'wide',
    );
    syncSelection();
  }
  function renderDispatch() {
    today = C.candidates(db);
    navigation();
    const running = tab === 'running',
      sent = tab === 'sent';
    $('.data-panel').hidden = running;
    $('#jobs').hidden = !running;
    $('#selection').hidden = tab !== 'ready';
    $('#banner').innerHTML = '';
    $('#footerNote').textContent = '';
    if (running) {
      $('#data').replaceChildren();
      $('#tools').replaceChildren();
      $('#selection').replaceChildren();
      renderJob();
      schedule();
      return;
    }
    $('#jobs').replaceChildren();
    if (db.pending)
      $('#banner').innerHTML =
        `<div class="banner"><span class="hint"><span class="busy"></span>正在下发 ${db.pending.ids.length} 单</span>${btn('progress', '查看进度', 'link')}</div>`;
    else if (completed)
      $('#banner').innerHTML =
        `<div class="banner"><span>任务已完成 · 成功 ${completed.success} 单，失败 ${completed.failed.length} 单</span><div class="row">${btn('lastResult', completed.failed.length ? '查看失败明细' : '查看任务详情', 'link')}${sent ? '' : btn('receipts', '查看已下发', 'link')}</div></div>`;
    if (!sent && !db.pending && !db.orders.some((o) => C.availableDay(o) === dayKey)) {
      $('#banner').innerHTML =
        `<div class="banner"><span>本机仅有历史演示订单，可按日期查询。载入今日样例会保留已有名单、库存和记录。</span>${btn('demoToday', '载入今日演示单', 'link')}</div>`;
    }
    const result = C.dispatchQuery(db, filters, sent);
    orders = result.rows;
    groups = result.groups || [];
    rows = sent ? orders : groups;
    plan = result.plan;
    queriedAt = D.time();
    if (sent) {
      $('#tools').innerHTML =
        `<div class="statline"><span>下发成功 <b>${orders.length}</b> 单</span><span>赠品合计 <b>${C.sum(orders)}</b> 份</span></div>${btn('daily', '已下发导出', 'primary', 'download', orders.length ? '' : 'disabled')}`;
    } else {
      const ids = new Set(orders.map((o) => o.id));
      for (const id of selected) if (!ids.has(id)) selected.delete(id);
    }
    $('#footerNote').textContent =
      (sent
        ? '按发货商、赠品、物料、部门汇总，另附成功明细。'
        : '点击待下发单数查看或勾选明细。可用库存显示各单按填址顺序分配前的可用份数范围，提交前重新核算。') +
      ' 查询时间 ' +
      queriedAt +
      (volatile ? ' 当前无法使用本地存储，刷新后数据将重置。' : '');
    paginate();
    schedule();
  }
  function paginate() {
    const n = Math.max(1, Math.ceil(rows.length / size));
    page = Math.max(1, Math.min(n, page));
    const slice = rows.slice((page - 1) * size, page * size);
    $('#data').innerHTML = slice.length
      ? dispatch
        ? tab === 'sent'
          ? sentTable(slice)
          : groupTable(slice)
        : listTable(slice)
      : `<div class="empty"><h3>暂无符合条件的${dispatch ? '物流单' : '名单记录'}</h3>${btn('clear', '重置查询条件', 'link')}</div>`;
    syncSelection();
    const nums = [...new Set([1, page - 1, page, page + 1, n])]
      .filter((i) => i > 0 && i <= n)
      .sort((a, b) => a - b);
    $('#pager').innerHTML =
      `<span>共 ${rows.length} 条${dispatch && tab === 'ready' ? '汇总 · ' + orders.length + ' 单' : ''}</span><div class="pg"><select id="size" aria-label="每页条数">${[10, 20, 50, 100].map((v) => opt(v, v + ' 条/页', v === size)).join('')}</select>${btn('prev', '', '', 'left', `aria-label="上一页"${page === 1 ? ' disabled' : ''}`)}${nums.map((v, i) => (v - nums[i - 1] > 1 ? ' … ' : '') + btn('page', v, v === page ? 'current' : '', '', `data-page="${v}"${v === page ? ' aria-current="page"' : ''}`)).join('')}${btn('next', '', '', 'right', `aria-label="下一页"${page === n ? ' disabled' : ''}`)}</div>`;
  }
  function render() {
    $('#lists').innerHTML = datalist('activities', masterActivities()) + datalist('gifts', D.gifts);
    if (dispatch) return renderDispatch();
    rows = C.query(db, view, filters);
    const review = db.black.filter((r) => r.review).length;
    let banner = '';
    if (black && review)
      banner = `<span class="hint">${icon('info')}${review} 条记录待复核，已停用。可按复核标记筛选，核实后再启用。</span>${btn('review', '查看待复核', 'link')}`;
    $('#banner').innerHTML = banner ? `<div class="banner">${banner}</div>` : '';
    const disabled = rows.length ? '' : 'disabled';
    const ops =
      btn('add', black ? '新增黑名单' : '新增白名单', 'primary', 'plus') +
      (black
        ? btn('import', '批量导入', '', 'upload') + btn('template', '下载模板', '', 'download')
        : '') +
      btn('export', '导出', '', 'download', disabled);
    const stats = `<span>已启用 <b>${rows.filter((r) => r.enabled).length}</b> 条</span><span>已停用 <b>${rows.filter((r) => !r.enabled).length}</b> 条</span>`;
    $('#tools').innerHTML = `<div class="row">${ops}</div><div class="statline">${stats}</div>`;
    $('#footerNote').textContent =
      (black
        ? '赠品和物料仅在指定活动内禁发。黑名单优先于白名单。历史样例已脱敏，导入文件只在本地解析。'
        : '只允许启用的活动进入一键下发物流，仍须通过黑名单及固定禁发规则校验。') +
      (volatile ? ' 当前无法使用本地存储，刷新后数据将重置。' : '');
    paginate();
    schedule();
  }
  function collect() {
    return Object.fromEntries(
      [...new FormData($('#search'))].map(([k, v]) => [k, v.trim()]).filter(([, v]) => v),
    );
  }
  function search() {
    db = read();
    if (dispatch && tab === 'running') return render();
    filters = collect();
    if (dispatch) {
      tabFilters[tab] = filters;
      selected.clear();
    }
    page = 1;
    render();
  }
  function scope() {
    return (
      Object.entries(filters)
        .map(([k, v]) => `${filterLabels[k]} ${v}`)
        .join(' · ') || '全部符合条件的物流'
    );
  }
  function sameFilters(a, b) {
    return Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => a[k] === b[k]);
  }
  function checkFresh() {
    if (!sameFilters(collect(), filters)) throw Error('筛选条件已修改，请先点击查询。');
    if (read().revision !== db.revision) {
      search();
      throw Error('数据已更新，请核对查询结果后再操作。');
    }
  }
  function batchInput(k) {
    const target = $('#filter-' + k),
      name = k === 'phone' ? '手机号' : '物流ID';
    show(
      '批量' + name,
      `<label>每行输入一个${name}，也可用逗号或空格分隔。<textarea id="batch" autofocus rows="7" placeholder="请输入${name}">${esc(C.batchValues(target.value).join('\n'))}</textarea></label>`,
      btn('close', '取消') + btn('apply-' + k, '确定', 'primary'),
    );
  }
  function applyBatch(k) {
    const values = C.batchValues($('#batch').value);
    if (values.some((v) => !(k === 'phone' ? /^\d{11}$/ : /^\d+$/).test(v)))
      throw Error(k === 'phone' ? '请检查手机号，需为 11 位数字。' : '物流ID只能包含数字。');
    $('#filter-' + k).value = values.join(',');
    close();
    search();
  }
  function detail(id) {
    const o = orders.find((x) => x.id === id),
      a = plan?.allocations.get(id) ?? { label: '已完成', available: null, parts: [] };
    const fields = [
      ['物流ID', o.id],
      ['批次号', o.batch],
      ['活动名称', o.name],
      ['活动代码', o.code],
      ['赠品名称', o.giftName],
      ['赠品编号', o.gift],
      ['发货商', o.shipper],
      ['部门', o.dept],
      ['物料号', o.material],
      ['物料乘数', o.factor],
      ['数量', o.qty],
      ['库存状态', a.label],
      ['可用库存', a.available ?? '—'],
      ['活动类型', o.type],
      ['收货人手机号', o.phone],
      ['注册人手机号', o.register],
      ['物流省市区', o.region],
      ['填址时间', o.filled],
      ['下发状态', o.status],
      ['下发时间', o.sentAt || '—'],
    ];
    show(
      '物流明细',
      `<dl class="detail">${fields.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` +
        (a.parts.length
          ? `<h3>物料库存核对</h3>${table(
              [
                ['物料号', 120],
                ['每份用量', 90],
                ['需求件数', 90],
                ['当前可用件数', 114],
              ],
              a.parts.map((p) => [
                esc(p.material),
                p.per,
                p.needed,
                Number.isFinite(db.stock[p.key]) ? Math.max(0, db.stock[p.key]) : '未知',
              ]),
            )}<p class="sm-note">物料表显示当前库存。待发单的可用库存按填址顺序扣除前序订单需求，再折算为完整赠品份数。</p>`
          : '') +
        (o.error ? `<p class="note warn">${esc(o.error)}</p>` : ''),
      btn('close', '关闭'),
      'wide',
    );
  }
  const modeName = (b) =>
    b.mode === 'today' ? '今日一键下发' : b.mode === 'selected' ? '勾选下发' : '历史批次';
  function dispatchDialog(mode) {
    if (mode === 'selected') checkFresh();
    const live = read();
    if (live.pending) throw Error('已有下发任务正在执行，请稍后再试。');
    const todayMode = mode === 'today';
    const pool = todayMode ? C.candidates(live) : orders.filter((o) => selected.has(o.id));
    if (!pool.length) {
      db = live;
      render();
      throw Error('当前范围没有可下发订单。');
    }
    const matched = new Set(orders.map((o) => o.id));
    const outside = pool.filter((o) => !matched.has(o.id));
    const activities = new Map();
    for (const o of pool) activities.set(o.name, (activities.get(o.name) || 0) + 1);
    const scopeInfo = todayMode
      ? `<p class="note warn"><b>本次将核对今日全部 ${pool.length} 单，忽略筛选和勾选。</b><br>当前查询 ${orders.length} 单，已选 ${selected.size} 单。本次包含查询范围外的 ${outside.length} 单。</p>`
      : `<p>仅处理本次勾选的 <b>${pool.length}</b> 单 · ${esc(scope())}</p>`;
    confirmScope = {
      mode,
      revision: live.revision,
      day: D.day(),
      ids: pool.map((o) => o.id),
      plan: C.allocate(pool, live.stock),
      scopeInfo:
        scopeInfo +
        `<details class="log"><summary>查看本次覆盖的 ${activities.size} 个活动</summary>${[...activities].map(([name, count]) => `${esc(name)} · ${count} 单`).join('<br>')}</details>`,
    };
    reviewScope();
  }
  function reviewScope() {
    const { pending, ready, short, unknown, gaps, eligible } = confirmScope.plan;
    const body =
      metrics([
        ['本次核对', pending.length],
        ['可正常提交', ready.length, 'good'],
        ['库存不足', short.length, 'amber'],
        ['库存未知', unknown.length, 'amber'],
      ]) +
      confirmScope.scopeInfo +
      `<p class="muted">共 ${C.sum(pending)} 份赠品。无需校验库存的物流单可正常提交。</p>` +
      (short.length
        ? `<h3>库存不足明细</h3>${table(
            [
              ['物料号', 90],
              ['赠品名称', 160],
              ['部门', 120],
              ['需求件数', 84, 'number'],
              ['可用件数', 84, 'number'],
              ['缺口件数', 84, 'number'],
            ],
            gaps.map((g) => [
              esc(g.material),
              esc(g.names),
              esc(g.dept),
              g.needed,
              g.available,
              `<b class="red">${g.gap}</b>`,
            ]),
          )}<p class="sm-note">按填址先后整单分配，套组按组件合计需求。全部下发将包含缺货的 ${short.length} 单。</p>`
        : '') +
      (unknown.length
        ? `<p class="note warn">库存未知 ${unknown.length} 单，本次暂缓。物流 ID ${unknown.map((o) => esc(o.id)).join('、')}</p>`
        : '');
    show(
      '确认' + modeName(confirmScope),
      body,
      btn('close', '取消') +
        (short.length ? btn('force', `全部下发 ${eligible.length} 单`) : '') +
        btn(
          'send',
          short.length ? `仅下发库存满足的 ${ready.length} 单` : `确认下发 ${ready.length} 单`,
          'primary',
          '',
          ready.length ? '' : 'disabled',
        ),
      'wide',
    );
  }
  function forceDialog() {
    const { eligible, short, unknown } = confirmScope.plan;
    show(
      '确认强制下发',
      `<p>${modeName(confirmScope)} · 即将提交 <b>${eligible.length}</b> 单，其中 <b class="red">库存不足 ${short.length} 单</b>。</p><p class="note critical">缺货赠品可能延迟发货。库存未知 ${unknown.length} 单仍将暂缓，禁发和防重复校验继续生效。</p>`,
      btn('reviewScope', '返回核对') + btn('forceSend', '确认强制下发', 'danger'),
    );
  }
  const lock = (fn) =>
    navigator.locks?.request ? navigator.locks.request(storageKey, fn) : Promise.resolve().then(fn);
  async function submit(force) {
    if (submitting || !confirmScope) return;
    submitting = true;
    try {
      await lock(() => {
        const live = read(),
          { ids, mode, revision, day } = confirmScope;
        if (
          live.revision !== revision ||
          day !== D.day() ||
          (mode === 'selected' && !sameFilters(collect(), filters))
        ) {
          const n =
            mode === 'today'
              ? C.candidates(live).length
              : C.dispatchQuery(live, filters).rows.filter((o) => selected.has(o.id)).length;
          close();
          db = live;
          render();
          confirmScope = null;
          throw Error(`名单、库存或物流状态已变化，原核对 ${ids.length} 单，当前 ${n} 单，请重新确认。`);
        }
        C.start(live, ids, force, Date.now(), { mode, duration: 12000 });
        write(live);
        confirmScope = null;
        selected.clear();
        completed = null;
        close();
        changeTab('running');
      });
    } finally {
      submitting = false;
    }
  }
  function historyTable() {
    return db.history.length
      ? table(
          [
            ['下发任务号', 158],
            ['完成时间', 160],
            ['下发方式', 129],
            ['任务结果', 94],
            ['提交', 65],
            ['成功', 65],
            ['失败', 65],
            ['暂缓', 65],
            ['操作', 100],
          ],
          db.history.map((h, i) => [
            esc(h.id),
            esc(h.time),
            codeLine(modeName(h), h.force ? '含缺货下发' : '按库存下发'),
            !h.failed.length ? tag('全部成功') : h.success ? tag('部分失败') : tag('全部失败'),
            h.ids.length,
            h.success,
            h.failed.length,
            h.short + h.unknown,
            btn('result', '查看结果', 'link', '', `data-index="${i}"`),
          ]),
        )
      : '<div class="empty">暂无已完成任务</div>';
  }
  function history() {
    show('下发记录', historyTable(), btn('close', '关闭'), 'large');
  }
  function resultDialog(r) {
    if (!r) return;
    const fails = new Set(r.failed);
    const details = db.orders
      .filter((o) => r.ids.includes(o.id))
      .sort((a, b) => Number(fails.has(b.id)) - Number(fails.has(a.id)));
    show(
      '下发结果',
      metrics([
        ['下发成功', r.success, 'good'],
        ['下发失败', r.failed.length, 'amber'],
        ['缺货暂缓', r.short],
        ['库存未知暂缓', r.unknown],
      ]) +
        `<p>${esc(r.id)} · ${modeName(r)} · ${esc(r.time)} · ${esc(r.operator || '活动运营')}</p>` +
        (r.failed.length
          ? '<p class="note warn">失败订单已释放库存，请在原物流管理入口处理。</p>'
          : '') +
        table(
          [
            ['物流 ID', 108],
            ['活动名称', 145],
            ['赠品', 126],
            ['处理结果', 105],
            ['失败原因', 215],
          ],
          details.map((o) => [
            esc(o.id),
            esc(o.name),
            esc(o.giftName),
            tag(fails.has(o.id) ? '下发失败' : '已下发'),
            esc(o.error || '—'),
          ]),
        ),
      btn('close', '关闭') +
        (r.success
          ? btn(
              'receipts',
              '查看已下发',
              'primary',
              '',
              `data-task="${esc(r.id)}" data-date="${esc(r.time.slice(0, 10))}"`,
            )
          : ''),
      'wide',
    );
  }
  function renderJob() {
    const b = db.pending;
    $('#jobs').innerHTML =
      (b
        ? `<div class="job-heading row"><h2>${modeName(b)}</h2>${tag('下发中')}<span class="muted">${esc(b.id)}</span></div>
    <div class="job-meta row"><span>操作人　${esc(b.operator || '活动运营')}</span><span>开始时间　${esc(D.time(new Date(b.started ?? b.due - 1250)))}</span><span>${b.force ? '全部下发（含缺货）' : '按库存下发'}</span><span>暂缓 ${b.short + b.unknown} 单</span></div>
    <div id="job-progress"></div><h3>任务明细</h3><div id="job-items"></div>`
        : `<div class="job-empty"><h2>暂无执行中的任务</h2>${btn('ready', '返回可下发', 'link')}</div>`) +
      `<h3>下发记录</h3>${historyTable()}`;
    if (b) refreshProgress();
  }
  function refreshProgress() {
    const b = db.pending,
      { items, success, failed, remaining, done } = C.progress(db, b);
    const percent = Math.floor((100 * done) / items.length),
      numUnknown = items.filter((i) => i.status === '待核实').length;
    const box = $('#job-progress');
    if (box.dataset.progress === String(done + ':' + numUnknown)) return;
    box.dataset.progress = done + ':' + numUnknown;
    box.innerHTML = `<div class="progress-head"><b>已处理 ${done} / ${items.length} 单</b><strong>${percent}%</strong></div><div class="progress-track" role="progressbar" aria-label="任务执行进度" aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100"><div style="width:${percent}%"></div></div><div class="row job-count"><span>成功 <b>${success}</b> 单</span><span>失败 <b>${failed}</b> 单</span><span>剩余 <b>${remaining}</b> 单</span>${numUnknown ? `<span>待核实 ${numUnknown} 单，等待发货商回执</span>` : ''}<span class="muted">更新于 ${D.time().slice(11)}</span></div>`;
    const old = $('#job-items .scroll');
    const top = old?.scrollTop || 0,
      left = old?.scrollLeft || 0;
    $('#job-items').innerHTML = table(
      [
        ['物流 ID', 112],
        ['活动名称', 155],
        ['赠品', 140],
        ['发货商', 98],
        ['处理结果', 110],
        ['回执时间', 160],
        ['失败原因', 150],
      ],
      items.map(({ order: o, status, at }) => [
        esc(o.id),
        esc(o.name),
        esc(o.giftName),
        esc(o.shipper),
        tag(status),
        ['已受理', '下发失败'].includes(status) ? D.time(new Date(at)) : '—',
        status === '下发失败' ? '发货商未受理' : '—',
      ]),
    );
    $('#job-items .scroll').scrollTo(left, top);
  }
  function schedule() {
    clearTimeout(finishTimer);
    const batch = db.pending;
    if (!batch) return;
    if (Date.now() < batch.due) {
      finishTimer = setTimeout(
        () => {
          if (dispatch && tab === 'running') refreshProgress();
          schedule();
        },
        Math.min(400, Math.max(20, batch.due - Date.now() + 1)),
      );
      return;
    }
    finishTimer = setTimeout(
      () =>
        lock(() => {
          const live = read();
          if (live.pending?.id !== batch.id) {
            syncDb(live);
            return;
          }
          const result = C.finish(live);
          if (!result) {
            if (dispatch && tab === 'running') refreshProgress();
            return;
          }
          write(live);
          taskDone(result);
        }).catch((e) => toast(e.message, true)),
      350,
    );
  }
  function taskDone(result) {
    if (dispatch) {
      completed = result;
      if (tab === 'running' && !modal.open) {
        tabFilters.sent = { date: result.time.slice(0, 10) };
        changeTab('sent');
        return;
      }
    }
    render();
  }
  function syncDb(live) {
    const latest = db.pending && live.history.find((h) => h.id === db.pending.id);
    db = live;
    if (latest) taskDone(latest);
    else render();
  }
  function editRule(r = {}) {
    changeRev = db.revision;
    const kind = r.kind || 'activity',
      candidates = masterActivities();
    show(
      (r.id ? '编辑' : '新增') + (black ? '黑名单' : '白名单'),
      `<form id="edit" class="edit" data-id="${esc(r.id || '')}">
      ${
        black
          ? `<label>禁发类型<select name="kind">${Object.entries(C.kinds)
              .map(([k, t]) => opt(k, t, k === kind))
              .join('')}</select></label>`
          : ''
      }
      <label><span>活动代码 <b>*</b></span><input autofocus name="code" list="activities" autocomplete="off" value="${esc(r.code)}" placeholder="搜索活动代码或名称，选择活动" required></label>
      <label><span>活动名称 <b>*</b></span><input name="name" value="${esc(r.name)}" placeholder="选择活动后自动带出" readonly required></label>
      ${
        black
          ? `<label data-field="gift"><span>赠品编号 <b>*</b></span><input name="gift" list="gifts" value="${esc(r.gift)}" placeholder="搜索赠品编号或名称"></label>
      <label data-field="gift">赠品名称<input name="giftName" readonly value="${esc(r.giftName)}" placeholder="选择赠品后自动带出"></label>
      <label data-field="material"><span>物料号 <b>*</b></span><input name="material" list="materials" value="${esc(r.material)}" placeholder="填写或选择物料号"></label>
      ${datalist(
        'materials',
        D.gifts.map((g) => ({ code: g.material, name: g.name })),
      )}`
          : ''
      }
      <label>${black ? '禁发原因' : '备注'}<textarea name="note" maxlength="400" rows="2" placeholder="${black ? '请填写禁发原因' : '请输入备注'}">${esc(r.note)}</textarea></label>
      ${r.review ? `<div class="notice warn">${esc(r.review)}，请核实禁发原因后再启用。</div>` : ''}
      ${r.sourceBy ? `<small>原添加人 ${esc(r.sourceBy)}</small>` : ''}
      <label class="check"><input type="checkbox" name="enabled" ${r.enabled !== false ? 'checked' : ''}>启用这条规则</label>
      <small>${black ? '赠品和物料只在所选活动内禁发，活动禁发作用于整个活动。' : '已启用的活动仍需通过黑名单及固定禁发规则。'}</small></form>`,
      btn('close', '取消') + btn('save', '保存', 'primary'),
    );
    const form = $('#edit'),
      f = form.elements;
    function refreshFields() {
      form
        .querySelectorAll('[data-field]')
        .forEach((el) => (el.hidden = el.dataset.field !== f.kind.value));
    }
    function fill() {
      const ac = candidates.find((a) => C.same(f.code.value, a.code) || C.same(f.code.value, a.name));
      f.name.value = ac?.name || (C.same(r.code, f.code.value) ? r.name || '' : '');
      f.name.readOnly = !!ac;
    }
    f.code.oninput = fill;
    if (r.id) fill();
    if (black) {
      refreshFields();
      f.kind.onchange = refreshFields;
      f.gift.oninput = () => {
        const g = D.gifts.find((x) => C.same(f.gift.value, x.code) || C.same(f.gift.value, x.name));
        f.giftName.value = g?.name || '';
      };
    }
    form.onsubmit = (e) => {
      e.preventDefault();
      $('#dialog [data-op="save"]').click();
    };
  }
  function updateDb(fn) {
    return lock(() => {
      const next = read();
      if (next.revision !== changeRev) {
        close();
        search();
        throw Error('名单或物流状态已更新，请复核后重试。');
      }
      fn(next);
      write(next);
      close();
      render();
    });
  }
  async function saveRule() {
    const form = $('#edit'),
      v = Object.fromEntries(new FormData(form)),
      old = db[view].find((r) => r.id === form.dataset.id);
    const activity = masterActivities().find((a) => C.same(v.code, a.code) || C.same(v.code, a.name));
    const gift = D.gifts.find((g) => C.same(v.gift, g.code) || C.same(v.gift, g.name));
    const now = D.time(),
      r = {
        ...old,
        id: old?.id || newID(),
        code: activity?.code || v.code.trim(),
        name: activity?.name || v.name.trim(),
        enabled: !!v.enabled,
        by: '活动运营',
        created: old?.created || now,
        updated: now,
        note: v.note.trim(),
      };
    if (black)
      Object.assign(r, {
        kind: v.kind,
        gift: v.kind === 'gift' ? gift?.code || v.gift.trim() : '',
        giftName: v.kind === 'gift' ? gift?.name || v.giftName.trim() : '',
        material: v.kind === 'material' ? v.material.trim() : '',
      });
    const error = C.validate(r, db[view]);
    if (error) throw Error(error);
    if (r.review && r.enabled) {
      if (!r.note) throw Error('复核启用前请填写禁发原因。');
      r.review = '';
    }
    if (old?.sample) r.sample = false;
    await updateDb((next) => {
      const idx = next[view].findIndex((x) => x.id === r.id);
      if (idx < 0) {
        next[view].unshift(r);
        page = 1;
      } else next[view][idx] = r;
    });
    toast('已保存，物流筛选规则已更新。');
  }
  function modify(r, remove) {
    if (!remove && r.review) {
      editRule(r);
      $('#edit [name=enabled]').checked = true;
      return;
    }
    changeRev = db.revision;
    const op = remove ? '删除' : r.enabled ? '停用' : '启用';
    const desc = black
      ? C.kinds[r.kind] + (r.gift || r.material ? ' · ' + esc(r.gift || r.material) : '')
      : '活动白名单';
    show(
      `确认${op}${black ? '黑名单' : '白名单'}`,
      `<p>${esc(r.name)}（${esc(r.code)}）</p><p class="muted">${desc}</p><p class="note ${remove ? 'warn' : ''}">${op}后将重新计算待下发范围，已提交的物流单不受影响。</p>`,
      btn('close', '取消') +
        btn(
          remove ? 'doRemove' : 'doToggle',
          '确认' + op,
          remove ? 'danger' : 'primary',
          '',
          `data-id="${esc(r.id)}"`,
        ),
    );
  }
  async function change(id, remove) {
    await updateDb((next) => {
      const row = next[view].find((r) => r.id === id);
      if (!row) throw Error('记录已更新，请重新查询。');
      if (remove) next[view] = next[view].filter((r) => r.id !== id);
      else
        Object.assign(row, { enabled: !row.enabled, by: '活动运营', updated: D.time(), sample: false });
    });
    toast(remove ? '记录已删除' : '启用状态已更新');
  }
  const blackFields = [
    ['kind', '禁发类型'],
    ['code', '活动代码'],
    ['name', '活动名称'],
    ['gift', '赠品编号'],
    ['giftName', '赠品名称'],
    ['material', '物料号'],
    ['note', '禁发原因'],
    ['enabled', '状态'],
  ];
  const auditFields = [
    ['by', '操作人'],
    ['created', '添加时间'],
    ['updated', '更新时间'],
  ];
  function exportData() {
    checkFresh();
    if (dispatch) {
      const details = orders.map((o) => ({
        ...o,
        ...plan.allocations.get(o.id),
        product: productName(o),
        gap: missingParts(o),
      }));
      const items = groups.map((g) => ({
        ...g.orders[0],
        count: g.orders.length,
        qty: g.qty,
        available: stockRange(g),
        product: productName(g.orders[0]),
        gap: g.orders
          .map((o) => (missingParts(o) ? `${o.id} ${missingParts(o)}` : ''))
          .filter(Boolean)
          .join('；'),
        label: [...g.labels].map(([k, v]) => k + ' ' + v + ' 单').join('、'),
        at: queriedAt,
      }));
      return X.download(
        '可下发查询汇总',
        [
          ...productFields,
          ['count', '待下发单数'],
          ['qty', '赠品数量'],
          ['available', '可用库存'],
          ['label', '库存状态'],
          ['product', '产品名称'],
          ['gap', '按单缺口'],
          ['at', '查询时间'],
        ],
        items,
        [
          {
            title: '物流明细',
            columns: [
              ['id', '物流ID'],
              ...productFields,
              ['qty', '数量'],
              ['available', '可用库存'],
              ['label', '库存状态'],
              ['product', '产品名称'],
              ['gap', '物料缺口'],
            ],
            items: details,
          },
        ],
      );
    }
    const fields = black
      ? [...blackFields, ['review', '复核标记'], ['sourceBy', '原添加人'], ...auditFields]
      : [
          ['code', '活动代码'],
          ['name', '活动名称'],
          ['enabled', '状态'],
          ['note', '备注'],
          ...auditFields,
        ];
    return X.download(
      title,
      fields,
      rows.map((r) => ({ ...r, kind: C.kinds[r.kind], enabled: r.enabled ? '启用' : '停用' })),
    );
  }
  const productFields = [
    ['code', '活动代码'],
    ['name', '活动名称'],
    ['batch', '批次号'],
    ['gift', '赠品编号'],
    ['giftName', '赠品名称'],
    ['shipper', '发货商'],
    ['material', '物料号'],
    ['dept', '部门'],
  ];
  function daily() {
    checkFresh();
    if (!orders.length) throw Error('当前查询暂无成功记录。');
    return X.download(
      '已下发导出',
      [
        ['date', '成功日期'],
        ['shipper', '发货商'],
        ['gift', '赠品编号'],
        ['giftName', '赠品名称'],
        ['material', '物料号'],
        ['dept', '部门'],
        ['orders', '物流单数'],
        ['qty', '成功数量'],
      ],
      C.receiptSummary(orders),
      [
        {
          title: '成功明细',
          columns: [
            ['id', '物流ID'],
            ['execution', '任务号'],
            ['sentAt', '成功时间'],
            ...productFields,
            ['qty', '成功数量'],
          ],
          items: orders,
        },
      ],
    );
  }
  function importDialog() {
    changeRev = db.revision;
    importPreview = null;
    show(
      '批量导入黑名单',
      `<p>选择黑名单导入模板或原「不发货活动清单」文件。</p><div class="file"><label for="file">上传 Excel 文件（.xlsx）</label><input type="file" id="file" accept=".xlsx"><small>读取第一张工作表，文件仅在当前浏览器解析。</small></div><p class="muted">模板必填活动代码、活动名称和禁发类型。类型填写“活动禁发”“赠品禁发”或“物料禁发”，后两项还需填写对应的赠品编号或物料号。</p><p class="muted">旧清单按活动禁发处理。缺少备注及历史地址异常的记录默认停用，待复核后再启用。已有规则和文件内重复项将跳过。</p>`,
      btn('template', '下载模板', 'link', 'download') +
        btn('close', '取消') +
        btn('preview', '预览导入', 'primary'),
    );
  }
  async function previewImport() {
    const file = $('#file')?.files[0];
    if (!file) throw Error('请先选择 Excel 文件。');
    const trigger = $('[data-op="preview"]');
    trigger.disabled = true;
    trigger.textContent = '正在解析…';
    let data;
    try {
      data = await X.read(file);
    } catch (e) {
      throw Error(
        /^[\u4e00-\u9fa5]/.test(e.message) ? e.message : '无法读取文件，请检查格式或重新下载模板。',
      );
    } finally {
      trigger.disabled = false;
      trigger.textContent = '预览导入';
    }
    if (!modal.open || !trigger.isConnected || $('#file')?.files[0] !== file) return;
    const legacy = Object.hasOwn(data[0], '唯都不发货活动');
    const replace = legacy ? db.black.filter((r) => r.sample).length : 0;
    const all = C.importRows(
      data,
      db.black.filter((r) => !replace || !r.sample),
    );
    const valid = all.filter((r) => !r.error),
      review = valid.filter((r) => r.rule.review).length;
    importPreview = { valid, replace };
    const body =
      metrics([
        ['文件记录', all.length],
        ['可导入', valid.length, 'good'],
        ['其中待复核', review, 'amber'],
        ['无效或重复', all.length - valid.length],
      ]) +
      `<p class="muted">${esc(file.name)} · 启用 ${valid.filter((x) => x.rule.enabled).length} 条，停用 ${valid.filter((x) => !x.rule.enabled).length} 条</p>` +
      (replace
        ? `<p class="note warn">确认后将替换 ${replace} 条未编辑的脱敏历史样例，保留手工维护的规则。原文件不会修改。</p>`
        : '') +
      `<h3>逐行预览</h3>` +
      table(
        [
          ['行号', 60],
          ['禁发类型', 90],
          ['活动名称 / 代码', 215],
          ['赠品 / 物料', 130],
          ['备注 / 原添加人', 196],
          ['导入结果', 164],
        ],
        all.map(({ line, rule: r, error }) => [
          line,
          esc(C.kinds[r.kind] || '—'),
          codeLine(r.name, r.code),
          esc(r.gift || r.material || '—'),
          codeLine(r.note || '—', r.sourceBy),
          error
            ? `<span class="red">跳过 · ${esc(error)}</span>`
            : r.review
              ? `<span class="tag amber">${esc(r.review)} · 待复核</span>`
              : tag(r.enabled ? '启用' : '停用'),
        ]),
      );
    show(
      '黑名单导入预览',
      body,
      btn('import', '重新选择') +
        btn('close', '取消') +
        btn(
          'commitImport',
          `确认导入 ${valid.length} 条`,
          'primary',
          '',
          valid.length ? '' : 'disabled',
        ),
      'large',
    );
  }
  async function commitImport() {
    if (!importPreview?.valid.length) return;
    const { valid, replace } = importPreview,
      now = D.time();
    await updateDb((next) => {
      if (replace) next.black = next.black.filter((r) => !r.sample);
      next.black.unshift(
        ...valid.map((x) => ({ ...x.rule, id: newID(), by: '活动运营', created: now, updated: now })),
      );
      page = 1;
      filters = {};
      $('#search').reset();
    });
    importPreview = null;
    toast(`已导入 ${valid.length} 条规则，其中 ${valid.filter((x) => x.rule.review).length} 条待复核。`);
  }
  ui.addEventListener('submit', (e) => {
    if (e.target.id === 'search') {
      e.preventDefault();
      search();
    }
  });
  ui.addEventListener('change', (e) => {
    if (e.target.dataset.pick != null) {
      for (const o of pickRows(e.target.dataset.pick))
        if (e.target.checked) selected.add(o.id);
        else selected.delete(o.id);
      syncSelection();
    }
    if (e.target.id === 'size') {
      page = 1;
      size = Number(e.target.value);
      paginate();
    }
  });
  const actions = {
    clear: () => {
      $('#search').reset();
      search();
    },
    'batch-phone': () => batchInput('phone'),
    'batch-logistics': () => batchInput('logistics'),
    'apply-phone': () => applyBatch('phone'),
    'apply-logistics': () => applyBatch('logistics'),
    close,
    prev: () => {
      page--;
      paginate();
    },
    next: () => {
      page++;
      paginate();
    },
    page: (b) => {
      page = Number(b.dataset.page);
      paginate();
    },
    detail: (b) => detail(b.dataset.id),
    tab: (b) => changeTab(b.dataset.tab),
    progress: () => changeTab('running'),
    ready: () => changeTab('ready'),
    receipts: (button) => {
      close();
      const { task, date } = button.dataset;
      if (task) tabFilters.sent = { date, execution: task };
      changeTab('sent', !task);
    },
    lastResult: () => resultDialog(completed),
    selectAll: () => {
      if (selected.size === orders.length) selected.clear();
      else for (const o of orders) selected.add(o.id);
      syncSelection();
    },
    unpick: () => {
      selected.clear();
      syncSelection();
    },
    members: (b) => members(Number(b.dataset.index)),
    expand: expandFields,
    selected: () => dispatchDialog('selected'),
    dispatch: () => dispatchDialog('today'),
    reviewScope,
    force: forceDialog,
    send: () => submit(false),
    forceSend: () => submit(true),
    history,
    result: (b) => resultDialog(db.history[Number(b.dataset.index)]),
    daily,
    export: exportData,
    add: () => editRule(),
    edit: (b, r) => editRule(r),
    save: saveRule,
    toggle: (b, r) => modify(r, false),
    remove: (b, r) => modify(r, true),
    doToggle: (b) => change(b.dataset.id, false),
    doRemove: (b) => change(b.dataset.id, true),
    review: () => {
      $('#search').reset();
      $('#filter-review').value = '待复核';
      search();
    },
    import: importDialog,
    template: () => X.download('黑名单导入模板', blackFields, []),
    preview: previewImport,
    commitImport,
    demoToday: async () => {
      await lock(() => {
        const live = read();
        if (live.pending || live.orders.some((o) => C.availableDay(o) === D.day())) {
          syncDb(live);
          return;
        }
        const sample = D.seed();
        const prefix = D.day().replaceAll('-', '');
        for (const o of sample.orders) o.id = prefix + o.id.slice(-6);
        live.orders.unshift(...sample.orders);
        write(live);
        tabFilters.ready = { date: D.day() };
        selected.clear();
        changeTab('ready');
      });
    },
    restore: () => {
      changeRev = db.revision;
      show(
        '恢复演示数据',
        `<p>将重置本浏览器中的 LSM 名单、库存和下发记录，清除本地导入的数据。其他后台模块不受影响。</p>`,
        btn('close', '取消') + btn('doRestore', '确认恢复', 'danger'),
      );
    },
    doRestore: async () => {
      await updateDb((next) => {
        const revision = next.revision;
        Object.assign(next, D.seed(), { revision });
        if (dispatch) {
          tab = 'ready';
          selected.clear();
          completed = null;
          tabFilters.ready = { date: D.day() };
          tabFilters.sent = { date: D.day() };
          mountSearch();
        } else {
          $('#search').reset();
          filters = {};
        }
        page = 1;
      });
      toast('已恢复初始演示数据。');
    },
  };
  ui.addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-op]');
    if (!b || b.disabled) return;
    const id = b.closest('[data-id]')?.dataset.id;
    try {
      await actions[b.dataset.op](b, id && db[view]?.find((r) => r.id === id));
    } catch (err) {
      toast(err.message, true);
    }
  });
  window.addEventListener('storage', (e) => {
    if (e.key === storageKey && !modal.open) {
      syncDb(read());
    }
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) {
      close();
      syncDb(read());
    }
  });
  modal.addEventListener('close', () => {
    if (!modal.open && read().revision !== db.revision) {
      syncDb(read());
    }
  });
  if (dispatch) {
    mountSearch();
    setInterval(() => {
      if (D.day() === dayKey || modal.open) return;
      for (const f of Object.values(tabFilters)) if (f.date === dayKey) f.date = D.day();
      dayKey = D.day();
      selected.clear();
      mountSearch();
      render();
    }, 30000);
  }
  render();
})();
