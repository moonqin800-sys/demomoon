(() => {
  'use strict';
  const D = Selection,
    $ = (q, root = document) => root.querySelector(q),
    $$ = (q, root = document) => [...root.querySelectorAll(q)];
  const { clone, present, unique, lines, uses, tiers, stats, tasks, editable, locked, log, gap } = D;
  const html = (v) =>
    String(v ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const q = new URLSearchParams(location.search),
    view = q.get('view') || 'list',
    review = view === 'review',
    report = view === 'stock' || view === 'progress',
    isStock = view === 'stock';
  const stockFilters = ['supplier', 'gift', 'brand', 'expanded', 'tier', 'status', 'only', 'activity'];
  const overviewOrigin = isStock && q.has('overview') ? new URLSearchParams(q.get('overview')) : null;
  function route(page, plan, params = {}) {
    const search = new URLSearchParams({ view: page, month: plan?.month || filters.month, v: '314' });
    if (plan) {
      search.set('plan', plan.id);
      if (plan.id === p?.id) {
        for (const key of ['listKeyword', 'listBrand', 'listStatus'])
          if (q.get(key)) search.set(key, q.get(key));
        if (page === 'stock' && overviewOrigin) search.set('overview', overviewOrigin);
      }
    }
    if (archive && plan === p) search.set('version', plan.version);
    for (const [key, value] of Object.entries(params)) if (value) search.set(key, value);
    return 'csm-selection.html?' + search;
  }
  const jump = (page, plan, label, cls = '', params) =>
    `<a class="${cls}" href="${html(route(page, plan, params))}">${label}</a>`;
  const content = $('#content'),
    bar = $('#bar');
  const ic = {
    package: 'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10m-4.5-17.5L16.5 9.5v4',
    truck:
      'M3 17H2V5h13v12H9m6-9h4l3 5v4h-1m-6 0h1M4 17a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0m12 0a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
    circleCheck: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM7.5 12l3 3 6-6',
    info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 7v6m0 3v.3',

    plus: 'M12 5v14M5 12h14',
    down: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
    back: 'm11 5-7 7 7 7M4 12h16',
    x: 'm6 6 12 12M18 6 6 18',
    check: 'm4 12 5 5L20 6',
    next: 'm9 6 6 6-6 6',
    search: 'M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
    grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    table: 'M3 4h18v16H3zM3 10h18M3 15h18M10 10v10',
  };
  const icon = (k) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${ic[k]}"/></svg>`;
  const btn = (act, label, val = '', cls = '', k = '', extra = '') =>
    `<button type="button" data-act="${act}" data-val="${html(val)}" class="${cls}" ${extra}>${k ? icon(k) : ''}${label}</button>`;
  const link = (a, label, v = '', extra = '') => btn(a, label, v, 'link', '', extra);
  const opts = (items, v, first) =>
    (first !== undefined ? `<option value="">${first}</option>` : '') +
    items.map((x) => `<option ${x === v ? 'selected' : ''} value="${html(x)}">${html(x)}</option>`).join('');
  const field = (name, label, v = '', type = 'text', attrs = '') =>
    `<label>${label}<input name="${name}" type="${type}" value="${html(v)}" ${attrs}></label>`;
  const money = (n) =>
    n === null
      ? '—'
      : '¥' + n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const num = (n) => (present(n) && Number.isFinite(+n) ? Number(n).toLocaleString('zh-CN') : '—');
  const photo = (g) => D.image(g)
    ? `<img src="${html(D.image(g))}" alt="${html(g.name)}">`
    : '<span class="missing-photo">缺图</span>';
  const badge = (s) =>
    `<span class="badge ${{ 草稿: 'grey', 确认通过: 'green', 已确认: 'green', 待确认: 'orange', 需再沟通: 'talk' }[s] || 'blue'}">${html(s)}</span>`;
  const table = (headers, rows, empty = '暂无符合条件的记录', cls = '') =>
    `<div class="scroll ${cls}"><table><thead><tr>${headers.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.join('') || `<tr><td colspan="${headers.length}" class="empty">${empty}</td></tr>`}</tbody></table></div>`;
  const formdata = (f) => Object.fromEntries(new FormData(f));
  // In the prototype a named account represents a brand login. The HQ filter is independent.
  let reviewAccount = review ? (q.get('account') || '').trim() : '';
  let toastTimer,
    db,
    p,
    dirty = false,
    memoOnly = false,
    archive = false,
    reportFilter = {},
    progressRows = [],
    focusId = q.get('line'),
    reviewRole = q.get('role') || '',
    reviewState = '待确认',
    reviewActivity = '',
    reviewOrigin = '',
    selectedTask = new Set();
  let filters = {
    month: /^\d{4}-(0[1-9]|1[0-2])$/.test(q.get('month')) ? q.get('month') : '2026-12',
    keyword: '',
    brand: '',
    status: '',
  };
  function toast(t) {
    clearTimeout(toastTimer);
    $('#toast').textContent = t;
    $('#toast').hidden = false;
    toastTimer = setTimeout(() => ($('#toast').hidden = true), 3100);
  }
  function modal(title, body, ok, callback, cls = '') {
    const d = document.createElement('dialog');
    d.className = cls;
    d.setAttribute('aria-label', title);
    d.innerHTML = `<form><div class="dialog-head"><h2>${html(title)}</h2>${btn('close', icon('x'), '', 'flat', '', 'aria-label="关闭"')}</div><div class="dialog-body">${body}</div><div class="error" role="alert"></div>${ok ? `<div class="dialog-foot">${btn('close', '取消')}<button class="primary" type="submit">${ok}</button></div>` : ''}</form>`;
    document.body.append(d);
    const f = $('form', d);
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (!callback) return;
      const b = $('[type=submit]', f);
      b.disabled = true;
      try {
        const result = await callback(formdata(f), f, d);
        if (result !== false) d.close();
      } catch (err) {
        $('.error', d).textContent = err.message;
      } finally {
        b.disabled = false;
      }
    };
    d.onclose = () => d.remove();
    d.showModal();
    return d;
  }
  function confirmAction(title, text, label, cb) {
    return modal(title, `<div class="question">${html(text)}</div>`, label, cb, 'small');
  }
  function store(next) {
    const latest = D.load();
    if (latest && latest.seq !== db.seq) throw Error('数据已在其他页面更新，请刷新后重试。');
    next.seq = db.seq + 1;
    try {
      localStorage.setItem(D.key, D.serialize(next));
      db = next;
      dirty = memoOnly = false;
    } catch {
      throw Error('浏览器本地空间不足，本次更改尚未保存。请减少上传图片的大小。');
    }
  }
  function save(record = p) {
    const next = clone(db);
    const idx = next.plans.findIndex((x) => x.id === record.id);
    if (idx === -1) next.plans.unshift(clone(record));
    else {
      D.stampLineChanges(record, db.plans[idx], record.log[0]?.at);
      next.plans[idx] = clone(record);
    }
    store(next);
  }
  function change(fn, destination) {
    const next = clone(p);
    fn(next);
    save(next);
    p = next;
    if (destination) location.assign(route(destination, p));
    else work();
  }
  function start() {
    db = D.load();
    if (!db) {
      db = D.seed();
      localStorage.setItem(D.key, D.serialize(db));
    }
    if (q.get('plan') === 'sf-demo' && !db.plans.some((a) => a.id === 'sf-demo')) {
      const example = D.sfExample();
      const existing = db.plans.find((a) => a.code === example.code && a.month === example.month);
      if (existing) q.set('plan', existing.id);
      else {
        const next = clone(db);
        next.plans.push(example);
        store(next);
      }
    }
    const active = review ? '品牌方赠品确认' : '活动选品';
    const a = $$('.menu-link').find((x) => x.textContent === active);
    a.classList.add('active');
    a.setAttribute('aria-current', 'page');
    $$('.menu-group').forEach((g) => (g.open = g.contains(a)));
    const title = report ? `${isStock ? '选品明细' : '确认进度'} · ${active}` : active;
    document.title = title + ' · CSM管理后台';
    const accountControl = review
      ? '<label class="review-account">品牌方账号（演示）<select id="supplierAccount" aria-label="品牌方账号（演示）"></select></label>'
      : `<div class="who" title="${html(D.operator.department)}"><span class="demo">本地演示</span><i>业</i>${html(D.operator.name)}</div>`;
    bar.innerHTML = `<div class="trail">系统首页 <em>/</em> CSM管理后台 <em>/</em> <b>${active}</b></div>${accountControl}`;
    if (report) return openReport();
    // Old bookmarks should never trigger a download on page load.
    if (view === 'export') {
      const plan = db.plans.find((a) => a.id === q.get('plan'));
      return location.replace(route(plan ? 'stock' : 'list', plan));
    }
    if (review) {
      $('#supplierAccount').onchange = (event) => {
        reviewAccount = event.target.value;
        reviewRole = '';
        filters.brand = '';
        reviewActivity = '';
        filters.keyword = $('#filters').elements.keyword.value.trim();
        const origin = db.plans.find((plan) => plan.id === reviewOrigin);
        // Drop the previous deep-linked task so refresh cannot reopen it under another account.
        history.replaceState(null, '', route('review', origin, { account: reviewAccount }));
        reviews();
      };
      reviewOrigin = q.get('plan') || '';
      if (!reviewAccount) filters.brand = q.get('brand') || '';
      const target = db.plans.find((a) => a.id === reviewOrigin);
      if (target) {
        filters.month = target.month;
        reviewActivity = activityLabel(target);
        const line = target.lines[focusId];
        if (line && D.checkStatus(target, line, reviewRole || 'brand') === '需再沟通') reviewState = '需再沟通';
      }
      if (q.get('open') === 'first' && target?.status !== '确认中') reviewState = '';
      reviews();
      if (focusId && reviewOrigin) {
        const row = $$('[data-review-line]').find((el) => el.dataset.plan === reviewOrigin && el.dataset.reviewLine === focusId &&
          (!q.get('role') || el.dataset.role === q.get('role')));
        if (row) $('[data-act=reviewOne]', row).click();
        else toast('该笔任务已处理或已变更，请查看最新确认状态');
      } else if (q.get('open') === 'first') {
        const row = $$('[data-review-line]').find((el) => !reviewOrigin || el.dataset.plan === reviewOrigin);
        if (row) $('[data-act=reviewOne]', row).click();
      }
      return;
    }
    const id = q.get('plan'),
      code = q.get('activity');
    const initial = db.plans.find(
      (x) => x.id === id || (code && x.code === code && x.month === filters.month),
    );
    if (initial) {
      if (view === 'list' && id && initial.status !== '草稿') return location.replace(route('progress', initial));
      openPlan(initial.id);
      return;
    }
    filters.keyword = q.get('keyword') || '';
    filters.brand = q.get('brand') || '';
    filters.status = D.statuses.includes(q.get('status')) ? q.get('status') : '';
    list();
    if (code) newPlan(code);
  }
  function sfProgress(a) {
    const rows = lines(a).filter(D.needsSF);
    return { total: rows.length, done: rows.filter((l) => l.checks.sf?.ok).length };
  }
  function progress(a) {
    const sf = sfProgress(a);

    const t = D.brandProgress(a),
      ok = t.filter((x) => x.approved).length;
    return !t.length || a.status === '草稿'
      ? '<span class="muted">未提交</span>'
      : `<div class="progress"><progress class="${ok === t.length ? 'complete' : ''}" max="${t.length}" value="${ok}"></progress>品牌 ${ok}/${t.length}</div>${sf.total ? `<small>发货方 ${sf.done}/${sf.total}</small>` : ''}`;
  }
  function head(title, desc, buttons = '') {
    return `<div class="heading"><div><h1>${html(title)}</h1><p>${desc}</p></div><div class="actions">${buttons}</div></div>`;
  }
  // These are three views of the activity selection page, above the per-activity editor.
  function selectionTabs() {
    const current = report ? view : 'list';
    const f = report ? reportFilter : filters;
    const activity = report ? f.activity : f.keyword;
    const tabs = [['list', '活动选品'], ['stock', '选品明细'], ['progress', '确认进度']];
    return tabs.map(([page, label]) => {
      if (current === page) return `<h1 class="active" aria-current="page">${label}</h1>`;
      const params = page === 'list'
        ? { keyword: activity, brand: f.brand, status: f.status }
        : { activity, brand: f.brand, supplier: f.supplier, gift: f.gift, tier: page === 'stock' && f.tier, status: page === 'stock' && f.status };
      return jump(page, page === 'list' ? null : p, label, '', params);
    }).join('');
  }
  function selectionHead(desc, buttons = '') {
    return `<div class="selection-head"><div class="row"><nav class="selection-tabs" aria-label="活动选品页签">${selectionTabs()}</nav>${buttons ? `<div class="actions">${buttons}</div>` : ''}</div><p>${desc}</p></div>`;
  }
  function list() {
    p = null;
    archive = false;
    dirty = false;
    document.body.classList.remove('editing');
    const f = filters;
    content.innerHTML =
      selectionHead(
        '选择活动和月份，按购买听数添加赠品，核对含税价格并填写预估量。',
        btn('new', '新增选品', '', 'primary', 'plus'),
      ) +
      `<section class="box"><form class="filters" id="filters">${field('month', '选品月份', f.month, 'month', 'required')}${field('keyword', '活动名称 / 代码', f.keyword, 'search', 'placeholder="输入名称或活动代码"')}<label>产品品牌<select name="brand">${opts(unique([...D.products, ...db.plans.map((x) => x.brand)]), f.brand, '全部品牌')}</select></label><label>确认状态<select name="status">${opts(D.statuses, f.status, '全部状态')}</select></label><div class="actions report-buttons">
        <button class="primary" type="submit">查询</button>${btn('reset', '重置')}
        ${btn('excelQuery', '导出查询资料', '', 'outline', 'down', 'title="下载当前查询中确认通过活动的备货汇总 Excel 和产品图片（ZIP）"')}
      </div></form></section><section class="box" id="list"></section>`;
    const form = $('#filters');
    form.onsubmit = (e) => {
      e.preventDefault();
      filters = formdata(form);
      showList();
    };
    form.onchange = (e) => {
      // The keyword input already refreshed the list. Repainting it on blur drops the first click.
      if (e.target === form.keyword) return;
      if (form.month.value) {
        filters = formdata(form);
        showList();
      }
    };
    form.keyword.oninput = () => {
      filters.keyword = form.keyword.value;
      showList();
    };
    showList();
  }
  function monthly() {
    return db.plans.filter((a) => a.month === filters.month);
  }
  const timeHeaders = ['创建时间', '更新时间'];
  const { validTime } = D;
  function timeCells(values) {
    return values.map((at, i) => {
      const [date, clock] = validTime(at) ? at.split(' ') : [];
      const value = date ? `<time datetime="${date}T${clock}+08:00">${date} <span>${clock}</span></time>` : '—';
      return `<td class="record-time" data-label="${timeHeaders[i]}">${value}</td>`;
    }).join('');
  }
  function selectionTimes(plan) {
    const times = (plan.log || []).map((e) => e.at).filter(validTime);
    return timeCells([times.at(-1), times[0]]);
  }
  function showList() {
    $('.selection-tabs').innerHTML = selectionTabs();
    const f = filters, rows = D.queryPlans(db.plans, f);
    const open = (page, plan, label) => jump(page, plan, label, '', {
      listKeyword: f.keyword, listBrand: f.brand, listStatus: f.status,
    });
    $('#list').innerHTML =
      `<div class="section-title"><h2>${html(f.month.replace('-', ' 年 '))} 月选品清单 <small>${rows.length} 条</small></h2></div>` +
      table(
        ['活动名称 / 代码', '坎级数量', '赠品款数', '确认进度', '确认状态', ...timeHeaders, '操作'],
        rows.map((a) => {
          const st = stats(lines(a));
          const details = a.status === '草稿' ? '' : open('stock', a, '选品明细');
          const action = D.exportable(a)
            ? link('excel', '导出资料', a.id, 'title="下载本活动的备货汇总（Excel）"')
            : open(a.status === '确认中' ? 'progress' : 'tiers', a, { 草稿: '继续选品', 确认中: '查看进度' }[a.status] || '查看');
          return `<tr><td>${open('tiers', a, html(a.name))}<small>${html(a.code)}</small></td><td>${tiers(a).length}</td><td>${st.kinds}</td><td>${open('progress', a, progress(a))}</td><td>${badge(a.status)}</td>${selectionTimes(a)}<td><div class="actions">${details}${action}</div></td></tr>`;
        }),
        '该月暂无匹配的方案，可新增选品。',
      ) +
      '<div class="bottomnote">品牌方确认按家数统计。同款赠品在不同坎级分别填写数量，按明细逐笔确认。</div>';
  }
  function loadPlan(id) {
    const current = db.plans.find((x) => x.id === id);
    const version = q.get('version');
    archive = !!version && current?.version !== +version;
    p = clone(archive ? current?.history.find((x) => x.version === +version) : current);
    if (!p) return false;
    filters.month = p.month;
    dirty = false;
    if (!archive) {
      D.prepareTiers(p);
      D.prefillDraft(p);
    }
    return true;
  }
  function openPlan(id) {
    if (!loadPlan(id)) return list();
    work();
    window.scrollTo(0, 0);
  }
  function newPlan(code = '') {
    const aa = D.activities(),
      month = D.nextMonth(),
      selectedCode = code || aa.find((a) =>
        !db.plans.some((x) => x.code === a.code && x.month === month)
      )?.code;
    function monthPlans({ code, month }) {
      if (!month) return {};
      const previous = new Date(month + '-01T00:00:00Z');
      previous.setUTCDate(0);
      const find = (m) => db.plans.find((x) => x.code === code && x.month === m);
      return { existing: find(month), source: find(previous.toISOString().slice(0, 7)) };
    }
    const d = modal(
      '新增选品',
      `<div class="form-grid">
        <label class="full">已有活动<select name="code" required>${aa.map((a) => `<option value="${html(a.code)}" ${a.code === selectedCode ? 'selected' : ''}>${html(a.name)} · ${html(a.code)}</option>`).join('')}</select></label>
        ${field('month', '选品月份', month, 'month', 'required')}
        <div class="full copy-previous">
          <label class="check"><input type="checkbox" name="copyPrevious" aria-describedby="copyHint">复制上个月</label>
          <span id="copyHint" class="muted" aria-live="polite"></span>
        </div>
        <div id="planHint" class="full note" aria-live="polite"></div>
      </div>`,
      '进入选品',
      (v) => {
        const a = aa.find((x) => x.code === v.code);
        const { existing, source } = monthPlans(v);
        if (existing) {
          location.assign(route('tiers', existing));
          return;
        }
        if (v.copyPrevious && !source) throw Error('该活动上个月没有选品记录');
        const r = v.copyPrevious ? D.copyMonth(a, v.month, source) : D.plan(a, v.month);
        log(r, v.copyPrevious ? '复制上月选品' : '新建选品');
        if (v.copyPrevious) D.prefillDraft(r);
        save(r);
        location.assign(route('tiers', r));
      },
    );
    const form = $('form', d);
    const copy = form.elements.copyPrevious;
    const update = (event) => {
      if (event?.target !== copy) copy.checked = false;
      const v = formdata(form),
        a = aa.find((x) => x.code === v.code);
      const { existing, source } = monthPlans(v);
      const unavailable = !v.month ? '请先选择月份'
        : existing ? '当月已有选品'
        : !source ? '该活动上个月没有选品记录' : '';
      copy.disabled = !!unavailable;
      $('#copyHint', d).textContent = unavailable ||
        `${source.month} · ${tiers(source).length} 个坎级 · ${stats(lines(source)).kinds} 款赠品`;
      const hint = existing ? '进入后将直接打开当月选品，已有内容会保留。'
        : copy.checked ? '沿用上月坎级和赠品，价格从赠品库带入。请重新填写预估量并提交确认。'
        : '新建选品默认仅有 3 听礼，可按需新增坎级。';
      $('#planHint', d).textContent = a.brand ? `产品品牌 · ${a.brand}　${hint}` : hint;
    };
    form.onchange = update;
    update();
  }
  const canEdit = () => !!p && !archive && view !== 'progress' && (editable(p) || (isStock && locked(p)));
  const revising = () => canEdit() && (p.status === '确认中' || locked(p));
  const submittedPlan = () => db.plans.find((a) => a.id === p.id);
  function updateDirty() {
    const change = revising() ? D.selectionChange(p, submittedPlan()) : 'draft';
    dirty = !!change;
    memoOnly = change === 'memo';
  }
  const changeLabel = () => memoOnly ? '保存备注' : '保存并提交确认';
  function resubmitting() {
    if (memoOnly) return false;
    if (locked(p)) return true;
    const previous = submittedPlan();
    return dirty && lines(p).some(l => previous.lines[l.id]?.checks.brand?.ok && D.reviewChanged(p, previous, l));
  }
  const currentT = (n) => tiers(p).find((t) => t.n === +n);
  function exportTools() {
    if (archive || !D.exportable(p)) return '';
    const disabled = dirty ? 'disabled' : '';
    return btn('excel', '导出备货汇总', '', 'primary', 'down', disabled);
  }
  function listFilters() {
    return { keyword: q.get('listKeyword'), brand: q.get('listBrand'), status: q.get('listStatus') };
  }
  function planActions() {
    if (archive) return '';
    const back = btn('back', '返回');
    if (revising()) {
      const { brand, supplier, gift } = reportFilter;
      return back + btn('saveChanges', changeLabel(), '', 'primary', '', dirty ? '' : 'disabled') +
        jump('progress', p, '查看确认进度 ' + icon('next'), 'button', { brand, supplier, gift });
    }
    if (canEdit()) return back + btn('save', '保存草稿') + btn('submit', '提交确认', '', 'primary');
    return back;
  }
  const revisionHint = () => memoOnly ? '备注尚未保存，保存后确认进度不变' :
    dirty ? '有未提交的修改' : '仅修改备注无需重新确认';
  function saveHint() {
    let hint = '修改后请保存草稿';
    if (archive) hint = '历史版本仅供查看';
    else if (!canEdit()) hint = '只读';
    else if (revising()) hint = revisionHint();
    else if (dirty) hint = '有未保存的修改';
    else if (p.log[0]?.action === '自动保存草稿') hint = '草稿已自动保存';
    else if (p.log[0]?.action === '保存草稿') hint = '草稿已保存';
    return `<span id="dirty" class="muted">${hint}</span>`;
  }
  function dock() {
    const actions = planActions();
    return `<div class="dock"><div id="totals"></div>${actions ? `<div class="actions">${actions}</div>` : ''}</div>`;
  }
  function work() {
    if (report) return renderReport();
    document.body.classList.add('editing');
    content.innerHTML = `<div class="work-title"><div class="actions">${jump('list', null, icon('back') + ' 选品清单', '', listFilters())}<h1>${html(p.name)}</h1>${badge(p.status)}</div><div class="actions">${exportTools()}</div></div>
      <div class="plan-meta"><span>${html(p.code)} <em>/</em> 选品月份 ${html(p.month)} <em>/</em> ${html(p.brand)}</span>${saveHint()}</div>
      <div id="workspace"></div>${dock()}`;
    showTiers();
    totals();
  }
  function totals() {
    const st = stats(lines(p));
    const estimates = view === 'progress'
      ? `<span>预估 <b>${num(st.qty)}</b> 件</span><span>${st.missing ? '已填金额' : '预估金额'} <b>${money(st.amount)}</b></span>`
      : '';
    $('#totals').innerHTML = `<span>赠品 <b>${st.kinds}</b> 款</span>${estimates}`;
  }
  function mark() {
    updateDirty();
    $('#dirty').textContent = revising() ? revisionHint() : '有未保存的修改';
    const saveChanges = $('[data-act=saveChanges]');
    if (saveChanges) {
      saveChanges.disabled = !dirty;
      saveChanges.textContent = changeLabel();
      for (const button of $$('[data-act=excel]')) button.disabled = dirty;
    }
    totals();
  }
  const filtersHideTiers = () => ['tier', 'supplier', 'gift', 'only'].some((key) => reportFilter[key]) ||
    (reportFilter.status && reportFilter.status !== p.status) || (reportFilter.brand && reportFilter.brand !== p.brand);
  function redraw(revealAdded = false) {
    updateDirty();
    // Newly added tiers and items must stay reachable even under a restrictive search.
    if (revealAdded && isStock && filtersHideTiers())
      return applyReportFilters({});
    work();
  }
  function shipperOptions() {
    const names = unique(['顺丰', ...D.library().map((g) => g.shipper).filter(Boolean)]);
    return `<datalist id="shipper-options">${opts(names)}</datalist>`;
  }
  function showTiers(filteredRows = null, header = '') {
    const edit = canEdit();
    const manage = edit && !locked(p);
    const matches = filteredRows && new Set(filteredRows.map(({l}) => l.id));
    const groups = tiers(p).filter((t) => !matches || t.refs.some((id) => matches.has(id)));
    const addTier = manage ? btn('tierNew', '新增坎级', '', 'dashed', 'plus') : '';
    const workspace = $('#workspace');
    workspace.innerHTML = header +
      (matches && !groups.length ? '<div class="box empty">当前筛选下没有选品明细，请重置筛选。</div>' : '') +
      (edit ? shipperOptions() : '') +
      (groups.length ? addTier : '') +
      groups.map((t) => {
        const tools = manage ? `<div class="actions"><div class="tier-tools">${link('tierEdit', '编辑坎级', t.n)}${link('delTier', '删除', t.n)}</div>
          ${btn('pick', '从赠品库选择', t.n, 'outline', 'plus')}</div>` : '';
        const add = manage ? btn('pick', '添加赠品', t.n, 'tier-add', 'plus', `aria-label="${t.n} 听礼添加赠品"`) : '';
        const rows = t.refs.filter((id) => !matches || matches.has(id)).map((id) => ({plan: p, l: p.lines[id]}));
        return `<section class="box tier" data-tier="${t.n}">
          <div class="row tier-head"><div class="tier-title"><h3>${t.n} 听礼</h3><small>已选 ${t.refs.length} 款</small>${add}</div>${tools}</div>
          ${rows.length ? tierTable(rows, edit, manage ? t : null) : '<div class="tier-placeholder">尚未添加赠品</div>'}</section>`;
      }).join('') + addTier;
    $$('.stock', workspace).forEach((wrap) => bindStock(wrap, edit, () => {
      const summary = $('#rowTotals');
      if (summary) summary.textContent = stockSummary(filteredRows ? filteredRows.map(({l}) => l) : lines(p));
    }));
    focusLine(edit);
  }
  function tierDialog(old) {
    const t = old ? currentT(old) : { refs: [], n: '' };
    return modal(
      old ? '编辑坎级' : '新增坎级',
      field('n', '购买听数', t.n, 'number', 'min="1" max="999" required autofocus placeholder="请输入 1 至 999 的整数"'),
      '保存',
      (v) => {
        if (p.tiers.some((x) => x.n === +v.n && x !== t)) throw Error('该活动已有相同坎级');
        t.n = +v.n;
        if (!old) p.tiers.push(t);
        p.tiers.sort((a, b) => a.n - b.n);
        if (!revising()) for (const id of t.refs) D.clearChanged(p, p.lines[id]);
        redraw(true);
        // A tier is inserted in quantity order, even when added from the other end of the list.
        requestAnimationFrame(() => {
          const section = $(`.tier[data-tier="${t.n}"]`);
          section?.scrollIntoView({ block: 'center' });
          if (section) $('.tier-add', section)?.focus({ preventScroll: true });
        });
      },
      'small',
    );
  }
  const pickerRanges = [['rsp', '零售价格'], ['cost', '采购价格'], ['available', '可用数量']];
  function rangeFields() {
    return pickerRanges.map(([key, text]) => `<div><span>${text}${key === 'available' ? '（件）' : '（元）'}</span>
      <div>${['Min', 'Max'].map((side, i) => `<input type="number" name="${key}${side}" min="0" max="99999999"
        step="${key === 'available' ? 1 : 0.01}" aria-label="${text}${i ? '上限' : '下限'}" placeholder="${i ? '最高' : '最低'}">`).join('<span>至</span>')}</div></div>`).join('');
  }
  function audienceFields(line, plan) {
    const brands = line?.productBrands?.length ? line.productBrands : plan.brand ? [plan.brand] : [];
    const stages = line?.stages?.length ? line.stages : ['全阶段'];
    const group = (name, label, choices, selected) => `<div class="multi-group" role="group" aria-label="${label}">
      <b>${label}</b>${choices.map((v) => `<label><input type="checkbox" name="${name}" value="${html(v)}" ${selected.includes(v) ? 'checked' : ''}><span>${html(v)}</span></label>`).join('')}</div>`;
    return `<div class="audience">
      ${group('productBrands', '美素产品品牌', unique([...D.products, ...brands]), brands)}
      ${group('stages', '阶段', ['全阶段', '孕期', '1段', '2段', '3段', '4段'], stages)}</div>`;
  }
  function bindAudience(dialog) {
    $('.audience', dialog).oninput = ({target}) => {
      if (target.name !== 'stages' || !target.checked) return;
      for (const el of $$('[name=stages]', dialog))
        if ((el.value === '全阶段') !== (target.value === '全阶段')) el.checked = false;
    };
  }
  function audienceValues(form) {
    const values = new FormData(form);
    const productBrands = values.getAll('productBrands'), stages = values.getAll('stages');
    if (!productBrands.length || !stages.length) throw Error('请至少选择一个美素产品品牌和一个阶段');
    return { productBrands, stages };
  }
  function editAudience(l) {
    const d = modal('编辑美素产品品牌和阶段', `<strong>${html(l.gift.name)} · ${html(useText(p, l))}</strong>${audienceFields(l, p)}`,
      '确定', (_, form) => {
        Object.assign(l, audienceValues(form));
        if (!revising()) D.clearChanged(p, l);
        redraw();
      }, 'audience-edit');
    bindAudience(d);
  }
  function picker(t) {
    const lib = D.library().filter((g) => g.status === '有效'),
      chosen = new Set(),
      used = t.refs.map((x) => p.lines[x].gift.id);
    let grid = true;
    const d = modal(
      `${t.n} 听礼`,
      `<section class="picker-scope" aria-labelledby="scope-title">
        <h3 id="scope-title">选择品牌和阶段</h3>
        <small>可多选，适用于本次加入的赠品</small>
        ${audienceFields(null, p)}
      </section>
      <section class="picker-library" aria-labelledby="library-title">
        <div class="row"><h3 id="library-title">从赠品库选择</h3>
          ${btn('layout', '列表', '', 'link', 'table')}</div>
        <div class="picker-filters">
          <input type="search" aria-label="搜索赠品" placeholder="赠品名称、物料号、型号、历史编码" name="search">
          <select name="supplier" aria-label="赠品品牌方">${opts(unique(lib.map((g) => g.supplier)), '', '全部赠品品牌方')}</select>
          <select name="productType" aria-label="产品类型">${opts(unique(lib.map(D.productType)), '', '全部产品类型')}</select>
        </div>
        <div class="picker-ranges">${rangeFields()}</div><div id="rangeError" role="alert"></div>
        <div class="row picker-info"><span id="matches"></span><span id="chosen" role="status"></span></div>
        <div id="choices"></div>
      </section>`,
      '加入当前坎级',
      async () => {
        if ($('#rangeError', d).textContent) throw Error('请先调整筛选范围');
        if (!chosen.size) throw Error('请先选择赠品');
        const audience = audienceValues(f);
        const current = D.library();
        if (
          [...chosen].some(
            (id) =>
              !current.some(
                (g) =>
                  g.id === id && g.status === '有效' && g.updated === lib.find((x) => x.id === id)?.updated,
              ),
          )
        )
          throw Error('所选赠品资料已变更，请关闭赠品库后重新选择');
        const gifts = [...chosen].map((id) => clone(current.find((g) => g.id === id)));
        for (const g of gifts) {
          const resize = async (src) => {
            if (!src || src.length <= 50000) return src;
            const im = new Image();
            im.src = src;
            await im.decode();
            const scale = Math.min(1, 440 / Math.max(im.width, im.height)),
              c = document.createElement('canvas');
            c.width = Math.max(1, Math.round(im.width * scale));
            c.height = Math.max(1, Math.round(im.height * scale));
            const ctx = c.getContext('2d');
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, c.width, c.height);
            ctx.drawImage(im, 0, 0, c.width, c.height);
            return c.toDataURL('image/jpeg', 0.86);
          };
          if (g.image) g.image = await resize(g.image);
          if (g.extraImages) g.extraImages = await Promise.all(g.extraImages.map(resize));
        }
        if (!d.open) return false;
        D.selectGifts(p, t, gifts, audience);
        redraw(true);
        requestAnimationFrame(() => {
          const first = $(`.tier[data-tier="${t.n}"] tr[data-line]`);
          first?.scrollIntoView({ block: 'nearest' });
        });
        toast(
          `${t.n} 听礼已加入 ${gifts.length} 款赠品，请在明细表填写预估量并核对资料`,
        );
      },
      'drawer',
    );
    const f = $('form', d),
      wrap = $('#choices', d);
    bindAudience(d);
    const updateCount = () => { $('#chosen', d).textContent = `已选择 ${chosen.size} 款`; };
    const render = () => {
      const v = formdata(f);
      const bad = pickerRanges.find(([key]) => v[key + 'Min'] && v[key + 'Max'] && +v[key + 'Min'] > +v[key + 'Max']);
      $('#rangeError', d).textContent = bad ? bad[1] + '下限不能高于上限' : '';
      const results = lib.filter(
          (g) =>
            pickerRanges.every(([key]) => {
              const min = v[key + 'Min'], max = v[key + 'Max'];
              if (!min && !max) return true;
              return present(g[key]) && (!min || +g[key] >= +min) && (!max || +g[key] <= +max);
            }) &&
            (!v.productType || v.productType === D.productType(g)) &&
            (!v.supplier || v.supplier === g.supplier) &&
            [g.name, D.legacyGiftCode(g), g.model, g.supplierCode, g.shipperCode]
              .join(' ')
              .toLowerCase()
              .includes(v.search.trim().toLowerCase()),
        );
      $('#matches', d).textContent = `共 ${results.length} 款 · 点击图片可查看详情`;
      updateCount();
      wrap.className = grid ? 'choices grid' : 'choices rows';
      wrap.innerHTML =
        results
          .map((g) => {
            const disabled = used.includes(g.id) ? '已在本坎级' : '';
            return `<div class="choice ${chosen.has(g.id) ? 'chosen' : ''} ${disabled ? 'disabled' : ''}"><button class="preview" type="button" data-gift="${html(g.id)}">${photo(g)}${D.images(g).length > 1 ? `<span class="gift-img-count">${D.images(g).length} 张</span>` : ''}</button><label><input type="checkbox" value="${html(g.id)}" ${disabled ? 'disabled' : ''} ${chosen.has(g.id) ? 'checked' : ''}><span><strong>${html(g.name)}</strong><small>${html(g.supplier)} · ${html(g.shipperCode || '—')}</small><small>${html(D.productType(g))} · ${html(g.model)}</small>
              <small>零售 ${present(g.rsp) ? money(+g.rsp) : '—'} · 采购 ${present(g.cost) ? money(+g.cost) : '—'}</small>
              <small>可用 ${present(g.available) ? num(g.available) + ' 件' : '—'}</small>${disabled ? badge(disabled) : ''}</span></label></div>`;
          })
          .join('') || '<div class="empty">未找到赠品，请更换关键词或筛选条件。</div>';
    };
    f.oninput = (e) => {
      if (e.target.closest('.audience')) return;
      if (e.target.matches('#choices input[type=checkbox]')) {
        if (e.target.checked) chosen.add(e.target.value);
        else chosen.delete(e.target.value);
        // Keep the focused checkbox and scroll position when selecting multiple gifts.
        e.target.closest('.choice').classList.toggle('chosen', e.target.checked);
        updateCount();
        return;
      }
      render();
      wrap.scrollTop = 0;
    };
    $('button[data-act=layout]', d).onclick = (e) => {
      grid = !grid;
      e.currentTarget.innerHTML = grid ? icon('table') + '列表' : icon('grid') + '图片';
      render();
    };
    wrap.onclick = (e) => {
      const b = e.target.closest('[data-gift]');
      if (b) detail(lib.find((g) => g.id === b.dataset.gift));
    };
    render();
  }
  function productFacts(g) {
    return [
      ['品牌方', g.supplier],
      ...(g.age ? [['适用年龄段', g.age]] : []),
      ...(g.weight ? [['毛重（kg）', g.weight]] : []),
      ...(g.size ? [['包装尺寸（cm）', g.size]] : []),
      ...(g.qa ? [['是否过 QA', g.qa]] : []),
      ...(g.remark ? [['赠品说明', g.remark]] : []),
      ...(g.service ? [['售后电话', g.service]] : []),
      ...(g.catalog ? [['Catalog', g.catalog]] : []),
      ...(g.direct ? [['是否一件代发', g.direct]] : []),
      ...(g.supplierCode ? [['供应商物料号', g.supplierCode]] : []),
    ];
  }
  function shippingFacts(g, l) {
    return [
      ['发货商', l ? l.shipper : g.shipper],
      ['发货物料号', l ? l.material : g.direct === '否' ? '' : g.shipperCode],
      ...(l ? [['物料号归属', D.ownerName(l)]] : []),
    ];
  }
  function selectionFacts(l) {
    return [
      ['美素产品品牌', l.productBrands?.join('、') || '—'],
      ['阶段', l.stages?.join('、') || '—'],
      ['采购价（含税）', present(l.cost) ? money(+l.cost) : '—'],
      ['零售价（含税）', present(l.rsp) ? money(+l.rsp) : '—'],
      ['可用量', num(l.available)],
      ['预估数量', num(l.qty)],
    ];
  }
  function detail(g, l, plan = p) {
    modal(
      '赠品详情',
      `<div class="detail">${D.image(g) ? GiftGallery.strip(g) : photo(g)}<h2>${html(g.name)}</h2><p>${html(g.shipperCode || '—')} · ${html(g.model)} · ${html(D.productType(g))}</p>${facts(
        [
          ...productFacts(g),
          ...(!l && present(g.available) ? [['可用数量', num(g.available) + ' 件']] : []),
          ...(!l && present(g.rsp) ? [['零售价（含税）', money(+g.rsp)]] : []),
          ...(!l && present(g.cost) ? [['采购价（含税）', money(+g.cost)]] : []),
          ...shippingFacts(g, l),
          ...(l
            ? [
                ['对应坎级', useText(plan, l)],
                ...selectionFacts(l),
                ...(l.discussion ? [['品牌方沟通内容', l.discussion.remark]] : []),
                ...(D.needsSF(l) && l.sfDiscussion ? [['顺丰沟通内容', l.sfDiscussion.remark]] : []),
              ]
            : []),
        ],
      )}</div>`,
      null,
      null,
      'small',
    );
  }
  function facts(entries) {
    return `<dl>${entries.map(([k, v]) => `<dt>${k}</dt><dd>${html(present(v) ? v : '—')}</dd>`).join('')}</dl>`;
  }
  function useText(a, l) {
    return uses(a, l.id)
      .map(({ t }) => t.n + ' 听礼')
      .join('、');
  }
  const brandValues = ['cost', 'rsp', 'available'];
  function cell(l, k, label, edit) {
    if (brandValues.includes(k)) {
      const value = !present(l[k]) ? '待品牌方补充' : k === 'available' ? num(l[k]) : money(+l[k]);
      return `<span class="brand-value" data-value="${k}">${value}</span>`;
    }
    return edit
      ? `<input data-field="${k}" aria-label="${html(l.gift.name + ' ' + label)}" ${k === 'qty' ? 'inputmode="numeric" class="digits"' : ''} maxlength="${k === 'memo' ? 100 : k === 'alias' ? 48 : 36}" value="${html(l[k])}" placeholder="${k === 'memo' ? '备注（选填）' : k === 'shipper' || k === 'material' ? label : '必填'}" ${k === 'shipper' ? 'list="shipper-options"' : ''}>`
      : html(present(l[k]) ? l[k] : '—');
  }
  // Only the single draft detail view resolves material ownership before submission.
  function ownerField(l) {
    if (l.gift.supplier === D.sfAccount) return '';
    return `<label class="material-confirm">物料号确认方
      <select data-field="materialOwner" aria-label="${html(l.gift.name)} 物料号归属" required>
        <option value="">请选择</option>
        <option value="brand" ${l.materialOwner === 'brand' ? 'selected' : ''}>品牌方</option>
        <option value="sf" ${D.needsSF(l) ? 'selected' : ''}>顺丰</option>
      </select></label>`;
  }
  // Show blocking errors at the input and keep supply warnings separate from validation.
  function updateStockFeedback(tr, l, edit) {
    const errors = D.issueFields(l);
    const messages = [];
    if (edit) {
      for (const el of $$('[data-field]', tr)) {
        const key = el.dataset.field;
        if (!errors[key]) {
          el.removeAttribute('aria-invalid');
          el.removeAttribute('title');
          continue;
        }
        el.setAttribute('aria-invalid', 'true');
        el.title = present(l[key]) ? `请检查${errors[key]}格式` : `请补全${errors[key]}`;
      }
      if (errors.image) messages.push('缺少主图');
      const missing = brandValues.filter((key) => errors[key]).map((key) => errors[key]);
      if (missing.length) messages.push('请品牌方在赠品库补全' + missing.join('、') + '后刷新');
    } else if (Object.keys(errors).length) {
      messages.push('请检查' + Object.values(errors).join('、'));
    }
    const note = $('.stock-note', tr);
    const warning = !errors.qty && !present(l.available) && !l.checks.brand?.ok ? '可用量待确认' : '';
    const diff = D.supplyBalance(l);
    const shortage = $('.shortage-note', tr);
    shortage.textContent = diff < 0 && document.activeElement !== $('[data-field=qty]', tr)
      ? `差额 ${num(diff)} 件` : '';
    note.className = 'stock-note ' + (messages.length ? 'bad' : 'warn');
    const text = messages.join('、') || warning;
    // Reuse the activity link so the exact line and the return filters stay in sync.
    const target = isStock && !p && messages.length && $('.activity-cell a', tr);
    if (target) {
      const action = target.cloneNode(false);
      action.textContent = text;
      action.title = '进入选品明细，定位待补字段';
      action.setAttribute('aria-label', `编辑${l.gift.name}，${text}`);
      note.replaceChildren(action);
    } else {
      note.textContent = text;
    }
  }
  function openReport() {
    const id = q.get('plan') || monthly().find((a) => a.code === q.get('activity'))?.id;
    if (id && !loadPlan(id)) {
      content.innerHTML = selectionHead('未找到该活动或版本。') + `<div class="box empty">${jump(view, null, '返回当前月份')}</div>`;
      return;
    }
    reportFilter = {};
    const keys = isStock ? stockFilters : ['supplier', 'gift', 'brand', 'expanded', 'brandStatus', 'materialStatus', 'activity'];
    for (const key of keys) if (q.get(key) && (!id || key !== 'activity')) reportFilter[key] = q.get(key);
    if (!D.statuses.includes(reportFilter.status)) delete reportFilter.status;
    for (const key of ['brandStatus', 'materialStatus']) {
      if (![...D.taskStatuses, '未提交', '随品牌方确认', '待选择归属'].includes(reportFilter[key])) delete reportFilter[key];
    }
    renderReport();
  }
  function applyReportFilters(values) {
    reportFilter = values;
    const url = route(view, p, values);
    window.history.replaceState(null, '', url);
    for (const key of [...q.keys()]) q.delete(key);
    new URLSearchParams(location.search).forEach((value, key) => q.set(key, value));
    renderReport();
  }
  const activityLabel = (plan) => `${plan.name} · ${plan.code}`;
  function reportFilters() {
    const f = reportFilter,
      plans = monthly(),
      choices = p ? [p] : plans,
      levels = unique(choices.flatMap((a) => tiers(a).map((t) => t.n))).sort((a, b) => a - b),
      statuses = [...D.taskStatuses, '未提交'],
      advanced = ['brand', 'tier', 'status', 'only', 'brandStatus', 'materialStatus'].filter((k) => f[k]).length,
      expanded = !!f.expanded || !!advanced;
    const select = (name, label, items, all = '全部') =>
      `<label>${label}<select name="${name}">${opts(items, f[name], all)}</select></label>`;
    return `<form class="box report-filters" id="reportFilters" autocomplete="off">
      <div class="report-grid">
        ${field('month', '选品月份', filters.month, 'month', 'required')}
        ${field('activity', '活动名称 / 代码', p ? activityLabel(p) : f.activity, 'search', 'list="activities" placeholder="全部活动"')}
        <datalist id="activities">${opts(plans.map(activityLabel))}</datalist>
        ${select('supplier', '赠品品牌方', unique(choices.flatMap((plan) => lines(plan).map((l) => l.gift.supplier))), '全部品牌方')}
        ${field('gift', '赠品名称 / 物料号', f.gift, 'search', 'placeholder="输入名称、物料号或历史编码"')}
        <div class="actions report-buttons"><button class="primary" type="submit">查询</button><button type="button" id="resetReport">重置</button>
          <button type="button" id="expandReport" class="link" aria-controls="moreFilters" aria-expanded="${expanded}"><span>${expanded ? '收起' : '展开'}筛选</span>${advanced ? ` (${advanced})` : ''}${icon('next')}</button></div>
      </div>
      <div id="moreFilters" class="report-grid" ${expanded ? '' : 'hidden'}>
        ${select('brand', '产品品牌', unique(plans.map((a) => a.brand)), '全部品牌')}
        ${isStock ? `<label>对应坎级<select name="tier"  id="tier-filter"><option value="">全部坎级</option>${levels.map((n) => `<option value="${n}" ${n === +f.tier ? 'selected' : ''}>${n} 听礼</option>`).join('')}</select></label>` : ''}
        ${isStock ? select('status', '确认状态', D.statuses, '全部状态') + `<label class="check"><input type="checkbox" name="only" id="only" value="1" ${f.only ? 'checked' : ''}>仅看异常</label>`
          : select('brandStatus', '品牌方确认状态', statuses, '全部状态') + select('materialStatus', '发货方确认状态', [...statuses, '随品牌方确认', '待选择归属'], '全部状态')}
      </div></form>`;
  }
  function bindReportFilters() {
    const form = $('#reportFilters'), more = $('#moreFilters'), toggle = $('#expandReport');
    toggle.onclick = () => {
      more.hidden = !more.hidden;
      toggle.setAttribute('aria-expanded', String(!more.hidden));
      $('span', toggle).textContent = more.hidden ? '展开筛选' : '收起筛选';
    };
    function switchScope(url) {
      // Keep the displayed scope consistent with the table if the user cancels the navigation.
      form.reset();
      navigate(url);
    }
    $('#resetReport').onclick = () => p ? switchScope(route(view)) : applyReportFilters({});
    form.onsubmit = (e) => {
      e.preventDefault();
      const {month, activity, ...values} = formdata(form);
      if (month !== filters.month) return switchScope(route(view, null, { month }));
      const text = activity.trim();
      const exact = monthly().filter((a) => [activityLabel(a), a.name, a.code].some((s) => s.toLowerCase() === text.toLowerCase()));
      const target = exact.length === 1 ? exact[0] : null;
      values.gift = values.gift.trim();
      if (!target && text) values.activity = text;
      if (!more.hidden) values.expanded = '1';
      if ((target?.id || '') !== (p?.id || '')) {
        // A new plan can have different suppliers, tiers and status.
        if (target) {
          if (!lines(target).some((l) => l.gift.supplier === values.supplier)) delete values.supplier;
          if (!tiers(target).some((t) => t.n === +values.tier)) delete values.tier;
          if (target.status !== values.status) delete values.status;
          if (target.brand !== values.brand) delete values.brand;
        }
        return switchScope(route(view, target, values));
      }
      applyReportFilters(values);
    };
    form.onchange = (e) => {
      if (e.target.matches('select, input[type="checkbox"], input[type="month"]') && form.elements.month.value) form.requestSubmit();
    };
    form.elements.activity.oninput = (e) => {
      if (monthly().some((a) => activityLabel(a) === e.target.value)) form.requestSubmit();
    };
  }
  function renderReport() {
    const desc = isStock ? '点击活动名称编辑选品，点击赠品名称查看详情。' : '查看当月各活动的品牌方和发货方确认结果。';
    document.body.classList.toggle('editing', !!p);
    const tools = p ? jump('tiers', p, '返回活动选品', 'button') : '';
    content.innerHTML = selectionHead(p ? `${html(activityLabel(p))} · ${p.month} ${badge(p.status)} ${saveHint()}` : desc, tools) +
      (archive ? `<div class="note amber">正在查看历史版本 V${p.version}，${jump(view, db.plans.find((a) => a.id === p.id), '返回最新版本')}</div>` : reportFilters()) +
      '<div id="workspace"></div>' + (p ? dock() : '');
    if (!archive) bindReportFilters();
    if (isStock) stock();
    else confirmation();
    if (p) totals();
  }
  function overviewCells(plan, l) {
    const origin = new URLSearchParams({ line: l.id });
    for (const key of stockFilters) if (reportFilter[key]) origin.set(key, reportFilter[key]);
    const label = jump('stock', plan, html(plan.name), '', { line: l.id, overview: origin });
    return `<td class="activity-cell">${label}<small>${html(plan.code)}</small>${badge(plan.status)}</td>
      <td class="tier-level">${uses(plan, l.id).map(({t}) => `<span class="line-tier">${html(t.n)} 听礼</span>`).join(' ')}</td>`;
  }
  function reportPlans() {
    if (p) return [p];
    // Mirror single-activity defaults without writing changes to other drafts.
    const live = new Map(D.library().map((g) => [g.id, g]));
    return monthly().map((plan) => {
      if (plan.status !== '草稿' || plan.version !== 1) return plan;
      const draft = clone(plan);
      D.prefillDraft(draft, live);
      return draft;
    });
  }
  function stockSummary(list) {
    const summary = stats(list);
    return `赠品 ${summary.kinds} 款 · 预估 ${num(summary.qty)} 件 · ${summary.missing ? '已填金额' : '预估金额'} ${money(summary.amount)}`;
  }
  function stock() {
    const rows = D.reportRows(reportPlans(), reportFilter);
    const header = `<div class="section-title"><h2>明细列表 <small id="rowTotals">${stockSummary(rows.map(({l}) => l))}</small></h2>
      <div class="actions">${p ? exportTools() : ''}</div></div>`;
    if (!p) {
      // Keep the cross-activity report flat even when filtering to a single status.
      $('#workspace').innerHTML = `<div class="box">${header}${tierTable(rows, false)}</div>`;
      bindStock($('.stock'), false, null, rows);
    } else if (canEdit()) {
      return showTiers(filtersHideTiers() ? rows : null, `<div class="box">${header}</div>`);
    } else {
      readOnlyTiers(rows, header);
    }
    focusLine(false);
  }
  function readOnlyTiers(rows, header, progressCells) {
    // Group filtered lines once, including older records shared by multiple tiers.
    const groups = new Map();
    for (const row of rows) {
      const {plan, l} = row;
      const label = useText(plan, l);
      const key = JSON.stringify([plan.id, label]);
      if (!groups.has(key)) groups.set(key, {plan, label, items: []});
      groups.get(key).items.push(row);
    }
    const sections = [...groups.values()];
    // Grouping by activity and tier changes the order of the ranked results.
    if (progressCells) progressRows = sections.flatMap(({items}) => items);
    const workspace = $('#workspace');
    const empty = progressCells ? '当前筛选下没有确认记录' : '当前筛选下没有选品明细';
    workspace.innerHTML = `<div class="box">${header}${rows.length ? '' : `<div class="empty">${empty}</div>`}</div>` +
      sections.map(({plan, label, items}) => {
        const activity = p ? '' : jump(view, plan, html(activityLabel(plan))) + badge(plan.status);
        const month = progressCells ? `<small>月份 ${html(plan.month)}</small>` : '';
        return `<section class="box tier">
          <div class="tier-title">${activity}<h3>${html(label)}</h3><small>${items.length} 款</small>${month}</div>
          ${tierTable(items, false, null, progressCells)}</section>`;
      }).join('');
    $$('.stock', workspace).forEach((wrap, i) => bindStock(wrap, false, null, sections[i].items));
  }
  function tierActions(t, id) {
    const ref = t.n + '|' + t.refs.indexOf(id);
    return `<td class="col-act"><div class="line-actions">
      ${link('remove', '移除', ref)}</div></td>`;
  }
  function lineAudience(l, edit) {
    const groups = [l.productBrands, l.stages].filter(items => items?.length);
    const label = groups.map(items =>
      `<span class="audience-group">${items.map(item => `<span>${html(item)}</span>`).join('、')}</span>`,
    ).join('');
    return edit ? link('audience', label || '设置品牌与阶段', l.id, 'title="编辑美素产品品牌和阶段"') : label;
  }
  function tierTable(rows, edit, tier, progressCells) {
    const headers = ['赠品信息', '美素赠品名称', '品牌与阶段', '品牌方', '发货信息', '预估量（件）', '单价（含税）', '预估金额', '备注'];
    const overview = isStock && !p;
    if (overview) headers.unshift('活动信息', '对应坎级');
    const checks = overview || (!progressCells && ['确认中', '确认通过'].includes(rows[0]?.plan.status));
    const resolveOwner = isStock && edit;
    const removable = edit && tier;
    if (progressCells || checks) headers.push('品牌方确认', '发货方确认');
    if (!progressCells) headers.push(...timeHeaders);
    if (removable || progressCells) headers.push('操作');
    const layout = overview ? 'monthly-table' : progressCells ? 'tier-table progress-table'
      : 'tier-table detail-table' + (checks ? ' with-checks' : '');
    return table(headers, rows.map(({plan, l}) => {
      const value = (key, label) => cell(l, key, label, edit);
      const textField = (key, label, length, placeholder) => edit
        ? `<textarea rows="1" data-field="${key}" aria-label="${html(l.gift.name + ' ' + label)}" maxlength="${length}" placeholder="${placeholder}">${html(l[key])}</textarea>`
        : value(key, label);
      return `<tr data-line="${html(l.id)}" data-plan="${html(plan.id)}">
        ${overview ? overviewCells(plan, l) : ''}
        <td class="tier-gift"><div class="product">${photo(l.gift)}<div>
          ${link('inspect', html(l.gift.name), l.id)}
          <small class="stock-note"></small>
        </div></div></td>
        <td class="col-alias">${textField('alias', '美素赠品名称', 48, '必填')}</td>
        <td class="line-audience">${lineAudience(l, edit) || '—'}</td>
        <td class="tier-supplier">${html(l.gift.supplier || '—')}${resolveOwner ? ownerField(l) : ''}</td>
        <td class="tier-shipping"><div>
          <label>发货商<span>${value('shipper', '发货商')}</span></label>
          <label>物料号<span>${value('material', '发货物料号')}</span></label>
        </div></td>
        <td class="col-qty">
          ${value('qty', '预估量')}
          <small>可用量 <span class="col-available">${value('available', '可用量')}</span></small>
          <small class="shortage-note warn" role="status"></small>
        </td>
        <td class="tier-prices">
          <div class="col-cost"><span>采购价</span>${value('cost', '采购价（含税）')}</div>
          <div class="col-rsp"><span>零售价</span>${value('rsp', '零售价（含税）')}</div>
        </td>
        <td class="subtotal">${money(D.amount(l))}</td>
        <td class="col-memo">${textField('memo', '备注', 100, '选填')}</td>
        ${checks ? checkColumns(plan, l) : ''}
        ${progressCells ? progressCells(plan, l) : timeCells(D.lineTimes(plan, l))}
        ${removable ? tierActions(tier, l.id) : ''}</tr>`;
    }), '<span>当前筛选下没有选品明细</span>', 'stock tier-fields ' + layout);
  }
  function focusLine(edit) {
    if (!focusId) return;
    const planId = p?.id || q.get('focusPlan');
    const tr = $$('tr[data-line]').find((el) => el.dataset.line === focusId && el.dataset.plan === planId);
    if (tr) {
      tr.classList.add('flash');
      const missing = edit && D.issueFields(p.lines[focusId]);
      const field = edit && $$('[data-field]', tr).find((el) => missing[el.dataset.field]);
      (field || tr).scrollIntoView({ block: 'center', inline: 'nearest' });
      if (field) field.focus({ preventScroll: true });
    }
    focusId = '';
  }
  function bindStock(wrap, edit, onTotals, rows) {
    $$('tr[data-line]', wrap).forEach((tr, index) => {
      const line = rows ? rows[index].l : p.lines[tr.dataset.line];
      updateStockFeedback(tr, line, edit);
    });
    if (!edit) return;
    wrap.addEventListener('focusout', (e) => {
      if (e.target.dataset.field !== 'qty') return;
      const tr = e.target.closest('tr');
      const l = p.lines[tr.dataset.line];
      updateStockFeedback(tr, l, edit);
      const balance = D.supplyBalance(l);
      if (balance < 0) toast(`可用量减预估量为 ${num(balance)} 件，仍可保存并提交确认。`);
    });
    wrap.addEventListener('change', (e) => {
      if (e.target.dataset.field === 'shipper')
        e.target.value = p.lines[e.target.closest('tr').dataset.line].shipper;
    });
    const mutate = (l, k, v) => {
      l[k] = k === 'shipper' && /^(SF|顺丰速运|顺丰快递)$/i.test(v.trim()) ? '顺丰' : v.trim();
      if (!present(l[k])) (l.cleared ??= {})[k] = true;
      else if (l.cleared) delete l.cleared[k];
      if (!revising()) D.clearChanged(p, l);
    };
    wrap.oninput = (e) => {
      const el = e.target;
      if (!el.dataset.field) return;
      const tr = el.closest('tr'),
        l = p.lines[tr.dataset.line];
      mutate(l, el.dataset.field, el.value);
      if (wrap.classList.contains('with-checks')) {
        for (const cell of $$('.progress-check', tr))
          $('div', cell).innerHTML = checkCell(p, l, cell.dataset.column);
      }
      $('.subtotal', tr).textContent = money(D.amount(l));
      updateStockFeedback(tr, l, edit);
      onTotals?.();
      mark();
    };
    wrap.onpaste = (e) => {
      if (e.target.dataset.field && /[\r\n\t]/.test(e.clipboardData.getData('text/plain').trim())) {
        e.preventDefault();
        toast('请一次填写一个单元格');
      }
    };
    wrap.onkeydown = (e) => {
      if (e.key === 'Enter' && e.target.dataset.field) {
        e.preventDefault();
        const nxt = e.target.closest('tr').nextElementSibling;
        const nextField = nxt && $(`[data-field="${e.target.dataset.field}"]`, nxt);
        if (nextField) nextField.focus();
        else e.target.blur();
      }
    };
  }
  function goLine(id) {
    if (isStock) {
      focusId = id;
      applyReportFilters({});
    } else if (report || (!revising() && D.issueFields(p.lines[id]).materialOwner)) {
      // Material ownership is maintained in selection details, outside the tier table.
      navigate(route('stock', p, { line: id }));
    } else {
      focusId = id;
      focusLine(canEdit());
    }
  }
  function checkList() {
    const probs = D.problems(p, revising() ? db.plans.find((a) => a.id === p.id) : null);
    if (!probs.length) return true;
    modal(
      '请先补全选品信息',
      probs
        .map(
          (x) =>
            `<div class="row problem"><span>${html(x.msg)}</span>${link(x.id ? 'problemLine' : 'problemTier', '去处理', x.id || '')}</div>`,
        )
        .join(''),
    );
    return false;
  }
  function checkInfo(plan, l, column) {
    const role = D.checkRole(l, column);
    // A local edit is only sent to the brand on submission.
    const changed = revising() && role && D.reviewChanged(plan, submittedPlan(), l, role);
    const status = changed ? '待提交' : D.checkStatus(plan, l, column);
    const check = !changed && role && (l.checks[role] || l[D.discussionKey(role)]);
    const account = role === 'sf' ? D.sfAccount : l.gift.supplier;
    // A carrier can ship a brand-owned code. Its label must not reroute the review.
    const label = column === 'sf' ? l.shipper?.trim() || '—' : check?.by || account;
    const note = [check?.remark, present(check?.canSupply) ? `可供 ${num(check.canSupply)} 件` : ''].filter(Boolean).join(' · ');
    return { role, changed, status, check, account, label, note };
  }
  function checkCell(plan, l, column) {
    if (isStock && plan.status === '草稿') return '<span class="muted">未提交</span>';
    const { role, changed, status, check, account, label, note } = checkInfo(plan, l, column);
    const pending = status === '待确认';
    const title = role && label !== account ? ` title="物料号由${html(account)}确认"` : '';
    const name = pending && !archive && view === 'progress' && role
      ? jump('review', plan, html(label), 'check-link', { brand: account, role, line: l.id })
      : html(label);
    const result = column === 'sf' || changed || pending || status === '已确认' || status === '需再沟通'
      ? `<div class="${pending ? 'pending' : 'confirmed'}-check"${title}>${badge(status)}<span class="check-name">${name}</span></div>`
      : badge(status);
    return `${result}${note ? `<small>${html(note)}</small>` : ''}${check?.at ? `<small>${html(check.at)}</small>` : ''}`;
  }
  function checkColumns(plan, l) {
    return `<td class="progress-check" data-column="brand"><span class="check-label">品牌方确认</span><div>${checkCell(plan, l, 'brand')}</div></td>
        <td class="progress-check" data-column="sf"><span class="check-label">发货方确认</span><div>${checkCell(plan, l, 'sf')}</div></td>`;
  }
  function confirmation() {
    const rows = D.reportRows(reportPlans(), reportFilter);
    const { brands, brandsDone, material, materialDone } = D.progressSummary(rows);
    function rank({plan, l}) {
      if (D.hasDiscussion(l)) return 0;
      if (plan.status === '草稿') return 3;
      return l.checks.brand?.ok && (!D.needsSF(l) || l.checks.sf?.ok) ? 2 : 1;
    }
    const counter = (name, done, total, unit) => `<div class="progress">${name} <progress max="${total || 1}" value="${done}" class="${done && done === total ? 'complete' : ''}"></progress> <strong>${done} / ${total}</strong> ${unit}</div>`;
    const header = `<div class="section-title"><h2>确认列表</h2><div class="actions">${p ? exportTools() : ''}</div></div>
      <div class="progress-counts">${counter('品牌方已确认', brandsDone, brands, '家')}${counter('发货方已确认', materialDone, material, '项')}
        <small>品牌方按活动分别统计，发货方仅统计需单独确认的明细。草稿不计入进度。</small></div>`;
    const progressCells = (plan, l) => {
      const fix = !archive && editable(plan) && rank({plan, l}) === 0 ? jump('stock', plan, '去修改', '', { line: l.id }) : '';
      return `${checkColumns(plan, l)}
        <td class="progress-actions">${link('inspect', '详情', l.id, 'aria-haspopup="dialog"')}${fix}</td>`;
    };
    readOnlyTiers(rows.sort((a, b) => rank(a) - rank(b)), header, progressCells);
    focusLine(false);
  }
  function progressDecision(plan, l, column) {
    const { role, status, check, label, account, note } = checkInfo(plan, l, column);
    const shared = column === 'sf' && role === 'brand';
    const owner = shared ? `物料号由${html(account)}一并确认`
      : column === 'sf' && role && label !== account ? `物料号由${html(account)}单独确认` : '';
    const time = check?.at || (status === '待确认' ? D.submission(plan, l, role).at : '');
    const timeLabel = status === '待确认' ? '提交' : status === '需再沟通' ? '反馈' : '确认';
    return `<div class="decision-row" data-column="${column}">
      <span>${column === 'brand' ? '品牌方确认' : '发货方确认'}</span>
      <strong>${html(label || '—')}</strong>${badge(status)}
      ${time ? `<time>${timeLabel}于 ${html(time)}</time>` : ''}
      ${owner ? `<small>${owner}</small>` : ''}
      ${note && !shared ? `<p>${html(note)}</p>` : ''}
    </div>`;
  }
  function progressDetail({plan, l}) {
    const g = l.gift;
    const group = (title, entries) => `<section><h3>${title}</h3>${facts(entries)}</section>`;
    return `<div class="progress-product">
        ${D.images(g).length ? GiftGallery.strip(g) : '<span class="no-picture">暂无图片</span>'}
        <div><h3>${html(g.name)}</h3>
          <p>物料编号 ${html(g.shipperCode || '—')}　型号 ${html(g.model || '—')}</p>
          <p>${html(D.productType(g) || '—')}　${html(g.supplier)}</p></div>
      </div>
      <div class="progress-context"><strong>${html(useText(plan, l))}</strong>
        <span>${html(activityLabel(plan))}</span><span>${html(plan.month)}</span></div>
      <section><h3>确认进度</h3><div class="decision-list">
        ${progressDecision(plan, l, 'brand')}${progressDecision(plan, l, 'sf')}
      </div></section>
      ${group('选品信息', [['美素赠品名称', l.alias], ['预估金额', money(D.amount(l))], ...selectionFacts(l),
        ...(l.memo ? [['备注', l.memo]] : [])])}
      ${group('发货信息', shippingFacts(g, l))}
      ${group('产品信息', productFacts(g))}`;
  }
  function progressDrawer(planId, lineId) {
    const rows = progressRows;
    let index = rows.findIndex(({plan, l}) => plan.id === planId && l.id === lineId);
    if (index < 0) return toast('当前列表已更新，请重新选择赠品');
    const dialog = modal('赠品详情', '', null, null, 'drawer progress-drawer');
    const body = $('.dialog-body', dialog);
    $('form', dialog).insertAdjacentHTML('beforeend', `<div class="dialog-foot">
      <span class="position" role="status"></span>
      <button type="button" class="previous">${icon('next')}上一个赠品</button>
      <button type="button" class="primary next">下一个赠品${icon('next')}</button>
    </div>`);
    const prev = $('.previous', dialog), next = $('.next', dialog);
    function show(i) {
      if (!rows[i]) return;
      index = i;
      body.innerHTML = progressDetail(rows[i]);
      body.scrollTop = 0;
      const focused = document.activeElement;
      prev.disabled = i === 0;
      next.disabled = i === rows.length - 1;
      if (focused === prev && prev.disabled) next.focus();
      if (focused === next && next.disabled) prev.focus();
      const position = $('.position', dialog);
      position.textContent = `第 ${i + 1} 条，共 ${rows.length} 条`;
      position.setAttribute('aria-label', `${position.textContent}，${rows[i].l.gift.name}`);
    }
    prev.onclick = () => show(index - 1);
    next.onclick = () => show(index + 1);
    dialog.onkeydown = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      show(index + (e.key === 'ArrowLeft' ? -1 : 1));
    };
    dialog.onclick = (e) => {
      if (e.target === dialog && e.clientX < dialog.getBoundingClientRect().left) dialog.close();
    };
    show(index);
  }
  function confirmationHeader(dialog, plan) {
    $('.dialog-head h2', dialog).insertAdjacentHTML(
      'afterend',
      `<dl class="fixed-info activity-line"><div><dt>活动</dt><dd>${html(plan.name)}<span>${html(plan.month)}</span></dd></div></dl>`,
    );
    const title = $('.dialog-head h2', dialog);
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  }
  function productHeading(gift) {
    return `<div class="confirm-subhead product-heading">
      <h3 id="giftTitle">产品信息</h3>
      ${gift.shipperCode ? `<span class="product-code">物料编号 <output>${html(gift.shipperCode)}</output></span>` : ''}
    </div>`;
  }
  function revisionSummary(plan, l) {
    if (!l.revisedFields?.length) return '';
    const fields = {
      alias: ['美素赠品名称', l.alias], productBrands: ['品牌', l.productBrands?.join('、')],
      stages: ['阶段', l.stages?.join('、')], shipper: ['发货商', l.shipper],
      material: ['物料号', l.material], qty: ['预估量', num(l.qty) + ' 件'], memo: ['备注', l.memo],
      tier: ['坎级', useText(plan, l)],
    };
    const changes = l.revisedFields.filter(k => Object.hasOwn(fields, k)).map(k => {
      const [label, value] = fields[k];
      return html(label) + ' ' + html(value || '已清空');
    });
    return `<p class="confirm-scope revision-summary">${icon('info')}<span><strong>本次调整</strong>　${changes.join('　·　')}</span></p>`;
  }
  function viewConfirmation({ p: plan, l, check }, status) {
    const g = l.gift;
    const group = (list) =>
      `<dl>${list.map(([key, value]) => `<div><dt>${key}</dt><dd>${html(value || '—')}</dd></div>`).join('')}</dl>`;
    const section = (ico, title, list) =>
      `<section class="confirm-section"><div class="confirm-subhead"><h3>${icon(ico)}${title}</h3></div>${group(list)}</section>`;
    const count = (v) => (present(v) ? num(v) + ' 件' : '—');
    const dialog = modal(
      '赠品确认',
      revisionSummary(plan, l) + `<section class="confirm-section gift-details" aria-labelledby="giftTitle">
        ${productHeading(g)}
        ${group([
          ['品牌方', g.supplier], ['产品名称', g.name], ['产品型号', g.model],
          ['产品类型', D.productType(g)], ['美素赠品名称', l.alias], ['供应商物料号', g.supplierCode],
        ])}
      </section>
      <section class="review-photo" aria-labelledby="pictureTitle">
        <h3 id="pictureTitle">产品图片 <span id="pictureCount">${D.images(g).length} / 3 张</span></h3>
        ${GiftGallery.strip(g)}
      </section>` +
        section('package', '选品与供货', [
          ['对应坎级', useText(plan, l)],
          ['零售价（含税）', money(+l.rsp)],
          ['预估量', count(l.qty)],
          ['可用量', count(l.available)],
        ]) +
        section('truck', '发货信息', [
          ['发货商', l.shipper],
          ['发货物料号', l.material],
          ['物料号确认方', D.needsSF(l) ? '顺丰（单独确认）' : D.ownerName(l)],
        ]) +
        `<section class="result-note"><div>${badge(status)}${check ? `<span>${html(check.at)}</span>` : ''}</div>
      ${l.discussion ? group([['沟通内容', l.discussion.remark], ['提交时间', l.discussion.at]]) :
        check ? group([...(present(check.canSupply) ? [['可供数量', count(check.canSupply)]] : []), ['确认意见', check.remark || '无']]) : '<p>等待品牌方确认。</p>'}</section>`,
      null,
      null,
      'brand-confirm read-confirm',
    );
    confirmationHeader(dialog, plan);
  }
  function brandFields({ p: plan, l }) {
    const g = l.gift;
    const measure = (name, title, value, unit, required = true) =>
      `<label>${title}<span class="measure"><input name="${name}" inputmode="${name === 'rsp' ? 'decimal' : 'numeric'}" value="${html(value)}" maxlength="30" ${required ? 'required' : 'placeholder="待核实"'}><span>${unit}</span></span></label>`;
    return (revisionSummary(plan, l) || `<p class="confirm-scope">${icon('info')}<span>请核对本次活动的选品信息、产品资料、产品图片、价格、供货及发货信息。</span></p>`) + `
      <section class="confirm-section gift-details" aria-labelledby="giftTitle">
        ${productHeading(g)}
        <div id="product-fields" class="confirm-fields">
          <label>品牌方<input type="text" value="${html(g.supplier)}" disabled></label>
          ${field('name', '产品名称 *', g.name, 'text', 'required maxlength="80" placeholder="请输入产品名称"')}
          ${field('model', '产品型号 *', g.model, 'text', 'required maxlength="80" placeholder="请输入产品型号"')}
          <label>产品类型<input type="text" value="${html(D.productType(g) || '—')}" disabled></label>
          <label>美素赠品名称<input type="text" value="${html(l.alias)}" title="${html(l.alias)}" readonly></label>
          ${field('supplierCode', '供应商物料号', g.supplierCode, 'text', 'maxlength="80" placeholder="选填"')}
        </div>
      </section>
      <section id="giftPictures" aria-labelledby="pictureTitle" aria-describedby="pictureHelp">
        <h3 class="sectiontitle" id="pictureTitle">产品图片 * <span id="pictureCount" aria-live="polite"></span></h3>
        <div id="pictureHelp">至少上传 1 张，最多 3 张。首张为主图，用于备货汇总。支持 JPG、PNG、WebP，每张不超过 2 MB。</div>
        <input type="file" id="imageFile" accept="image/png,image/jpeg,image/webp" multiple hidden aria-label="上传产品图片">
        <input type="file" id="replaceFile" accept="image/png,image/jpeg,image/webp" hidden aria-label="替换产品图片">
        <div id="pictureGrid"></div>
        <div id="pictureError" role="alert"></div>
      </section>
      <section class="confirm-section">
        <div class="confirm-subhead"><h3>选品与供货</h3><div class="stock-hint" role="status"></div></div>
        <div class="confirm-fields allocation">
          <label>对应坎级<input type="text" value="${html(useText(plan, l))}" readonly></label>
          ${measure('rsp', '零售价（含税）', l.rsp, '元')}
          <label>预估量<span class="measure"><input type="text" value="${num(l.qty)}" readonly><span>件</span></span></label>
          ${measure('available', '可用量', l.available, '件', false)}
        </div>
      </section>
      <section class="confirm-section">
        <div class="confirm-subhead"><h3>发货信息</h3><div class="confirm-hint" role="status" hidden></div></div>
        <div class="confirm-fields shipping">
          ${field('shipper', '发货商', l.shipper, 'text', 'list="confirm-shippers" required maxlength="80"')}
          <datalist id="confirm-shippers">${opts(unique([g.supplier, ...D.vendors]))}</datalist>
          ${field('material', '发货物料号', l.material, 'text', 'maxlength="80" required')}
          <label>物料号确认方<select name="materialOwner" required><option value="brand">${html(g.supplier)}（品牌方）</option>${g.supplier !== D.sfAccount ? `<option value="sf" ${D.needsSF(l) ? 'selected' : ''}>顺丰（单独确认）</option>` : ''}</select></label>
        </div>
      </section>
      ${decisionFields(l.discussion)}`;
  }
  function decisionFields(discussion) {
    return `<section class="confirm-section decision-fields">
        ${discussion ? `<div class="discussion-note"><strong>上次沟通内容</strong> ${html(discussion.remark)}<small>${html(discussion.at)}</small></div>` : ''}
        <div class="decision-options" role="radiogroup" aria-label="确认意见">
          <strong>确认意见 *</strong>
          <label><input type="radio" name="decision" value="confirm" checked>确认</label>
          <label><input type="radio" name="decision" value="discuss">需再沟通</label>
        </div>
        <label class="comment"><span class="reason-title">补充说明 <span>选填</span></span>
          <textarea name="reason" rows="2" maxlength="160" placeholder="请输入补充说明"></textarea>
        </label>
      </section>`;
  }
  function updateDecision(form, discuss) {
    const reason = form.elements.reason;
    reason.required = discuss;
    reason.placeholder = discuss ? '请填写需要进一步沟通的具体内容' : '请输入补充说明';
    $('.reason-title', form).innerHTML = discuss ? '沟通内容 *' : '补充说明 <span>选填</span>';
    $('[type=submit]', form).innerHTML = icon('check') + (discuss ? '提交意见' : '提交确认');
  }
  function confirmGift(t, record) {
    const { l, p: plan } = t;
    const base = D.library().find((g) => g.id === l.gift.id && g.supplier === l.gift.supplier);
    let pictures;
    const dialog = modal(
      '赠品确认',
      brandFields(t),
      '提交确认',
      (v) => {
        if (v.decision === 'discuss') {
          if (!v.reason.trim()) {
            form.elements.reason.setAttribute('aria-invalid', 'true');
            form.elements.reason.focus();
            throw Error('请填写具体沟通内容');
          }
          return record([t], 'discuss', v.reason.trim());
        }
        const photos = pictures.getPictures();
        if (!photos) return false;
        for (const input of [...form.elements]) {
          if (!input.name || input.disabled) continue;
          if (!validate(input)) {
            input.focus();
            input.scrollIntoView({ block: 'center' });
            return false;
          }
        }
        return record([t], 'confirm', v.reason.trim(), { values: v, photos, base });
      },
      'brand-confirm',
    );
    const $in = (selector) => $(selector, dialog),
      form = $in('form'),
      submit = $in('[type=submit]'),
      error = $in('.error'),
      foot = $in('.dialog-foot');
    form.noValidate = true;
    form.autocomplete = 'off';
    // An Enter keypress while editing a number must never approve the task.
    form.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && event.target.matches('input') && !event.isComposing)
        event.preventDefault();
    });
    form.addEventListener(
      'submit',
      (event) => {
        if (event.submitter !== submit || submit.disabled) {
          event.preventDefault();
          event.stopImmediatePropagation();
        }
      },
      true,
    );
    confirmationHeader(dialog, plan);
    foot.insertAdjacentHTML(
      'afterbegin',
      `<div class="change-summary"><span>更新本条选品和赠品库对应赠品</span><button type="button" class="link undo-fields" hidden>还原修改</button></div>`,
    );
    const undo = $in('.undo-fields');
    const initial = formdata(form),
      originalImages = D.images(l.gift);
    let hasPhotoChange = false;
    function updateSummary() {
      const v = formdata(form);
      v.qty = l.qty;
      v.available = v.available.trim();
      let count = Number(hasPhotoChange);
      for (const el of $$('input[name]:not([type=radio]),select[name]', dialog)) {
        const changed = el.value.trim() !== initial[el.name].trim();
        el.closest('label').classList.toggle('changed', changed);
        if (changed) count++;
      }
      const discuss = v.decision === 'discuss';
      updateDecision(form, discuss);
      undo.hidden = !count;
      $in('.change-summary span').textContent = count
        ? `已修改 ${count} 项，更新本条选品和赠品库对应赠品`
        : '更新本条选品和赠品库对应赠品';
      if (discuss) $in('.change-summary span').textContent = '仅提交沟通内容，本次资料修改不会保存';
      const hint = $in('.stock-hint');
      const valid = D.validNumber('qty', v.qty) && (!v.available || D.validNumber('available', v.available));
      const risk = valid && gap(v);
      hint.hidden = !risk;
      hint.classList.toggle('shortage', !!risk);
      hint.innerHTML = risk
        ? icon('info') + (!v.available ? `可用量待核实，请确认能否供货 ${num(v.qty)} 件` : `${risk}，请核对供货能力`)
        : '';
      const sfHint = $in('.confirm-hint');
      let message = '';
      if (v.materialOwner === 'sf') {
        const current = {
          ...l,
          shipper: v.shipper.trim(),
          material: v.material.trim(),
          gift: { ...l.gift, name: v.name.trim(), model: v.model.trim() },
        };
        if (l.checks.sf?.ok && D.signature(plan, current, 'sf') !== l.checks.sf.sig)
          message = '资料已变更，需由顺丰重新确认物料号';
        else if (!l.checks.sf?.ok) message = '物料号需由顺丰单独确认';
      }
      sfHint.hidden = !message;
      sfHint.textContent = message;
    }
    pictures = GiftPictures.editor(dialog, submit, error, 640, (sources, busy) => {
      hasPhotoChange =
        originalImages.length !== sources.length || sources.some((src, i) => src !== originalImages[i]);
      updateSummary();
      undo.disabled = busy;
    });
    pictures.initPictures(l.gift, false);
    const rules = {
      name: '请填写产品名称',
      model: '请填写产品型号',
      shipper: '请填写发货商',
      material: '请填写发货物料号',
      available: '可用量须为 0 至 99999999 的整数',
      rsp: '零售价须为非负数，最多两位小数',
    };
    function clearIssue(input) {
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
      input.closest('label')?.querySelector('.field-issue')?.remove();
    }
    function validate(input) {
      clearIssue(input);
      const key = input.name,
        value = input.value.trim();
      if (!rules[key] || input.disabled || (!value && !input.required)) return true;
      const numeric = ['available', 'rsp'].includes(key);
      if (value && (!numeric || D.validNumber(key, value))) return true;
      const message = document.createElement('span');
      message.id = 'invalid-' + key;
      message.className = 'field-issue';
      message.setAttribute('role', 'alert');
      message.textContent = rules[key];
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', message.id);
      input.closest('label').append(message);
      return false;
    }
    form.addEventListener('focusout', (e) => {
      if (e.target.name && e.target.value && !e.relatedTarget?.matches('button')) validate(e.target);
    });
    form.addEventListener('input', (e) => {
      error.textContent = '';
      if (e.target.name) clearIssue(e.target);
      if (e.target.name === 'decision') {
        clearIssue(form.elements.reason);
        if (e.target.value === 'discuss') {
          form.elements.reason.focus();
          form.elements.reason.scrollIntoView({ block: 'nearest' });
        }
      }
      updateSummary();
    });
    undo.onclick = () => {
      for (const input of $$('input[name]:not([type=radio]),select[name]', dialog)) {
        input.value = initial[input.name];
        clearIssue(input);
      }
      pictures.initPictures(l.gift, false);
      error.textContent = '';
      $in('.dialog-body').scrollTop = 0;
    };
    updateSummary();
  }
  // Keep the library and the activity together on a failed localStorage write.
  async function saveConfirmation(next, edit, original) {
    const key = 'brand-gifts-v1';
    const commit = () => {
      const previous = localStorage.getItem(key);
      const plan = next.plans.find((a) => a.id === original.p.id);
      const gifts = D.confirmedLibrary(D.library(), edit.base, original.l, plan.lines[original.l.id]);
      try {
        localStorage.setItem(key, JSON.stringify(gifts));
      } catch {
        throw Error('无法保存赠品库，请检查浏览器存储空间后重试。');
      }
      try {
        store(next);
      } catch (err) {
        if (previous === null) localStorage.removeItem(key);
        else localStorage.setItem(key, previous);
        throw err;
      }
    };
    return navigator.locks ? navigator.locks.request(key, commit) : commit();
  }
  function reviews() {
    const plans = monthly().filter((a) => a.status !== '草稿');
    const all = plans.flatMap(tasks);
    const accounts = unique([...D.vendors, ...D.library().map((g) => g.supplier), ...all.map((t) => t.who)].filter(Boolean));
    if (reviewAccount && !accounts.includes(reviewAccount)) accounts.push(reviewAccount);
    $('#supplierAccount').innerHTML = opts(accounts, reviewAccount, '全部');
    $('.menu-link[aria-current="page"]').href = route('review', null, { account: reviewAccount });
    const accountName = (who, role) =>
      who === D.sfAccount ? (role === 'sf' ? '顺丰 · 其他品牌物料号' : '顺丰 · 本品牌赠品') : who;
    const status = (t) => D.checkStatus(t.p, t.l, t.role);
    const isPending = (t) => status(t) === '待确认';
    const actionable = (t) => t.p.status === '确认中' && (isPending(t) || status(t) === '需再沟通');
    const brand = reviewAccount || filters.brand;
    const own = all.filter((t) => !brand || t.who === brand);
    const dual = reviewAccount === D.sfAccount;
    if (!dual) reviewRole = 'brand';
    else if (!['brand', 'sf'].includes(reviewRole))
      reviewRole = own.find(actionable)?.role || own[0]?.role || 'brand';
    const sf = reviewRole === 'sf';
    const batchText = '批量确认';
    const mine = dual ? own.filter((t) => t.role === reviewRole) : own;
    const can = (t) => !!reviewAccount && t.who === reviewAccount && t.role === reviewRole && actionable(t);
    const batchable = (t) => can(t) && isPending(t);
    const activityTerm = reviewActivity.toLowerCase();
    const matchesActivity = (t) => activityLabel(t.p).toLowerCase().includes(activityTerm);
    function roleButton(role, label) {
      const count = own.filter((t) => t.role === role && actionable(t) && matchesActivity(t)).length;
      return btn(
        'reviewRole',
        `${label} <small>${count} 待处理</small>`,
        role,
        role === reviewRole ? 'active' : '',
        '',
        `aria-pressed="${role === reviewRole}"`,
      );
    }
    const roles = dual
      ? `<div class="tabs review-roles" aria-label="顺丰确认任务">${roleButton('brand', '本品牌赠品')}${roleButton('sf', '其他品牌物料号')}</div>`
      : '';
    const focused = plans.find((a) => a.id === reviewOrigin);
    const keyword = filters.keyword.toLowerCase();
    const visible = mine.filter((t) => {
      if (!matchesActivity(t) || (reviewState && status(t) !== reviewState)) return false;
      const { gift, material } = t.l;
      return [gift.shipperCode, gift.name, gift.model, material].join(' ').toLowerCase().includes(keyword);
    });
    const scoped = mine.filter(matchesActivity);
    const pending = scoped.filter(isPending).length;
    const talking = scoped.filter((t) => status(t) === '需再沟通').length;
    const activityChoices = unique(own.map((t) => activityLabel(t.p)));
    const title = dual ? (sf ? '顺丰物料号确认' : '顺丰赠品确认') : brand || '全部品牌方';
    const brandField = reviewAccount
      ? field('brand', '品牌方', reviewAccount, 'text', 'id="account" readonly')
      : `<label>品牌方<select id="account" name="brand">${opts(accounts, filters.brand, '全部')}</select></label>`;
    selectedTask.clear();
    content.innerHTML =
      head(
        '品牌方赠品确认',
        !reviewAccount
          ? '查看各品牌方的赠品确认记录及顺丰的物料号确认记录。'
          : sf
          ? '核对其他品牌使用的顺丰物料号与赠品、型号是否匹配。供货数量由对应品牌方确认。'
          : dual
            ? '顺丰作为赠品品牌方，核对自有赠品的选品信息、产品资料与图片、价格、供货及发货信息。同一笔赠品只需确认一次。'
            : '核对本品牌的选品信息、产品资料与图片、价格、供货及发货信息。自有物料号一并确认，使用顺丰物料号时由顺丰确认号码。',
      ) +
      `<form class="box filters review-filters" id="filters">
        ${field('month', '选品月份', filters.month, 'month', 'required')}
        ${field('activity', '活动名称 / 代码', reviewActivity, 'search', 'list="review-activities" placeholder="全部活动" autocomplete="off"')}
        <datalist id="review-activities">${opts(activityChoices)}</datalist>
        ${brandField}
        ${field('keyword', '物料编号 / 产品名称 / 型号', filters.keyword, 'search', 'placeholder="请输入关键词"')}
        <label>确认状态<select id="review-status">${opts(D.taskStatuses, reviewState, '全部状态')}</select></label>
        <div class="actions"><button class="primary" type="submit">查询</button><button type="reset">重置</button></div>
      </form>` +
      `<section class="box">${roles}<div class="section-title"><h2>${html(title)} <small>待确认 ${pending}${talking ? ` · <button type="button" id="show-talk" class="link">需再沟通 ${talking}</button>` : ''}${keyword || reviewActivity ? ` · 查询结果 ${visible.length} 条` : ''}</small></h2><div class="actions">${focused ? jump('progress', focused, '返回业务查看进度') : ''}${reviewAccount ? btn('batch', batchText, '', 'primary', '', 'disabled') : ''}</div></div>` +
      (focused && locked(focused)
        ? `<div class="note">「${html(focused.name)}」的品牌方和发货方均已确认。 ${jump('stock', focused, '返回业务查看选品明细 ' + icon('next'))}</div>`
        : '') +
      table(
        [
          ...(reviewAccount ? [`<input aria-label="全选待确认" type="checkbox" id="select-all" ${visible.some(batchable) ? '' : 'disabled'}>`] : ['品牌方']),
          '活动名称 / 代码',
          '赠品信息',
          ...(sf ? ['赠品品牌方'] : []),
          sf ? '顺丰物料号' : '发货商 / 物料号',
          sf ? '发货商' : '可用量 / 预估量',
          '提交人',
          '提交部门',
          '提交时间',
          '确认状态',
          '操作',
        ],
        visible.map((t, i) => {
          const { p: a, l } = t;
          const sent = D.submission(a, l, t.role);
          const firstCell = reviewAccount
            ? `<input aria-label="勾选${html(l.alias)}" type="checkbox" data-task="${i}" ${batchable(t) ? '' : 'disabled'}>`
            : html(t.who) + (t.role === 'sf' ? `<small>物料号确认 · ${html(l.gift.supplier)}赠品</small>` : '');
          const info = sf
            ? `<td>${html(l.gift.supplier)}</td><td><strong>${html(l.material)}</strong></td><td>${html(l.shipper)}</td>`
            : `<td>${html(l.shipper)}<small>${html(l.material)} · ${D.needsSF(l) ? '顺丰确认' : '本品牌确认'}</small></td><td>${num(l.available)} / ${num(l.qty)}${gap(l) ? `<small class="warn">${gap(l)}</small>` : ''}</td>`;
          return `<tr data-plan="${html(a.id)}" data-review-line="${html(l.id)}" data-role="${t.role}"><td>${firstCell}</td><td class="review-activity">${html(a.name)}<small>${html(a.code)}</small></td><td><div class="product">${photo(l.gift)}<div>${html(sf ? l.gift.name : l.alias)}<small>${html(D.giftRef(l.gift))} · ${sf ? html(l.gift.model) : '零售价（含税）' + money(+l.rsp)}</small></div></div></td>${info}<td data-label="提交人">${html(sent.name)}</td><td data-label="提交部门">${html(sent.department)}</td><td data-label="提交时间" class="record-time">${html(sent.at).replace(' ', ' <br>')}</td><td>${badge(status(t))}</td><td>${link('reviewOne', can(t) ? '去确认' : '查看', i)}</td></tr>`;
        }),
        mine.length
          ? '暂无符合条件的赠品，请调整活动、关键词或确认状态。'
          : '所选品牌方在该月份没有确认记录。',
        'review-list' + (reviewAccount ? ' own-list' : '') + (sf ? ' sf-list' : ''),
      ) +
      '</section>';
    $$('[data-act=reviewRole]').forEach((b) => (b.onclick = () => {
      reviewRole = b.dataset.val;
      filters.keyword = '';
      reviewState = '待确认';
      reviews();
    }));
    const form = $('#filters');
    if ($('#show-talk')) $('#show-talk').onclick = () => {
      reviewState = '需再沟通';
      filters.keyword = '';
      reviews();
    };
    form.elements.activity.oninput = (e) => {
      if (activityChoices.includes(e.target.value)) form.requestSubmit();
    };
    if (!reviewAccount) $('#account').onchange = () => form.requestSubmit();
    form.onsubmit = (event) => {
      event.preventDefault();
      const { month, keyword, brand, activity } = formdata(form);
      if (!reviewAccount) filters.brand = brand;
      reviewActivity = month === filters.month ? activity.trim() : '';
      if (month !== filters.month || (focused && reviewActivity !== activityLabel(focused))) reviewOrigin = '';
      filters.month = month;
      filters.keyword = keyword.trim();
      reviewState = $('#review-status').value;
      reviews();
    };
    form.onreset = (event) => {
      event.preventDefault();
      filters.keyword = '';
      filters.brand = '';
      reviewActivity = '';
      reviewState = '待确认';
      reviews();
    };
    $('#review-status').onchange = () => form.requestSubmit();
    form.elements.month.onchange = () => {
      if (form.elements.month.value) form.requestSubmit();
    };
    function selected() {
      selectedTask = new Set($$('[data-task]:checked').map((el) => visible[+el.dataset.task]));
      const b = $('[data-act=batch]');
      b.disabled = !selectedTask.size;
      b.textContent = selectedTask.size ? `${batchText}（${selectedTask.size}）` : batchText;
      $('#select-all').checked = selectedTask.size > 0 && selectedTask.size === visible.filter(batchable).length;
      $('#select-all').indeterminate = selectedTask.size > 0 && !$('#select-all').checked;
    }
    if (reviewAccount) $('#select-all').onchange = (e) => {
      $$('[data-task]:not(:disabled)').forEach((el) => (el.checked = e.target.checked));
      selected();
    };
    $$('[data-task]').forEach((el) => (el.onchange = selected));
    async function record(set, decision, reason = '', edit = null) {
      const discuss = decision === 'discuss';
      if (!discuss && decision !== 'confirm') throw Error('请选择确认意见');
      if (discuss && (set.length !== 1 || edit || !reason.trim())) throw Error('请填写具体沟通内容');
      let updated = false;
      const next = clone(db);
      for (const t of set) {
        const x = next.plans.find((a) => a.id === t.p.id),
          l = x?.lines[t.l.id];
        const current = x && tasks(x).find((task) => task.l.id === t.l.id && task.role === t.role);
        if (
          !current ||
          !can(current) ||
          current.who !== reviewAccount ||
          current.role !== reviewRole ||
          !can(t)
        )
          throw Error('任务状态或账号已变化，请刷新后重试');
        if (set.length > 1 && !batchable(current)) throw Error('需再沟通的赠品请单独确认');
        if (edit && (t.role !== 'brand' || set.length !== 1)) throw Error('仅可逐笔修改本品牌的赠品');
        const changes = edit ? D.editConfirmation(x, l, edit.values, edit.photos) : [];
        updated = changes.length > 0;
        if (discuss) D.discuss(x, l, reason, D.time(), t.role);
        else D.decide(x, l, true, reason, '', D.time(), t.role);
        log(
          x,
          sf
            ? `${discuss ? '物料号需再沟通' : '确认物料号'} · ${useText(x, l)} · ${l.gift.name} · ${l.material} ${reason}`
            : `${discuss ? '需再沟通' : '确认通过'} · ${useText(x, l)} · ${l.alias} ${reason}${changes.length ? ' · 修改了' + changes.join('、') : ''}`,
          accountName(reviewAccount, t.role),
        );
        D.refreshStatus(x);
      }
      if (updated) await saveConfirmation(next, edit, set[0]);
      else store(next);
      if (discuss) reviewState = '需再沟通';
      else if (reviewState === '待确认' || reviewState === '需再沟通') {
        const open = next.plans.filter((a) => a.month === filters.month).flatMap(tasks)
          .filter((t) => can(t) && matchesActivity(t));
        if (!open.some((t) => status(t) === reviewState))
          reviewState = open.some(isPending) ? '待确认' : open.length ? '需再沟通' : '已确认';
      }
      reviews();
      toast(discuss ? '已提交沟通意见，业务可在选品明细和确认进度查看' : updated ? '已更新本条选品和赠品库对应赠品' : '确认结果已保存');
    }
    if (reviewAccount) $('[data-act=batch]').onclick = () => {
      const picked = [...selectedTask].filter(batchable),
        risk = sf ? [] : picked.filter((t) => gap(t.l));
      if (!picked.length) return;
      modal(
        batchText,
        sf
          ? `<p>确认以下 ${picked.length} 条明细的顺丰物料号与对应赠品一致？</p>` +
              table(
                ['赠品名称', '对应坎级', '型号', '顺丰物料号'],
                picked.map(
                  ({ p: plan, l }) =>
                    `<tr><td>${html(l.gift.name)}</td><td>${html(useText(plan, l))}</td><td>${html(l.gift.model)}</td><td>${html(l.material)}</td></tr>`,
                ),
              )
          : `<p>确认 ${html(reviewAccount)} 所选 ${picked.length} 条明细的选品信息、产品资料与图片、价格、供货及发货信息（含本品牌物料号）均已核对无误？${picked.some((t) => D.needsSF(t.l)) ? '其他品牌使用的顺丰物料号由顺丰单独确认。' : ''}</p>${risk.length ? `<div class="note amber">${risk.map((t) => html(t.l.alias) + ' · ' + useText(t.p, t.l) + ' · ' + gap(t.l)).join('<br>')}</div><label class="check"><input type="checkbox" required>我确认以上赠品均可满足预估供货量</label>` : ''}`,
        sf ? '确认物料号' : '确认通过',
        () => record(picked, 'confirm', risk.length ? '已核对缺口，可满足供货' : ''),
      );
    };
    $$('[data-act=reviewOne]').forEach((b) => {
      b.onclick = () => {
        const t = visible[+b.dataset.val],
          { l, check } = t;
        if (t.role === 'brand') return can(t) ? confirmGift(t, record) : viewConfirmation(t, status(t));
        const editable = can(t);
        const note = l.sfDiscussion;
        const details = [
          ['对应坎级', useText(t.p, l)], ['品牌方', l.gift.supplier], ['产品类型', D.productType(l.gift)],
          ['发货商', l.shipper], ['顺丰物料号', l.material],
        ];
        const result = check || note;
        const summary = editable ? decisionFields(note) :
          `<section class="result-note"><div>${badge(status(t))}${result ? `<span>${html(result.at)}</span>` : ''}</div>
             ${result ? facts([[note ? '沟通内容' : '确认意见', result.remark || '无']]) : '<p>等待顺丰确认物料号。</p>'}</section>`;
        const dialog = modal(
          '顺丰物料号确认',
          `<section class="confirm-section gift-details"><div class="product review-photo">${GiftGallery.strip(l.gift)}<div><h3>${html(l.alias)}</h3><p>${html(l.gift.name)} · ${html(l.gift.model)}</p></div></div>
            <dl>${details.map(([label, value]) => `<div><dt>${label}</dt><dd>${html(value || '—')}</dd></div>`).join('')}</dl></section>${summary}`,
          editable ? '提交确认' : null,
          editable ? (v, form) => {
            if (v.decision === 'discuss' && !v.reason.trim()) {
              form.elements.reason.setAttribute('aria-invalid', 'true');
              form.elements.reason.focus();
              throw Error('请填写具体沟通内容');
            }
            return record([t], v.decision, v.reason.trim());
          } : null,
          'brand-confirm sf-confirm' + (editable ? '' : ' read-confirm'),
        );
        confirmationHeader(dialog, t.p);
        if (!editable) return;
        const form = $('form', dialog);
        form.noValidate = true;
        const update = () => updateDecision(form, form.elements.decision.value === 'discuss');
        form.oninput = (event) => {
          $('.error', dialog).textContent = '';
          form.elements.reason.removeAttribute('aria-invalid');
          if (event.target.name === 'decision') {
            update();
            if (event.target.value === 'discuss') form.elements.reason.focus();
          }
        };
        update();
      };
    });
  }
  function allowed(arr) {
    const latest = D.load();
    if (
      !arr.length ||
      !arr.every(
        (a) =>
          D.exportable(a) &&
          latest?.plans.some((b) => b.id === a.id && b.version === a.version && D.exportable(b)),
      )
    ) {
      toast('请先完成品牌方确认及所需的顺丰物料号确认');
      return false;
    }
    return true;
  }
  async function exportFile(arr, button, scope = 'activity') {
    if (!allowed(arr)) return;
    if (
      arr
        .flatMap(lines)
        .some((l) =>
          ['qty', 'cost', 'available', 'rsp'].some((k) => present(l[k]) && !D.validNumber(k, l[k])),
        )
    )
      return toast('备货数据含格式错误，请修正价格或数量后再导出');
    if (!arr.flatMap(lines).length) return toast('请先选择赠品');
    try {
      button.disabled = true;
      toast(scope === 'query' ? '正在打包备货汇总和产品图片…' : '正在生成带图 Excel…');
      await SelectionExport.download(arr, scope);
      if (scope === 'query') toast(`已打包 ${arr.length} 场确认通过活动的备货汇总和产品图片`);
      else toast('已导出本活动的备货汇总');
    } catch (e) {
      toast('导出失败：' + e.message);
    } finally {
      button.disabled = false;
    }
  }
  function atRef(val) {
    const [n, i] = val.split('|').map(Number);
    const t = currentT(n);
    return { t, i, l: p.lines[t.refs[i]] };
  }
  function saveChanges() {
    if (!revising() || !dirty) return false;
    if (!memoOnly && lines(p).length && !checkList()) return false;
    const next = clone(p);
    log(next, memoOnly ? '保存备注' : resubmitting() ? '重新提交赠品确认' : '保存修改');
    if (!memoOnly) D.revise(next, submittedPlan(), next.log[0].at);
    save(next);
    p = next;
    return true;
  }
  function saveDraft(action = '保存草稿') {
    const next = clone(p);
    log(next, action);
    save(next);
    p = next;
  }
  function navigate(url) {
    if (!dirty) return location.assign(url);
    if (revising()) {
      const prompt = confirmAction(
        memoOnly ? '有未保存的备注' : '有未提交的修改',
        memoOnly ? '是否保存备注后继续？当前确认进度将保留。' : '是否提交并继续？仅修改备注的赠品保留原确认结果。',
        memoOnly ? '保存并继续' : '提交并继续',
        () => { if (saveChanges()) location.assign(url); },
      );
      const discard = document.createElement('button');
      discard.type = 'button';
      discard.textContent = memoOnly ? '不保存离开' : '不提交离开';
      discard.onclick = () => {
        dirty = false;
        location.assign(url);
      };
      $('.dialog-foot', prompt).prepend(discard);
      return;
    }
    // The tier and monthly tables are two views of the same working draft.
    const target = new URL(url, location.href);
    const params = target.searchParams;
    if (
      canEdit() && target.origin === location.origin && target.pathname === location.pathname &&
      params.get('plan') === p.id && params.get('month') === p.month && !params.has('version') &&
      ((!report && params.get('view') === 'stock') || (isStock && params.get('view') === 'tiers'))
    ) {
      try {
        saveDraft('自动保存草稿');
      } catch (err) {
        return toast(err.message);
      }
      return location.assign(url);
    }
    return confirmAction('有未保存的修改', `即将离开「${p.name}」，是否先保存本次修改？`, '保存并继续', () => {
      saveDraft();
      location.assign(url);
    });
  }
  function act(a, v, b) {
    const find = (id) => db.plans.find((x) => x.id === id);
    switch (a) {
      case 'close':
        return b.closest('dialog').close();
      case 'back':
        if (p && overviewOrigin) {
          const params = { focusPlan: p.id, line: overviewOrigin.get('line') };
          for (const key of stockFilters) params[key] = overviewOrigin.get(key);
          return navigate(route('stock', null, params));
        }
        return navigate(route('list', null, listFilters()));
      case 'new':
        return newPlan();
      case 'reset':
        filters = { month: '2026-12', keyword: '', brand: '', status: '' };
        return list();
      case 'excel':
        return exportFile([v ? find(v) : p], b);
      case 'excelQuery': {
        const form = $('#filters');
        if (!form.reportValidity()) return;
        const matches = D.queryPlans(D.load()?.plans || [], formdata(form));
        if (!matches.length) return toast('当前查询没有匹配的活动');
        const ready = matches.filter(D.exportable);
        if (!ready.length) return toast('查询结果中暂无确认通过且可导出的活动');
        return exportFile(ready, b, 'query');
      }
      case 'problemLine':
        b.closest('dialog').close();
        return goLine(v);
      case 'problemTier':
        b.closest('dialog').close();
        if (isStock) navigate(route('tiers', p));
        return;
      case 'inspect': {
        if (view === 'progress') return progressDrawer(b.closest('tr').dataset.plan, v);
        const plan = p || find(b.closest('tr').dataset.plan);
        return detail(plan.lines[v].gift, plan.lines[v], plan);
      }
    }
    if (!p || !canEdit()) return;
    if (locked(p) && !['audience', 'saveChanges'].includes(a)) return;
    switch (a) {
      case 'audience':
        return editAudience(p.lines[v]);
      case 'tierNew':
        return tierDialog();
      case 'tierEdit':
        return tierDialog(v);
      case 'delTier':
        return confirmAction(
          '删除坎级',
          `将删除 ${v} 听礼及其中的 ${currentT(v).refs.length} 款赠品，其他坎级保持不变。`,
          '删除',
          () => {
            p.tiers = p.tiers.filter((t) => t.n !== +v);
            D.clean(p);
            redraw();
          },
        );
      case 'pick':
        return picker(currentT(v));
      case 'remove': {
        const { t, i, l } = atRef(v);
        return confirmAction(
          '移除赠品',
          `从 ${t.n} 听礼移除“${l.alias}”及对应明细，其他坎级保持不变。`,
          '移除',
          () => {
            t.refs.splice(i, 1);
            D.clean(p);
            redraw();
          },
        );
      }
      case 'saveChanges': {
        const savedMemo = memoOnly, resubmit = resubmitting();
        if (!saveChanges()) return;
        if (!savedMemo && isStock && (p.status !== '确认中' || !D.reportRows([p], reportFilter).length)) applyReportFilters({});
        else work();
        if (savedMemo) return toast('备注已保存，确认进度不变');
        return toast(p.status === '草稿' ? '赠品已全部移除，活动已恢复草稿' :
          p.status === '确认通过' ? '修改已保存，活动已确认通过' :
          resubmit ? '已重新提交，等待相关方确认' : '修改已保存，确认进度已更新');
      }
      case 'save':
        if (revising()) return;
        saveDraft();
        work();
        return toast('草稿已保存');
      case 'submit':
        if (revising() || !checkList()) return;
        {
          const supplyRisk = lines(p).some((l) => gap(l) && !l.checks.brand?.ok);
          return confirmAction(
            '提交确认',
            `共选 ${stats(lines(p)).kinds} 款赠品，涉及 ${unique(lines(p).map((l) => l.gift.supplier)).length} 家品牌方。${sfProgress(p).total ? `其他品牌使用的顺丰物料号需顺丰单独确认。` : '物料号均由品牌方确认。'}全部通过后即可导出。${supplyRisk ? '部分赠品存在缺口或未填写可用量，需品牌方确认供货。' : ''}`,
            '提交确认',
            () => {
              change((x) => {
                D.submit(x);
                log(x, '提交确认');
              }, 'progress');
            },
          );
        }
    }
  }
  document.addEventListener('click', (e) => {
    const anchor = e.target.closest('a[href]');
    if (dirty && anchor && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && !anchor.target) {
      e.preventDefault();
      return navigate(anchor.href);
    }
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    try {
      act(b.dataset.act, b.dataset.val, b);
    } catch (err) {
      toast(err.message);
      console.error(err);
    }
  });
  window.addEventListener('beforeunload', (e) => {
    if (dirty) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  function sync() {
    const latest = D.load();
    if (latest && latest.seq !== db.seq) {
      if (dirty || $('dialog[open]')) {
        toast('其他页面已更新记录，请刷新后操作');
        return;
      }
      const id = p?.id;
      db = latest;
      if (review) reviews();
      else if (report) openReport();
      else if (id) openPlan(id);
      else list();
    }
  }
  window.addEventListener('storage', (e) => {
    if (e.key === D.key) sync();
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) sync();
  });
  try {
    start();
  } catch (e) {
    content.innerHTML = `<div class="box empty">无法读取本地演示数据，请允许浏览器存储并刷新。${html(e.message)}</div>`;
    console.error(e);
  }
})();
