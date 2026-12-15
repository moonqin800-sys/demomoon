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
    `<span class="tag ${{ 已下发: 'good', 库存充足: 'good', 启用: 'good', 可下发: 'blue', 下发中: 'blue', 库存不足: 'amber', 下发失败: 'bad', 库存未知: 'amber', 待复核: 'amber' }[t] || ''}">${esc(t)}</span>`;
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
    status: '下发状态',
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
    const areas = [
      ...new Set(
        D.regions.flatMap((r) => {
          const [a, b] = r.split(' / ');
          return [a, `${a} / ${b}`, r];
        }),
      ),
    ].sort();
    const controls = dispatch
      ? ac +
        gift +
        field('batch', '请输入批次号') +
        field('phone', '请输入手机号', null, '批量手机号') +
        field('status', '全部状态', ['可下发', '下发中', '已下发', '下发失败']) +
        field('register', '请输入手机号') +
        field('region', '全部省份 / 城市 / 区县', areas) +
        field('logistics', '请输入物流ID', null, '批量物流ID') +
        field('type', '全部类型', [...new Set(D.activities.map((a) => a.type))])
      : black
        ? ac +
          field('kind', '全部类型', Object.entries(C.kinds)) +
          state +
          gift +
          field('material', '请输入物料号') +
          field('review', '全部标记', ['待复核', '缺少备注', '历史地址异常'])
        : ac + state;
    const foot = `<div class="query-footer">${dispatch ? `<span class="hint">${icon('info')}仅展示通过名单校验的物流，已排除全部 ToC、ToB 订单。</span>` : ''}<button type="submit" class="primary">${icon('search')}查询</button>${btn('clear', '重置', '', 'reset')}</div>`;
    return `<form id="search" class="box"><div class="filters ${view}">${controls}${view === 'white' ? foot : ''}</div>${view !== 'white' ? foot : ''}</form>`;
  }
  ui.innerHTML = `<link rel="stylesheet" href="assets/lsm/style.css?v=20261215-254">
    <nav class="nav-mobile">${Object.entries(pages)
      .map(([k, [v, t]]) => `<a href="?menu=${k}"${v === view ? ' aria-current="page"' : ''}>${t}</a>`)
      .join('')}</nav>
    <div class="heading"><div class="heading-left"><h1>${title}</h1><span class="demo">演示环境</span></div><div class="row">${dispatch ? btn('history', '下发记录', 'link') : ''}${btn('restore', '恢复演示数据', 'link subtle', 'reset')}</div></div>
    ${searchForm()}<div id="banner" aria-live="polite"></div><section class="box data-panel" aria-label="${title}查询结果"><div class="tools" id="tools"></div><div id="data"></div><div class="foot" id="pager"></div></section>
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
    for (const r of [...D.activities, ...db.white, ...db.black]) if (!r.sample) all.set(C.norm(r.code), r);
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
  function ordersTable(slice) {
    const columns = [
      ['物流ID', 100, 'pin'],
      ['活动名称 / 代码', 160],
      ['赠品名称 / 编号', 150],
      ['发货商', 82],
      ['物料号', 96],
      ['数量', 64, 'number'],
      ['可用库存', 88, 'number'],
      ['库存状态', 106],
      ['下发状态', 106],
      ['部门', 164],
      ['批次号', 138],
      ['物料乘数', 90, 'number'],
      ['下发时间', 165],
    ];
    return table(
      columns,
      slice.map((r) => {
        const a = plan.allocations.get(r.id);
        return [
          btn('detail', esc(r.id), 'link record', '', `data-id="${r.id}"`),
          codeLine(r.name, r.code),
          codeLine(r.giftName, r.gift),
          esc(r.shipper),
          esc(r.material),
          r.qty,
          a.available ?? '—',
          tag(a.label),
          tag(r.status),
          esc(r.dept),
          esc(r.batch),
          r.factor,
          esc(r.sentAt || '—'),
        ];
      }),
      'main-table dispatch',
    );
  }
  function paginate() {
    const n = Math.max(1, Math.ceil(rows.length / size));
    page = Math.max(1, Math.min(n, page));
    const slice = rows.slice((page - 1) * size, page * size);
    $('#data').innerHTML = slice.length
      ? dispatch
        ? ordersTable(slice)
        : listTable(slice)
      : `<div class="empty"><h3>暂无符合条件的${dispatch ? '物流单' : '名单记录'}</h3>${btn('clear', '重置查询条件', 'link')}</div>`;
    const nums = [...new Set([1, page - 1, page, page + 1, n])]
      .filter((i) => i > 0 && i <= n)
      .sort((a, b) => a - b);
    $('#pager').innerHTML =
      `<span>共 ${rows.length} 条${dispatch ? ' · 一键下发覆盖本次查询的全部分页' : ''}</span><div class="pg"><select id="size" aria-label="每页条数">${[10, 20, 50, 100].map((v) => opt(v, v + ' 条/页', v === size)).join('')}</select>${btn('prev', '', '', 'left', `aria-label="上一页"${page === 1 ? ' disabled' : ''}`)}${nums.map((v, i) => (v - nums[i - 1] > 1 ? ' … ' : '') + btn('page', v, v === page ? 'current' : '', '', `data-page="${v}"${v === page ? ' aria-current="page"' : ''}`)).join('')}${btn('next', '', '', 'right', `aria-label="下一页"${page === n ? ' disabled' : ''}`)}</div>`;
  }
  function render() {
    rows = C.query(db, view, filters);
    plan = dispatch ? C.allocate(rows, db.stock) : null;
    $('#lists').innerHTML = datalist('activities', masterActivities()) + datalist('gifts', D.gifts);
    const pending = db.pending,
      review = db.black.filter((r) => r.review).length;
    let banner = '';
    if (dispatch && pending)
      banner = `<span class="hint"><span class="busy"></span>正在下发 ${pending.ids.length} 张物流单，完成后将自动更新。</span>`;
    if (black && review)
      banner = `<span class="hint">${icon('info')}${review} 条记录待复核，已停用。可按复核标记筛选，核实后再启用。</span>${btn('review', '查看待复核', 'link')}`;
    $('#banner').innerHTML = banner ? `<div class="banner">${banner}</div>` : '';
    const disabled = rows.length ? '' : 'disabled';
    const ops = dispatch
      ? btn(
          'dispatch',
          '一键下发物流',
          'primary',
          'send',
          pending || !plan.pending.length ? 'disabled' : '',
        ) +
        btn('export', '查询导出', '', 'download', disabled) +
        btn('daily', '当日下发成功导出', '', 'sheet', 'title="按成功日期汇总今天全部下发成功记录"')
      : btn('add', black ? '新增黑名单' : '新增白名单', 'primary', 'plus') +
        (black
          ? btn('import', '批量导入', '', 'upload') + btn('template', '下载模板', '', 'download')
          : '') +
        btn('export', '导出', '', 'download', disabled);
    const stats = dispatch
      ? `<span>待下发 <b>${plan.pending.length}</b> 单</span><span class="warning">库存不足 <b>${plan.short.length}</b> 单</span><span>库存未知 <b>${plan.unknown.length}</b> 单</span>`
      : `<span>已启用 <b>${rows.filter((r) => r.enabled).length}</b> 条</span><span>已停用 <b>${rows.filter((r) => !r.enabled).length}</b> 条</span>`;
    $('#tools').innerHTML = `<div class="row">${ops}</div><div class="statline">${stats}</div>`;
    $('#footerNote').textContent =
      (dispatch
        ? '点击物流ID查看明细。库存按填址先后整单分配。下发仅作模拟。'
        : black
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
    filters = collect();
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
  function checkFresh() {
    if (JSON.stringify(collect()) !== JSON.stringify(filters))
      throw Error('筛选条件已修改，请先点击查询。');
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
    const o = rows.find((x) => x.id === id),
      a = plan.allocations.get(id);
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
  function dispatchDialog() {
    checkFresh();
    if (db.pending || !plan.pending.length) return;
    confirmScope = { revision: db.revision, ids: plan.pending.map((o) => o.id) };
    const { pending, ready, short, unknown, gaps, eligible } = plan;
    const body =
      metrics([
        ['待下发物流单', pending.length],
        ['可整单下发', ready.length, 'good'],
        ['库存不足', short.length, 'amber'],
        ['库存未知', unknown.length, 'amber'],
      ]) +
      `<p><b>本次查询全部 ${Math.ceil(rows.length / size)} 页</b> · ${esc(scope())}</p><p class="muted">共 ${rows.length} 单，待下发 ${pending.length} 单、${C.sum(pending)} 份赠品。已处理的物流单会自动跳过。</p>` +
      (short.length
        ? `<h3>库存不足明细</h3>${table(
            [
              ['物料号', 92],
              ['赠品名称', 181],
              ['部门', 114],
              ['需求数量', 87, 'number'],
              ['可用库存', 87, 'number'],
              ['缺口数量', 87, 'number'],
            ],
            gaps.map((g) => [
              esc(g.material),
              esc(g.names),
              esc(g.dept),
              g.needed,
              g.available,
              `<b class="red">${g.gap}</b>`,
            ]),
          )}<p class="sm-note">按填址时间从早到晚分配，库存不足的整单暂缓，继续分配后续订单。套组按组件合计需求。</p>`
        : '') +
      (unknown.length
        ? `<p class="note warn">${unknown.length} 单库存未知，本次暂缓下发。物流ID ${unknown.map((o) => esc(o.id)).join('、')}</p>`
        : '') +
      (short.length
        ? `<p class="note">按库存可下发 <b>${ready.length}</b> 单。选择全部下发将包含缺货的 ${short.length} 单，共 <b>${eligible.length}</b> 单。</p>`
        : '');
    show(
      '确认一键下发物流',
      body,
      btn('close', '取消') +
        (short.length
          ? btn('force', '全部下发') +
            btn('send', '仅下发库存充足的订单', 'primary', '', ready.length ? '' : 'disabled')
          : btn('send', `确认下发 ${ready.length} 单`, 'primary', '', ready.length ? '' : 'disabled')),
      'wide',
    );
  }
  function forceDialog() {
    show(
      '确认强制下发',
      `<p>即将提交 <b>${plan.eligible.length}</b> 张物流单，其中 <b class="red">${plan.short.length} 单库存不足</b>。</p><p class="note critical">缺货物料可能无法按时发货。库存未知的 ${plan.unknown.length} 单仍将暂缓，禁发与重复下发限制仍然有效。</p>`,
      btn('dispatch', '返回核对') + btn('forceSend', '确认强制下发', 'danger'),
    );
  }
  const lock = (fn) =>
    navigator.locks?.request ? navigator.locks.request(storageKey, fn) : Promise.resolve().then(fn);
  let submitting = false;
  async function submit(force) {
    if (submitting || !confirmScope) return;
    submitting = true;
    try {
      await lock(() => {
        const live = read();
        if (
          live.revision !== confirmScope.revision ||
          JSON.stringify(collect()) !== JSON.stringify(filters)
        ) {
          close();
          search();
          throw Error('名单、库存或物流状态已变化，请重新确认下发。');
        }
        C.start(live, confirmScope.ids, force);
        write(live);
        confirmScope = null;
        close();
        render();
      });
    } finally {
      submitting = false;
    }
  }
  function schedule() {
    clearTimeout(finishTimer);
    if (!db.pending) return;
    const id = db.pending.id;
    finishTimer = setTimeout(
      () =>
        lock(() => {
          const fresh = read(),
            res = C.finish(fresh);
          if (res) write(fresh);
          else db = fresh;
          render();
          if (res?.id === id && dispatch && !modal.open) resultDialog(res);
        }).catch((e) => toast(e.message, true)),
      Math.max(20, db.pending.due - Date.now() + 10),
    );
  }
  function resultDialog(r) {
    show(
      '下发结果',
      metrics([
        ['下发成功', r.success, 'good'],
        ['下发失败', r.failed.length, 'amber'],
        ['缺货暂缓', r.short],
        ['库存未知暂缓', r.unknown],
      ]) +
        `<p>${esc(r.time)} · ${r.force ? '全部下发' : '按库存下发'} · ${r.ids.length} 单</p>` +
        (r.failed.length
          ? `<p class="note warn">发货商未受理，请在原物流管理入口处理。物流ID ${r.failed.map(esc).join('、')}</p>`
          : '') +
        `<details class="log"><summary>查看本批次物流ID</summary>${r.ids.map(esc).join('、')}</details>`,
      btn('close', '完成', 'primary'),
      'wide',
    );
  }
  function history() {
    show(
      '下发记录',
      db.history.length
        ? table(
            [
              ['下发时间', 162],
              ['下发方式', 114],
              ['成功', 64],
              ['失败', 64],
              ['暂缓', 64],
              ['操作', 90],
            ],
            db.history.map((h, i) => [
              esc(h.time),
              h.force ? '全部下发' : '按库存下发',
              h.success,
              h.failed.length,
              h.short + h.unknown,
              btn('result', '查看结果', 'link', '', `data-index="${i}"`),
            ]),
          )
        : '<div class="empty">暂无下发记录，完成一键下发后可在这里查看结果。</div>',
      btn('close', '关闭'),
      'wide',
    );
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
      else Object.assign(row, { enabled: !row.enabled, by: '活动运营', updated: D.time(), sample: false });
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
      const fields = [
        ['id', '物流ID'],
        ['code', '活动代码'],
        ['name', '活动名称'],
        ['batch', '批次号'],
        ['gift', '赠品编号'],
        ['giftName', '赠品名称'],
        ['shipper', '发货商'],
        ['material', '物料号'],
        ['factor', '物料乘数'],
        ['qty', '数量'],
        ['dept', '部门'],
        ['available', '可用库存'],
        ['label', '库存状态'],
        ['status', '下发状态'],
        ['sentAt', '下发时间'],
      ];
      return X.download(
        '一键下发物流明细',
        fields,
        rows.map((o) => ({ ...o, ...plan.allocations.get(o.id) })),
      );
    }
    const fields = black
      ? [...blackFields, ['review', '复核标记'], ['sourceBy', '原添加人'], ...auditFields]
      : [['code', '活动代码'], ['name', '活动名称'], ['enabled', '状态'], ['note', '备注'], ...auditFields];
    return X.download(
      title,
      fields,
      rows.map((r) => ({ ...r, kind: C.kinds[r.kind], enabled: r.enabled ? '启用' : '停用' })),
    );
  }
  function daily() {
    const items = C.summary(read());
    if (!items.length) throw Error('今天暂无下发成功的物流单。');
    return X.download(
      '当日下发成功汇总',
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
      items,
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
        btn('commitImport', `确认导入 ${valid.length} 条`, 'primary', '', valid.length ? '' : 'disabled'),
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
  $('#search').onsubmit = (e) => {
    e.preventDefault();
    search();
  };
  ui.addEventListener('change', (e) => {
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
    dispatch: dispatchDialog,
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
        $('#search').reset();
        filters = {};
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
      db = read();
      render();
    }
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) {
      close();
      db = read();
      render();
    }
  });
  modal.addEventListener('close', () => {
    if (!modal.open && read().revision !== db.revision) {
      db = read();
      render();
    }
  });
  render();
})();
