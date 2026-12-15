(() => {
  'use strict';
  const D = Selection,
    $ = (q, root = document) => root.querySelector(q),
    $$ = (q, root = document) => [...root.querySelectorAll(q)];
  const {
    uid,
    clone,
    present,
    unique,
    lines,
    uses,
    places,
    stats,
    tasks,
    editable,
    locked,
    log,
    issue,
    gap,
  } = D;
  const html = (v) =>
    String(v ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const q = new URLSearchParams(location.search),
    view = q.get('view') || 'list',
    output = view === 'export',
    review = view === 'review';
  const content = $('#content'),
    bar = $('#bar');
  const ic = {
    plus: 'M12 5v14M5 12h14',
    down: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
    book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
    back: 'm11 5-7 7 7 7M4 12h16',
    x: 'm6 6 12 12M18 6 6 18',
    edit: 'm4 16 12-12 4 4L8 20H4zM14 6l4 4',
    check: 'm4 12 5 5L20 6',
    next: 'm9 6 6 6-6 6',
    search: 'M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
    grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    table: 'M3 4h18v16H3zM3 10h18M3 15h18M10 10v10',
    clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
    print: 'M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6z',
    copy: 'M8 8h12v13H8zM4 16V3h12',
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
  const photo = (g, cls = '') => `<img class="${cls}" src="${html(D.image(g))}" alt="${html(g.name)}">`;
  const badge = (s) =>
    `<span class="badge ${{ 草稿: 'grey', 已退回: 'red', 审核通过: 'green', 已通过: 'green', 待审核: 'orange' }[s] || 'blue'}">${html(s)}</span>`;
  const table = (headers, rows, empty = '暂无符合条件的记录', cls = '') =>
    `<div class="scroll ${cls}"><table><thead><tr>${headers.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.join('') || `<tr><td colspan="${headers.length}" class="empty">${empty}</td></tr>`}</tbody></table></div>`;
  const formdata = (f) => Object.fromEntries(new FormData(f));
  let mineSelectedOnce = false,
    toastTimer,
    db,
    p,
    sid,
    tab = 'scene',
    dirty = false,
    archive = false,
    stockFilter = '',
    stockOnly = false,
    focusId = '',
    reviewAccount = '',
    reviewRole = q.get('role') || '',
    reviewState = '待审核',
    reviewFilter = '',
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
      dirty = false;
    } catch {
      throw Error('浏览器本地空间不足，本次更改尚未保存。请减少上传图片的大小。');
    }
  }
  function save(record = p) {
    const next = clone(db);
    const idx = next.plans.findIndex((x) => x.id === record.id);
    if (idx === -1) next.plans.unshift(clone(record));
    else next.plans[idx] = clone(record);
    store(next);
  }
  function change(fn) {
    const next = clone(p);
    fn(next);
    save(next);
    p = next;
    work();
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
    const active = review ? '品牌方赠品审核' : '活动选品';
    const a = $$('.menu-link').find((x) => x.textContent === active);
    a.classList.add('active');
    a.setAttribute('aria-current', 'page');
    $$('.menu-group').forEach((g) => (g.open = g.contains(a)));
    const title = output ? '导出资料' : active;
    document.title = title + ' · CSM管理后台';
    bar.innerHTML = `<div class="trail">系统首页 <em>/</em> CSM管理后台 <em>/</em> <b>${active}</b></div><div class="who"><span class="demo">本地演示</span><i>${review ? '审' : '业'}</i>${review ? '审核人员' : '业务运营'}</div>`;
    if (output) return exportView(q.get('plan'));
    if (review) {
      reviewAccount = q.get('account') || localStorage.getItem('csm-demo-supplier') || '';
      reviewFilter = q.get('plan') || '';
      const target = db.plans.find((a) => a.id === reviewFilter);
      if (target) filters.month = target.month;
      reviews();
      return;
    }
    const id = q.get('plan'),
      code = q.get('activity');
    const initial = db.plans.find(
      (x) => x.id === id || (code && x.code === code && x.month === filters.month),
    );
    if (initial) {
      openPlan(initial.id);
      return;
    }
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
      : `<div class="progress"><progress class="${ok === t.length ? 'complete' : ''}" max="${t.length}" value="${ok}"></progress>品牌 ${ok}/${t.length}</div>${sf.total ? `<small>顺丰物料号 ${sf.done}/${sf.total}</small>` : ''}`;
  }
  function head(title, desc, buttons = '') {
    return `<div class="heading"><div><h1>${html(title)}</h1><p>${desc}</p></div><div class="actions">${buttons}</div></div>`;
  }
  function list() {
    p = null;
    archive = false;
    dirty = false;
    document.body.classList.remove('editing');
    const f = filters;
    content.innerHTML =
      head(
        '活动选品',
        '选择已有活动，从各品牌方上架的赠品中选品并填写备货明细。',
        btn('new', '新增选品', '', 'primary', 'plus'),
      ) +
      `<section class="box"><form class="filters" id="filters">${field('month', '选品月份', f.month, 'month', 'required')}${field('keyword', '活动名称 / 代码', f.keyword, 'search', 'placeholder="输入名称或活动代码"')}<label>产品品牌<select name="brand">${opts(unique([...D.products, ...db.plans.map((x) => x.brand)]), f.brand, '全部品牌')}</select></label><label>选品状态<select name="status">${opts(D.statuses, f.status, '全部状态')}</select></label><div class="actions"><button class="primary">查询</button>${btn('reset', '重置')}</div></form></section><section class="box" id="list"></section>`;
    const form = $('#filters');
    form.onsubmit = (e) => {
      e.preventDefault();
      filters = formdata(form);
      showList();
    };
    form.onchange = () => {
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
  function showList() {
    const f = filters,
      rows = monthly().filter(
        (a) =>
          (!f.status || a.status === f.status) &&
          (!f.brand || a.brand === f.brand || a.scenes.some((s) => s.brands.includes(f.brand))) &&
          (a.name + a.code).toLowerCase().includes(f.keyword.trim().toLowerCase()),
      );
    $('#list').innerHTML =
      `<div class="section-title"><h2>${html(f.month.replace('-', ' 年 '))} 月选品清单 <small>${rows.length} 条</small></h2><div class="actions">${link('copyLast', '复制上月选品')}<span class="sep"></span><a href="csm-selection.html?view=export&month=${encodeURIComponent(f.month)}">导出本月资料 ${icon('next')}</a></div></div>` +
      table(
        ['活动名称 / 代码', '产品品牌', '场景', '赠品款数', '预估量（件）', '审核进度', '状态', '操作'],
        rows.map((a) => {
          const st = stats(lines(a));
          return `<tr><td>${link('open', html(a.name), a.id)}<small>${html(a.code)} · V${a.version}</small></td><td>${html(a.brand)}</td><td>${a.scenes.length}</td><td>${st.kinds}</td><td class="num">${num(st.qty)}</td><td>${progress(a)}</td><td>${badge(a.status)}</td><td><div class="actions">${D.exportable(a) ? `<a href="csm-selection.html?view=export&plan=${a.id}&month=${a.month}">导出资料</a>` : link('open', { 草稿: '继续选品', 已退回: '修改重提', 审核中: '跟进审核' }[a.status] || '查看', a.id)}${link('more', '更多', a.id)}</div></td></tr>`;
        }),
        '该月暂无匹配的方案，可新增选品或复制上月。',
      ) +
      '<div class="bottomnote">品牌方审核按家数统计。其他品牌使用的顺丰物料号按备货笔数单独统计，共用备货只计一次。</div>';
  }
  function openPlan(id, sub) {
    p = clone(db.plans.find((x) => x.id === id));
    if (!p) throw Error('未找到选品');
    filters.month = p.month;
    archive = false;
    dirty = false;
    stockFilter = '';
    stockOnly = false;
    sid = p.scenes[0]?.id;
    tab = sub || (p.status === '草稿' ? 'scene' : 'confirm');
    work();
    window.scrollTo(0, 0);
  }
  function newPlan(code = '', copy = null, prevOnly = false) {
    const aa = D.activities(),
      month = copy ? shift(copy.month, 1) : filters.month;
    const d = modal(
      copy || prevOnly ? '复制上月选品' : '新增选品',
      `<div class="form-grid"><label class="full">已有活动<select name="code" required>${aa.map((a) => `<option value="${html(a.code)}" ${a.code === (code || copy?.code) ? 'selected' : ''}>${html(a.name)} · ${html(a.code)}</option>`).join('')}</select></label>${field('month', '选品月份', month, 'month', 'required')}<label>选品方式<select name="mode">${prevOnly ? '' : '<option value="new">从空白场景开始</option>'}<option value="copy" ${copy || prevOnly ? 'selected' : ''}>复制上月选品</option></select></label><div id="period" class="full note"></div></div>`,
      '进入选品',
      (v) => {
        const a = aa.find((x) => x.code === v.code);
        const ex = db.plans.find((x) => x.code === v.code && x.month === v.month);
        if (ex) {
          openPlan(ex.id);
          toast('该活动当月已有选品，已打开原方案');
          return;
        }
        const source = db.plans.find((x) => x.code === v.code && x.month === shift(v.month, -1));
        const [start, end] = D.period(a, v.month);
        if (start > end) throw Error('选品月份与活动周期没有交集');
        if (v.mode === 'copy' && !source) throw Error('该活动上月没有选品记录，请更换月份或活动');
        const r = v.mode === 'copy' ? D.copyMonth(a, v.month, source) : D.plan(a, v.month);
        log(r, v.mode === 'copy' ? '复制上月选品' : '新建选品');
        save(r);
        openPlan(r.id);
      },
    );
    const form = $('form', d);
    const update = () => {
      const v = formdata(form),
        a = aa.find((x) => x.code === v.code);
      $('#period', d).innerHTML =
        `${html(a.brand)} · ${html(a.start?.slice(0, 10))} 至 ${html(a.end?.slice(0, 10))}<br>${v.mode === 'copy' ? '复制场景、坎级和赠品关系，清空价格、数量、PO 及审核记录。' : '每个活动每月维护一份选品，已有方案将直接打开。'}`;
    };
    form.onchange = update;
    update();
  }
  function shift(m, n) {
    const d = new Date(m + '-01T00:00:00Z');
    d.setUTCMonth(d.getUTCMonth() + n);
    return d.toISOString().slice(0, 7);
  }
  function more(a) {
    const d = modal(
      a.name,
      `<div class="actions menu-pop">${D.exportable(a) ? btn('singleExcel', '下载备货汇总', a.id, '', 'down') + btn('singleAlbum', '预览活动图册', a.id, '', 'book') : ''}${btn('copyNext', '复制到下月', a.id, '', 'copy')}${btn('history', '操作记录与版本', a.id, '', 'clock')}</div>`,
      null,
      null,
      'small',
    );
    $('.menu-pop', d).onclick = () => d.close();
  }
  const canEdit = () => !archive && editable(p);
  const sceneNow = () => p.scenes.find((x) => x.id === sid) || p.scenes[0];
  const currentT = (n) => sceneNow().tiers.find((t) => t.n === +n);
  const withChecks = (a) => D.brandProgress(a).filter((b) => b.approved).length;
  function work() {
    document.body.classList.add('editing');
    const t = D.brandProgress(p),
      sf = sfProgress(p);
    const button = archive
      ? ''
      : canEdit()
        ? btn('save', '保存草稿') +
          btn('submit', p.status === '已退回' ? '重新提交审核' : '提交审核', '', 'primary')
        : locked(p)
          ? btn('revise', '新建修订版')
          : `${btn('recall', '撤回修改')}<a class="button primary" href="csm-selection.html?view=review&plan=${p.id}&month=${p.month}">进入审核 ${icon('next')}</a>`;
    content.innerHTML = `<div class="work-title"><div class="actions">${btn('back', icon('back'), '', 'flat', '', 'aria-label="返回选品清单"')}<h1>${html(p.name)}</h1>${badge(p.status)}<span class="version">V${p.version}${archive ? ' · 历史' : ''}</span></div><div class="actions">${btn('history', '记录与版本', p.id, '', 'clock')}${!archive && D.exportable(p) ? btn('excel', '导出备货汇总', '', 'primary', 'down') + btn('album', '活动图册', '', '', 'book') : ''}</div></div>
  <div class="meta">${html(p.code)} <em>/</em> ${p.month} <em>/</em> ${p.start} 至 ${p.end} <em>/</em> ${html(p.brand)}</div>
  <div class="tabs">${[
    ['scene', '场景选品'],
    ['stock', '备货明细'],
    ['confirm', '审核进度'],
  ]
    .map(([id, name]) =>
      btn(
        'tab',
        name +
          (id === 'confirm' && p.status !== '草稿'
            ? ` <small>品牌 ${withChecks(p)}/${t.length}${sf.total ? ` · 顺丰 ${sf.done}/${sf.total}` : ''}</small>`
            : ''),
        id,
        tab === id ? 'active' : '',
      ),
    )
    .join(
      '',
    )}<span id="dirty" class="muted">${archive ? '历史版本仅供查看' : dirty ? '有未保存的修改' : canEdit() ? '修改后请保存草稿' : '当前版本只读'}</span></div><div id="workspace"></div>
  <div class="dock"><div id="totals"></div><div class="actions">${tab === 'scene' ? btn('tab', '备货明细', 'stock') : ''}${button}</div></div>`;
    if (tab === 'scene') showScene();
    if (tab === 'stock') stock();
    if (tab === 'confirm') confirmation();
    totals();
  }
  function totals() {
    const ls = lines(p),
      st = stats(ls),
      n = ls.filter((l) => issue(l).length || (gap(l) && !l.checks.brand?.ok)).length;
    $('#totals').innerHTML =
      `<span>赠品 <b>${st.kinds}</b> 款</span><span>预估 <b>${num(st.qty)}</b> 件</span><span>${st.missing ? '已填金额' : '预估金额'} <b>${money(st.amount)}</b></span>${n ? btn('issues', `${n} 笔需关注`, '', 'warning') : ''}`;
  }
  function mark() {
    dirty = true;
    $('#dirty').textContent = '有未保存的修改';
    totals();
  }
  function redraw() {
    dirty = true;
    work();
  }
  function showScene() {
    const s = sceneNow(),
      edit = canEdit();
    $('#workspace').innerHTML =
      `<div class="studio"><aside class="box rail"><div class="section-title"><h3>活动场景 <small>${p.scenes.length}</small></h3>${edit ? btn('addScene', icon('plus'), '', 'flat', '', 'aria-label="新增场景" title="新增场景"') : ''}</div>${p.scenes.map((x) => btn('scene', `<span>${html(x.name)}</span><small>${x.tiers.flatMap((t) => t.refs).length}</small>`, x.id, s === x ? 'active' : '')).join('')}${edit ? btn('addScene', '新增场景', '', 'dashed', 'plus') : ''}</aside><section class="stage">${s ? `<div class="box settings"><div class="row"><h2>${html(s.name)}</h2><div class="actions">${edit ? link('editScene', '编辑场景') + link('copyScene', '复制') + link('delScene', '删除') : ''}</div></div><div class="facts">${[s.brands.join(' / '), s.stages.join('、'), s.spec, s.channel, s.customer, s.start.slice(5) + ' 至 ' + s.end.slice(5)].map((x) => `<span>${html(x)}</span>`).join('')}</div><p>${html(s.rule)}</p></div>${s.tiers.map((t) => `<div class="box tier"><div class="row"><div class="actions"><h3>${t.n} 听礼</h3><small>${t.refs.length} 款</small>${t.note ? badge(t.note) : ''}</div><div class="actions">${edit ? link('tierEdit', '坎级设置', t.n) + btn('pick', '从赠品库选择', t.n, 'outline', 'plus') : ''}</div></div><div class="cards">${t.refs.map((id, i) => giftCard(p.lines[id], t, i, edit)).join('')}${edit ? btn('pick', icon('plus') + '添加赠品', t.n, 'add-card') : ''}</div></div>`).join('')}${edit ? btn('tierNew', '新增坎级', '', 'dashed', 'plus') : ''}` : '<div class="box empty">请先新增场景</div>'}</section></div>`;
  }
  function giftCard(l, t, i, edit) {
    const ref = t.n + '|' + i,
      shared = uses(p, l.id).length > 1;
    return `<article class="gift-card"><button data-act="detail" data-val="${ref}" class="card-photo">${photo(l.gift)}${shared ? '<span>共用</span>' : ''}</button><div class="caption"><strong title="${html(l.alias)}">${html(l.alias || l.gift.name)}</strong><small>${html(l.gift.supplier)} · ${html(l.gift.id)}</small><div class="row"><span>${num(l.qty)} 件</span>${link('goLine', '备货', l.id)}</div>${issue(l).length ? '<small class="bad">待补全资料</small>' : gap(l) && !l.checks.brand?.ok ? `<small class="warn">${gap(l)}</small>` : ''}</div>${edit ? `<div class="card-buttons">${link('left', '←', ref, `aria-label="前移" ${i === 0 ? 'disabled' : ''}`)}${link('right', '→', ref, `aria-label="后移" ${i === t.refs.length - 1 ? 'disabled' : ''}`)}${link('replace', '替换', ref)}${link('remove', '移除', ref)}</div>` : ''}</article>`;
  }
  function sceneDialog(mode) {
    const s = mode === 'addScene' ? D.scene(p, '') : clone(sceneNow());
    if (mode === 'copyScene') {
      s.id = uid();
      s.name += '（副本）';
    }
    const checks = (name, label, items, values) =>
      `<fieldset class="full"><legend>${label}（多选）</legend>${items.map((x) => `<label class="check"><input type="checkbox" name="${name}" value="${html(x)}" ${values.includes(x) ? 'checked' : ''}>${html(x)}</label>`).join('')}</fieldset>`;
    modal(
      { addScene: '新增场景', editScene: '编辑场景', copyScene: '复制场景' }[mode],
      `<div class="form-grid">${field('name', '场景名称', s.name, 'text', 'required maxlength="28" placeholder="如山姆专享"')}${field('channel', '渠道', s.channel, 'text', 'required maxlength="24"')}${field('customer', '适用客户', s.customer, 'text', 'required maxlength="30"')}${field('spec', '产品规格', s.spec, 'text', 'required maxlength="20"')}${checks('brands', '产品品牌', unique([...D.products, p.brand]), s.brands)}${checks('stages', '品牌阶段', ['孕期', '1段', '2段', '3段', '4段', '全阶段'], s.stages)}${field('start', '开始时间', s.start, 'date', `min="${p.start}" max="${p.end}" required`)}${field('end', '结束时间', s.end, 'date', `min="${p.start}" max="${p.end}" required`)}<label class="full">活动机制说明<textarea name="rule" required maxlength="130">${html(s.rule)}</textarea></label>${mode === 'copyScene' ? '<label class="full">复制方式<select name="copy"><option value="shared">共用原备货量</option><option value="separate">独立备货，重新填写数量</option></select></label>' : ''}</div>`,
      '保存场景',
      (v, f) => {
        for (const k of ['name', 'channel', 'customer', 'spec', 'rule'])
          if (!v[k].trim()) throw Error('请完整填写场景信息');
        v.name = v.name.trim();
        if (p.scenes.some((x) => x.name === v.name && x.id !== s.id)) throw Error('已有同名场景');
        if (v.start > v.end) throw Error('结束时间不能早于开始时间');
        for (const k of ['brands', 'stages']) {
          v[k] = new FormData(f).getAll(k);
          if (!v[k].length) throw Error('请至少选择一个品牌和阶段');
        }
        if (v.stages.includes('全阶段')) v.stages = ['全阶段'];
        if (v.copy === 'separate') {
          const map = new Map();
          for (const t of s.tiers)
            t.refs = t.refs.map((id) => {
              if (!map.has(id)) map.set(id, splitLine(p.lines[id]));
              return map.get(id);
            });
        }
        delete v.copy;
        Object.assign(s, v);
        if (mode === 'editScene') p.scenes[p.scenes.findIndex((x) => x.id === sid)] = s;
        else p.scenes.push(s);
        sid = s.id;
        redraw();
      },
    );
  }
  function splitLine(l) {
    const id = uid();
    p.lines[id] = { ...clone(l), id, qty: '', po: '', checks: {} };
    return id;
  }
  function tierDialog(old) {
    const s = sceneNow(),
      t = old ? currentT(old) : { refs: [], note: '', n: '' };
    const d = modal(
      old ? '坎级设置' : '新增坎级',
      `<div class="form-grid">${field('n', '购买听数', t.n, 'number', 'min="1" max="999" required')}${field('note', '例外条件（可选）', t.note, 'text', 'placeholder="如仅限山姆" maxlength="30"')}</div>${old ? '<br>' + btn('delTier', '删除该坎级', old, 'danger') : ''}`,
      '保存',
      (v) => {
        if (s.tiers.some((x) => x.n === +v.n && x !== t)) throw Error('该场景已有相同坎级');
        t.n = +v.n;
        t.note = v.note;
        if (!old) s.tiers.push(t);
        s.tiers.sort((a, b) => a.n - b.n);
        redraw();
      },
      'small',
    );
    return d;
  }
  function picker(t, replaceIndex) {
    const lib = D.library().filter((g) => g.status === '已上架'),
      chosen = new Set(),
      replacing = replaceIndex !== undefined,
      used = t.refs.map((x) => p.lines[x].gift.id);
    let grid = true;
    const d = modal(
      `${sceneNow().name} · ${t.n} 听礼${replacing ? ' · 替换赠品' : ' · 从赠品库选择'}`,
      `<div class="picker-filters"><input type="search" aria-label="搜索赠品" placeholder="赠品名称、编码、型号、物料号" name="search"><select name="supplier" aria-label="赠品品牌方">${opts(unique(lib.map((g) => g.supplier)), '', '全部品牌方')}</select><select name="productType" aria-label="产品类型">${opts(unique(lib.map(D.productType)), '', '全部产品类型')}</select>${btn('layout', '列表', '', '', 'table')}</div><div class="row picker-info"><span id="matches"></span><span id="chosen"></span></div><div id="choices"></div>`,
      replacing ? '确认替换' : '加入当前坎级',
      async () => {
        if (!chosen.size) throw Error('请先选择赠品');
        const current = D.library();
        if (
          [...chosen].some(
            (id) =>
              !current.some(
                (g) =>
                  g.id === id && g.status === '已上架' && g.updated === lib.find((x) => x.id === id)?.updated,
              ),
          )
        )
          throw Error('所选赠品资料已变更，请关闭赠品库后重新选择');
        const gifts = lib.filter((g) => chosen.has(g.id)).map(clone);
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
        const matches = gifts.map((g) => lines(p).filter((l) => l.gift.id === g.id));
        const commit = (v = {}) => {
          const refs = gifts.map((g, i) => {
            const common = matches[i].find((l) => l.id === v['choice' + i]);
            if (common) return common.id;
            const l = D.makeLine(g);
            p.lines[l.id] = l;
            return l.id;
          });
          if (replacing) t.refs.splice(replaceIndex, 1, ...refs);
          else t.refs.push(...refs);
          D.clean(p);
          d.close();
          redraw();
          toast(replacing ? '已替换当前场景的赠品' : '已加入 ' + refs.length + ' 款赠品，请核对备货明细');
        };
        if (matches.some((m) => m.length)) {
          modal(
            '选择备货方式',
            `<p>以下赠品已在本活动使用。共用数量只统计一次，独立备货需要重新填写数量。</p>` +
              matches
                .map((m, i) =>
                  m.length
                    ? `<label class="stack">${html(gifts[i].name)}<select name="choice${i}">${m.map((l) => `<option value="${l.id}">共用 · ${html(useText(p, l))} · ${num(l.qty)} 件</option>`).join('')}<option value="new">独立备货</option></select></label>`
                    : '',
                )
                .join(''),
            '确认添加',
            commit,
          );
          return false;
        }
        commit();
      },
      'drawer',
    );
    const f = $('form', d),
      wrap = $('#choices', d);
    const render = () => {
      const v = formdata(f),
        results = lib.filter(
          (g) =>
            (!v.productType || v.productType === D.productType(g)) &&
            (!v.supplier || v.supplier === g.supplier) &&
            [g.name, g.id, g.model, g.supplierCode, g.shipperCode]
              .join(' ')
              .toLowerCase()
              .includes(v.search.trim().toLowerCase()),
        );
      $('#matches', d).textContent = `共 ${results.length} 款 · 点击图片可查看详情`;
      $('#chosen', d).textContent = `已选择 ${chosen.size} 款`;
      wrap.className = grid ? 'choices grid' : 'choices rows';
      wrap.innerHTML =
        results
          .map((g) => {
            const disabled = used.includes(g.id) ? '已在本坎级' : '';
            return `<div class="choice ${chosen.has(g.id) ? 'chosen' : ''} ${disabled ? 'disabled' : ''}"><button class="preview" type="button" data-gift="${html(g.id)}">${photo(g)}${D.images(g).length > 1 ? `<span class="gift-img-count">${D.images(g).length} 张</span>` : ''}</button><label><input type="checkbox" value="${html(g.id)}" ${disabled ? 'disabled' : ''} ${chosen.has(g.id) ? 'checked' : ''}><span><strong>${html(g.name)}</strong><small>${html(g.supplier)} · ${html(g.id)}</small><small>${html(D.productType(g))} · ${html(g.model)}</small>${disabled ? badge(disabled) : lines(p).some((l) => l.gift.id === g.id) ? '<small class="hint">可共用备货</small>' : ''}</span></label></div>`;
          })
          .join('') || '<div class="empty">未找到赠品，请更换关键词或筛选条件。</div>';
    };
    f.oninput = (e) => {
      if (e.target.type === 'checkbox') {
        if (replacing) chosen.clear();
        if (e.target.checked) chosen.add(e.target.value);
        else chosen.delete(e.target.value);
      }
      render();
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
  function detail(g, l) {
    modal(
      '赠品详情',
      `<div class="detail">${GiftGallery.strip(g)}<h2>${html(g.name)}</h2><p>${html(g.id)} · ${html(g.model)} · ${html(D.productType(g))}</p>${facts(
        [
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
          ...(!l && present(g.available) ? [['可用数量', num(g.available) + ' 件']] : []),
          ...(!l && present(g.rsp) ? [['零售价（含税）', money(+g.rsp)]] : []),
          ...(!l && present(g.cost) ? [['采购价（含税）', money(+g.cost)]] : []),
          ['发货商', l ? l.shipper : g.shipper],
          ['发货物料号', l ? l.material : g.shipperCode],
          ...(l ? [['物料号归属', D.ownerName(l)]] : []),
          ...(l
            ? [
                ['使用场景', useText(p, l)],
                ['备货数量', num(l.qty)],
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
      .map(({ s, t }) => s.name + ' ' + t.n + '听')
      .join('、');
  }
  const columns = [
    ['cost', '采购价（含税）'],
    ['rsp', '零售价 RSP'],
    ['available', '可用量'],
    ['qty', '预估量'],
    ['po', '剩余 PO'],
    ['alias', '美素赠品名称'],
    ['memo', '备注'],
  ];
  function cell(l, k, label, edit) {
    return edit
      ? `<input data-field="${k}" aria-label="${html(l.gift.name + ' ' + label)}" ${['cost', 'rsp', 'available', 'qty', 'po'].includes(k) ? 'inputmode="decimal" class="digits"' : ''} maxlength="${k === 'memo' ? 100 : k === 'alias' ? 48 : 36}" value="${html(l[k])}" placeholder="${['po', 'memo', 'available'].includes(k) ? '选填' : '必填'}" ${k === 'shipper' ? 'list="shipper-options"' : ''}>`
      : html(present(l[k]) ? l[k] : '—');
  }
  function deliveryCells(l, edit) {
    const brand = html(l.gift.supplier);
    const owner =
      edit && l.gift.supplier !== D.sfAccount
        ? `<select data-field="materialOwner" aria-label="${html(l.gift.name)} 物料号归属" required>
      <option value="">请选择归属</option>
      <option value="brand" ${l.materialOwner === 'brand' ? 'selected' : ''}>${brand}（品牌方）</option>
      <option value="sf" ${D.needsSF(l) ? 'selected' : ''}>顺丰</option></select>`
        : html(D.ownerName(l));
    return `<td><div class="delivery-fields">${cell(l, 'shipper', '发货商', edit)}${edit ? '' : '<br>'}${cell(l, 'material', '发货物料号', edit)}</div></td>
      <td>${owner}<small class="owner-hint">${ownerHint(l)}</small></td>`;
  }
  function ownerHint(l) {
    if (l.gift.supplier === D.sfAccount) return '随顺丰赠品一并审核';
    return D.needsSF(l) ? '由顺丰单独确认' : l.materialOwner === 'brand' ? '随品牌方审核' : '请核对发货用码';
  }
  function lineStatus(l) {
    return issue(l).length
      ? `<span class="bad">检查${issue(l).join('、')}</span>`
      : D.needsSF(l) && l.checks.sf?.ok === false
        ? '<span class="bad">顺丰已退回</span>'
        : l.checks.brand?.ok === false
          ? '<span class="bad">已退回</span>'
          : gap(l) && !l.checks.brand?.ok
            ? `<span class="warn">${gap(l)}</span>`
            : l.checks.brand?.ok
              ? '已确认供货'
              : '资料完整';
  }
  function stock() {
    const edit = canEdit();
    const ls = lines(p).filter(
      (l) =>
        (!stockFilter || uses(p, l.id).some((x) => x.s.id === stockFilter)) &&
        (!stockOnly ||
          issue(l).length ||
          (gap(l) && !l.checks.brand?.ok) ||
          Object.values(l.checks).some((c) => c.ok === false)),
    );
    $('#workspace').innerHTML =
      `<div class="box"><div class="section-title"><div class="actions"><h2>备货明细 <small>${ls.length} 笔</small></h2><select id="scene-filter" aria-label="筛选场景"><option value="">全部场景</option>${p.scenes.map((s) => `<option value="${s.id}" ${s.id === stockFilter ? 'selected' : ''}>${html(s.name)}</option>`).join('')}</select><label class="check"><input type="checkbox" id="only" ${stockOnly ? 'checked' : ''}>仅看异常</label></div>${edit ? btn('paste', '批量粘贴', '', '', 'copy') : ''}</div><datalist id="shipper-options">${opts(
        unique([
          '顺丰',
          ...D.library()
            .map((g) => g.shipper)
            .filter(Boolean),
        ]),
      )}</datalist><p class="instruction">物料号归属按实际用码选择。品牌方一并审核自有物料号，其他品牌使用顺丰物料号时由顺丰单独确认。共用行同步更新。</p>${table(
        [
          '赠品 / 对应场景',
          '发货商 / 发货物料号',
          '物料号归属',
          ...columns.slice(0, 4).map((x) => x[1]),
          '预估金额',
          '校验',
          ...columns.slice(4).map((x) => x[1]),
          '备货关系',
        ],
        ls.map(
          (l) =>
            `<tr data-line="${l.id}"><td><div class="product">${photo(l.gift)}<div>${link('inspect', html(l.gift.name), l.id)}<small>${html(l.gift.id)} · ${html(l.gift.supplier)}</small><small>${html(useText(p, l))}</small>${edit && uses(p, l.id).length > 1 ? link('relation', '调整共用备货', l.id) : ''}</div></div></td>${deliveryCells(l, edit)}${columns
              .slice(0, 4)
              .map(([k, n]) => `<td>${cell(l, k, n, edit)}</td>`)
              .join(
                '',
              )}<td class="subtotal">${money(D.amount(l))}</td><td class="line-status">${lineStatus(l)}</td>${columns
              .slice(4)
              .map(([k, n]) => `<td>${cell(l, k, n, edit)}</td>`)
              .join(
                '',
              )}<td>${uses(p, l.id).length > 1 ? '共用 ' + uses(p, l.id).length + ' 处' : '独立'} ${edit ? link('relation', '调整', l.id) : ''}</td></tr>`,
        ),
        '当前没有对应的备货记录',
        'stock',
      )}</div>`;
    $('#scene-filter').onchange = (e) => {
      stockFilter = e.target.value;
      stock();
    };
    $('#only').onchange = (e) => {
      stockOnly = e.target.checked;
      stock();
    };
    const wrap = $('.stock');
    wrap.addEventListener('change', (e) => {
      if (e.target.dataset.field === 'shipper')
        e.target.value = p.lines[e.target.closest('tr').dataset.line].shipper;
    });
    const mutate = (l, k, v) => {
      l[k] = k === 'shipper' && /^(SF|顺丰速运|顺丰快递)$/i.test(v.trim()) ? '顺丰' : v.trim();
      D.clearChanged(p, l);
    };
    wrap.oninput = (e) => {
      const el = e.target;
      if (!el.dataset.field) return;
      const tr = el.closest('tr'),
        l = p.lines[tr.dataset.line];
      mutate(l, el.dataset.field, el.value);
      $('.owner-hint', tr).textContent = ownerHint(l);
      $('.subtotal', tr).textContent = money(D.amount(l));
      $('.line-status', tr).innerHTML = lineStatus(l);
      mark();
    };
    const paste = (txt, r, c, sz = columns.length) => {
      const vals = txt
        .replace(/\r/g, '')
        .replace(/\n+$/, '')
        .split('\n')
        .map((x) => x.split('\t'));
      if (!txt.trim() || r + vals.length > ls.length || vals.some((v) => v.length + c > sz))
        throw Error('请检查粘贴内容，行数或列数超出当前可编辑范围');
      if (vals.some((v) => v.some((x) => x.length > 100))) throw Error('单元格内容过长，请检查后粘贴');
      vals.forEach((row, i) => row.forEach((v, j) => mutate(ls[r + i], columns[c + j][0], v)));
      mark();
      stock();
      toast(`已粘贴 ${vals.length} 行，请核对后保存`);
    };
    wrap.onpaste = (e) => {
      const el = e.target,
        txt = e.clipboardData.getData('text/plain');
      if (!el.dataset.field || !/[\n\t]/.test(txt)) return;
      e.preventDefault();
      if (el.dataset.field === 'materialOwner') return toast('请逐笔选择物料号归属');
      if (['shipper', 'material'].includes(el.dataset.field)) {
        const vals = txt.replace(/\r/g, '').replace(/\n+$/, '').split('\n');
        const start = ls.findIndex((l) => l.id === el.closest('tr').dataset.line);
        if (start + vals.length > ls.length || vals.some((v) => v.includes('\t') || v.length > 36))
          return toast('请粘贴单列发货资料，每行不超过 36 个字符');
        vals.forEach((v, i) => mutate(ls[start + i], el.dataset.field, v));
        mark();
        return stock();
      }
      try {
        paste(
          txt,
          ls.findIndex((l) => l.id === el.closest('tr').dataset.line),
          columns.findIndex((x) => x[0] === el.dataset.field),
        );
      } catch (err) {
        toast(err.message);
      }
    };
    wrap.onkeydown = (e) => {
      if (e.key === 'Enter' && e.target.dataset.field) {
        e.preventDefault();
        const nxt = e.target.closest('tr').nextElementSibling;
        if (nxt) $(`[data-field="${e.target.dataset.field}"]`, nxt).focus();
      }
    };
    const pb = $('[data-act=paste]');
    if (pb)
      pb.onclick = () =>
        modal(
          '批量粘贴备货数据',
          `<p>按当前列表顺序填写，可从 Excel 复制前 1 至 5 列。空单元格会清空对应值。</p><label>起始赠品<select name="start">${ls.map((l, i) => `<option value="${i}">${i + 1}. ${html(l.gift.name)} · ${html(useText(p, l))}</option>`).join('')}</select></label><label class="stack">采购价　零售价　可用量　预估量　剩余 PO<textarea name="values" required rows="6" placeholder="粘贴以制表符分隔的单元格"></textarea></label>`,
          '应用数据',
          (v) => paste(v.values, +v.start, 0, 5),
        );
    if (focusId) {
      const tr = $(`[data-line="${focusId}"]`);
      tr?.classList.add('flash');
      tr?.scrollIntoView({ block: 'center' });
      focusId = '';
    }
  }
  function relation(l) {
    const refs = uses(p, l.id),
      peers = lines(p).filter((a) => a.gift.id === l.gift.id && a !== l);
    if (refs.length === 1 && !peers.length) {
      toast('当前赠品仅使用一次，可在其他场景选用同款后共用');
      return;
    }
    modal(
      '调整备货关系',
      `<label>选择展示位置<select name="from">${refs.map(({ s, t }, i) => `<option value="${i}">${html(s.name)} · ${t.n} 听礼</option>`).join('')}</select></label><label class="stack">备货方式<select name="to">${refs.length > 1 ? '<option value="new">拆为独立备货，重新填写数量</option>' : ''}${peers.map((x) => `<option value="${x.id}">共用 ${html(useText(p, x))} · ${num(x.qty)} 件</option>`).join('')}</select></label><p>改为共用后沿用目标行的价格和数量。原行如不再被引用，将不再计入汇总。</p>`,
      '确定调整',
      (v) => {
        const ref = refs[+v.from];
        ref.t.refs[ref.i] = v.to === 'new' ? splitLine(l) : v.to;
        D.clean(p);
        redraw();
      },
    );
  }
  function goLine(id) {
    focusId = id;
    stockFilter = '';
    stockOnly = false;
    tab = 'stock';
    work();
  }
  function checkList() {
    const probs = D.problems(p);
    if (!probs.length) return true;
    modal(
      '请先补全选品信息',
      probs
        .map(
          (x) =>
            `<div class="row problem"><span>${html(x.msg)}</span>${link(x.id ? 'problemLine' : 'problemScene', '去处理', x.id || x.sid || '')}</div>`,
        )
        .join(''),
    );
    return false;
  }
  function confirmation() {
    const groups = D.brandProgress(p),
      approved = withChecks(p),
      sf = sfProgress(p);
    const rejected = tasks(p).filter((t) => t.check?.ok === false);
    const waiting = [];
    if (approved < groups.length) waiting.push(`${groups.length - approved} 家品牌方审核`);
    if (sf.done < sf.total) waiting.push(`顺丰确认 ${sf.total - sf.done} 笔物料号`);
    const desc = archive
      ? '历史版本仅可查阅。'
      : p.status === '草稿'
        ? '品牌方审核赠品、供货量和自有物料号。其他品牌使用的顺丰物料号由顺丰单独确认。'
        : rejected.length
          ? `${rejected.length} 笔已退回，请按意见修改后重新提交。未受影响的通过记录会保留。`
          : locked(p)
            ? '审核已完成，可导出备货汇总和活动图册。'
            : `还需${waiting.join('、')}。全部通过后即可导出。`;
    function checkCell(l, role) {
      const check = l.checks[role],
        isSF = role === 'sf',
        account = isSF ? D.sfAccount : l.gift.supplier;
      const status = check
        ? check.ok
          ? '已通过'
          : '已退回'
        : p.status === '草稿'
          ? '未提交'
          : p.status === '已退回'
            ? '待重提'
            : '待审核';
      const action =
        !archive && !check && p.status === '审核中'
          ? `<a href="csm-selection.html?view=review&plan=${p.id}&account=${encodeURIComponent(account)}&role=${role}">${isSF ? '顺丰确认' : '模拟审核'}</a>`
          : '';
      return `${badge(status)} ${action}<small>${html(check?.remark)}${present(check?.canSupply) ? ` · 可供 ${num(check.canSupply)} 件` : ''}</small><small>${html(check?.at)}</small>`;
    }
    function rank(l) {
      if (Object.values(l.checks).some((c) => c.ok === false)) return 0;
      return l.checks.brand?.ok && (!D.needsSF(l) || l.checks.sf?.ok) ? 2 : 1;
    }
    $('#workspace').innerHTML =
      `<section class="box"><div class="section-title"><h2>品牌方审核 <small>${approved} / ${groups.length} 家已通过</small>${sf.total ? `<small>顺丰物料号 ${sf.done} / ${sf.total} 笔已确认</small>` : ''}</h2>${!archive && D.exportable(p) ? `<a href="csm-selection.html?view=export&plan=${p.id}&month=${p.month}">导出资料 ${icon('next')}</a>` : ''}</div><div class="note ${rejected.length ? 'amber' : ''}">${desc}</div>` +
      table(
        ['品牌方', '赠品 / 使用场景', '发货商 / 物料号', '预估量', '品牌方审核', '物料号确认', '操作'],
        lines(p)
          .sort((a, b) => rank(a) - rank(b))
          .map(
            (l) =>
              `<tr><td>${html(l.gift.supplier)}</td><td>${html(l.alias)}<small>${html(useText(p, l))}</small></td><td>${html(l.shipper)}<small>${html(l.material)} · ${html(D.ownerName(l))}物料号</small></td><td>${num(l.qty)}</td><td>${checkCell(l, 'brand')}</td><td>${D.needsSF(l) ? checkCell(l, 'sf') : l.materialOwner ? '随品牌方审核' : '待选择归属'}</td><td>${link('goLine', rank(l) === 0 && canEdit() ? '去修改' : '查看明细', l.id)}</td></tr>`,
          ),
        '还未选择赠品',
      ) +
      '</section>';
  }
  function history(a) {
    const d = modal(
      '操作记录与版本',
      `<div class="actions">${[a, ...a.history.slice().reverse()].map((item) => btn('version', `V${item.version} · ${item.status}`, item.version)).join('')}</div><br>` +
        table(
          ['版本', '时间', '操作人', '操作内容'],
          a.log.map(
            (x) =>
              `<tr><td>V${x.version}</td><td>${x.at}</td><td>${html(x.who)}</td><td>${html(x.action)}</td></tr>`,
          ),
        ),
      null,
      null,
      'wide',
    );
    $$('[data-act=version]', d).forEach(
      (b) =>
        (b.onclick = () => {
          if (dirty) {
            $('.error', d).textContent = '请先保存当前修改';
            return;
          }
          d.close();
          if (+b.dataset.val === a.version) openPlan(a.id, 'confirm');
          else {
            archive = true;
            p = clone(a.history.find((x) => x.version === +b.dataset.val));
            tab = 'confirm';
            sid = p.scenes[0]?.id;
            stockFilter = '';
            stockOnly = false;
            work();
          }
        }),
    );
  }
  function reviews() {
    const plans = monthly().filter((a) => a.status !== '草稿');
    const all = plans.flatMap(tasks);
    const accounts = unique([...all.map((t) => t.who), ...D.library().map((g) => g.supplier), ...D.vendors]);
    const accountName = (who, role) =>
      who === D.sfAccount ? (role === 'sf' ? '顺丰 · 其他品牌物料号' : '顺丰 · 本品牌赠品') : who;
    const byPlan = (t) => !reviewFilter || t.p.id === reviewFilter;
    const can = (t) => t.p.status === '审核中' && !t.check;
    const status = (t) => (t.check ? (t.check.ok ? '已通过' : '已退回') : can(t) ? '待审核' : '待重提');
    if (!mineSelectedOnce && !q.get('account') && (!reviewAccount || reviewFilter)) {
      reviewAccount = all.find((t) => byPlan(t) && can(t))?.who || all.find(byPlan)?.who || reviewAccount;
    }
    if (!accounts.includes(reviewAccount)) reviewAccount = accounts[0];
    mineSelectedOnce = true;
    const dual = reviewAccount === D.sfAccount;
    const own = all.filter((t) => t.who === reviewAccount);
    const scoped = own.filter(byPlan);
    if (!dual) reviewRole = 'brand';
    else if (!['brand', 'sf'].includes(reviewRole))
      reviewRole = scoped.find(can)?.role || scoped[0]?.role || 'brand';
    const sf = reviewRole === 'sf';
    const batchText = sf ? '批量确认' : '批量通过';
    const mine = scoped.filter((t) => t.role === reviewRole);
    const ownPlans = plans.filter((a) => own.some((t) => t.p.id === a.id));
    function roleButton(role, label) {
      const count = scoped.filter((t) => t.role === role && can(t)).length;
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
      ? `<div class="tabs review-roles" aria-label="顺丰审核任务">${roleButton('brand', '本品牌赠品')}${roleButton('sf', '其他品牌物料号')}</div>`
      : '';
    const focused = ownPlans.find((a) => a.id === reviewFilter);
    const visible = mine.filter((t) => !reviewState || status(t) === reviewState);
    const pending = mine.filter(can).length;
    const other =
      focused?.status === '审核中' && !pending && (scoped.find(can) || all.find((t) => can(t) && byPlan(t)));
    selectedTask.clear();
    content.innerHTML =
      head(
        '品牌方赠品审核',
        sf
          ? '核对其他品牌使用的顺丰物料号与赠品、型号是否匹配。供货数量由对应品牌方确认。'
          : dual
            ? '顺丰作为赠品品牌方，审核自有赠品的资料、供货量和物料号。同一笔赠品只需审核一次。'
            : '核对本品牌的赠品资料、展示场景及供货数量。自有物料号一并审核，使用顺丰物料号时由顺丰确认号码。',
      ) +
      `<section class="box filters">${field('month', '选品月份', filters.month, 'month', 'required')}<label>审核账号（演示）<select id="account">${accounts.map((w) => `<option value="${html(w)}" ${reviewAccount === w ? 'selected' : ''}>${html(w)}${all.some((t) => t.who === w && can(t) && byPlan(t)) ? ' · 待审核' : ''}</option>`).join('')}</select></label><label>活动<select id="review-plan"><option value="">全部活动</option>${ownPlans.map((a) => `<option value="${a.id}" ${a.id === reviewFilter ? 'selected' : ''}>${html(a.name)} · V${a.version}</option>`).join('')}</select></label><label>审核状态<select id="review-status">${opts(['待审核', '已通过', '已退回', '待重提'], reviewState, '全部状态')}</select></label></section>` +
      `<section class="box">${roles}<div class="section-title"><h2>${html(dual ? (sf ? '顺丰物料号确认' : '顺丰赠品审核') : reviewAccount)} <small>${visible.length} 笔 · 待审核 ${pending} 笔</small></h2><div class="actions">${focused ? `<a href="csm-selection.html?plan=${focused.id}">返回业务查看进度</a>` : ''}${btn('batch', batchText, '', 'primary', '', 'disabled')}</div></div>` +
      (focused && locked(focused)
        ? `<div class="note">本活动的赠品审核和物料号确认均已完成。 <a href="csm-selection.html?view=export&month=${focused.month}&plan=${focused.id}">切换到业务导出资料 ${icon('next')}</a></div>`
        : other
          ? `<div class="note">当前列表没有待处理任务。${btn('switchPending', `切换到${html(accountName(other.who, other.role))}继续处理`, '', 'link')}</div>`
          : focused?.status === '已退回'
            ? '<div class="note amber">该活动已退回，业务修改并重提后继续审核。</div>'
            : '') +
      table(
        [
          '<input aria-label="全选待审核" type="checkbox" id="select-all" ' +
            (visible.some(can) ? '' : 'disabled') +
            '>',
          '活动 / 版本',
          '赠品 / 编码',
          sf ? '赠品品牌方' : '使用场景',
          sf ? '顺丰物料号' : '发货商 / 物料号',
          sf ? '发货商' : '可用量 / 预估量',
          '状态',
          '操作',
        ],
        visible.map((t, i) => {
          const { p: a, l } = t;
          const info = sf
            ? `<td>${html(l.gift.supplier)}</td><td><strong>${html(l.material)}</strong></td><td>${html(l.shipper)}</td>`
            : `<td>${html(useText(a, l))}</td><td>${html(l.shipper)}<small>${html(l.material)} · ${D.needsSF(l) ? '顺丰确认' : '本品牌确认'}</small></td><td>${num(l.available)} / ${num(l.qty)}${gap(l) ? `<small class="warn">${gap(l)}</small>` : ''}</td>`;
          return `<tr><td><input aria-label="勾选${html(l.alias)}" type="checkbox" data-task="${i}" ${can(t) ? '' : 'disabled'}></td><td>${html(a.name)}<small>${a.month} · V${a.version}</small></td><td><div class="product">${photo(l.gift)}<div>${html(sf ? l.gift.name : l.alias)}<small>${html(l.gift.id)} · ${sf ? html(l.gift.model) : 'RSP ' + money(+l.rsp)}</small></div></div></td>${info}<td>${badge(status(t))}</td><td>${link('reviewOne', can(t) ? (sf ? '确认物料号' : '审核') : '查看', i)}</td></tr>`;
        }),
        mine.length
          ? '当前筛选下没有记录，可切换审核状态查看其他结果。'
          : '当前账号在所选范围内没有审核记录。',
      ) +
      '</section>';
    $$('[data-act=reviewRole]').forEach((b) => (b.onclick = () => switchAccount(D.sfAccount, b.dataset.val)));
    function switchAccount(who, role = '') {
      reviewRole = role;
      reviewAccount = who;
      if (!all.some((t) => t.who === who && byPlan(t))) reviewFilter = '';
      reviewState = '待审核';
      localStorage.setItem('csm-demo-supplier', who);
      reviews();
    }
    const nextBrand = $('[data-act=switchPending]');
    if (nextBrand) nextBrand.onclick = () => switchAccount(other.who, other.role);
    $('#account').onchange = (e) => switchAccount(e.target.value);
    $('#review-plan').onchange = (e) => {
      reviewFilter = e.target.value;
      reviews();
    };
    $('#review-status').onchange = (e) => {
      reviewState = e.target.value;
      reviews();
    };
    $('input[name=month]').onchange = (e) => {
      if (e.target.value) {
        filters.month = e.target.value;
        reviewFilter = '';
        reviews();
      }
    };
    function selected() {
      selectedTask = new Set($$('[data-task]:checked').map((el) => visible[+el.dataset.task]));
      const b = $('[data-act=batch]');
      b.disabled = !selectedTask.size;
      b.textContent = selectedTask.size ? `${batchText}（${selectedTask.size}）` : batchText;
      $('#select-all').checked = selectedTask.size > 0 && selectedTask.size === visible.filter(can).length;
      $('#select-all').indeterminate = selectedTask.size > 0 && !$('#select-all').checked;
    }
    $('#select-all').onchange = (e) => {
      $$('[data-task]:not(:disabled)').forEach((el) => (el.checked = e.target.checked));
      selected();
    };
    $$('[data-task]').forEach((el) => (el.onchange = selected));
    function record(set, ok, reason = '', supply = '') {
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
        D.decide(x, l, ok, reason, supply, D.time(), t.role);
        log(
          x,
          sf
            ? `${ok ? '确认物料号' : '退回物料号'} · ${l.gift.name} · ${l.material} ${reason}`
            : `${ok ? '审核通过' : '退回'} · ${l.alias} ${reason}${present(supply) ? '，可供 ' + supply + ' 件' : ''}`,
          accountName(reviewAccount, t.role),
        );
        D.refreshStatus(x);
      }
      store(next);
      if (!ok) reviewState = '已退回';
      if (
        !reviewFilter &&
        new Set(set.map((t) => t.p.id)).size === 1 &&
        !next.plans.some(
          (a) =>
            a.month === filters.month &&
            a.status === '审核中' &&
            tasks(a).some((t) => !t.check && t.who === reviewAccount),
        )
      )
        reviewFilter = set[0].p.id;
      reviews();
      toast(ok ? '审核结果已保存' : '已退回业务修改');
    }
    $('[data-act=batch]').onclick = () => {
      const picked = [...selectedTask],
        risk = sf ? [] : picked.filter((t) => gap(t.l));
      modal(
        batchText,
        sf
          ? `<p>确认以下 ${picked.length} 笔顺丰物料号与对应赠品一致？</p>` +
              table(
                ['赠品名称', '型号', '顺丰物料号'],
                picked.map(
                  ({ l }) =>
                    `<tr><td>${html(l.gift.name)}</td><td>${html(l.gift.model)}</td><td>${html(l.material)}</td></tr>`,
                ),
              )
          : `<p>确认 ${html(reviewAccount)} 的 ${picked.length} 笔赠品资料及本品牌物料号无误，且均可满足供货？${picked.some((t) => D.needsSF(t.l)) ? '其他品牌使用的顺丰物料号由顺丰单独确认。' : ''}</p>${risk.length ? `<div class="note amber">${risk.map((t) => html(t.l.alias) + ' · ' + gap(t.l)).join('<br>')}</div><label class="check"><input type="checkbox" required>我确认以上赠品均可满足预估供货量</label>` : ''}`,
        sf ? '确认物料号' : '确认通过',
        () => record(picked, true, risk.length ? '已核对缺口，可满足供货' : ''),
      );
    };
    $$('[data-act=reviewOne]').forEach(
      (b) =>
        (b.onclick = () => {
          const t = visible[+b.dataset.val],
            { l, check } = t;
          const d = modal(
            sf ? '顺丰物料号确认' : '赠品审核',
            `<div class="product review-photo">${GiftGallery.strip(l.gift)}<div><h3>${html(l.alias)}</h3><p>${html(l.gift.name)} · ${html(l.gift.model)}</p></div></div>${facts(
              [
                ['活动', t.p.name + ' · ' + t.p.month],
                ['赠品编码', l.gift.id],
                ...(!sf ? [['使用场景', useText(t.p, l)]] : []),
                ['品牌方', l.gift.supplier],
                ['产品类型', D.productType(l.gift)],
                ...(!sf && l.gift.supplierCode ? [['供应商物料号', l.gift.supplierCode]] : []),
                ['发货商', l.shipper],
                [sf ? '顺丰物料号' : '发货物料号', l.material],
                ...(!sf
                  ? [
                      ['物料号确认方', D.needsSF(l) ? '顺丰（另行确认）' : D.ownerName(l)],
                      ['零售价', money(+l.rsp)],
                      ['可用量 / 预估量', num(l.available) + ' / ' + num(l.qty) + ' 件'],
                    ]
                  : []),
                ...(check
                  ? [
                      ['审核结果', status(t)],
                      ['意见', check.remark],
                      ...(!sf && present(check.canSupply) ? [['可供数量', check.canSupply]] : []),
                      ['时间', check.at],
                    ]
                  : []),
              ],
            )}${can(t) ? (sf ? `<label>确认结果<select name="decision" required><option value="">请选择</option><option value="ok">通过，顺丰物料号与赠品匹配</option><option value="reject">退回，请业务核实物料号</option></select></label><label class="stack">确认意见（退回必填）<textarea name="reason" maxlength="160"></textarea></label>` : `${gap(l) ? `<div class="note amber">${gap(l)}，请核对实际供货能力。</div>` : ''}<label>审核结果<select name="decision" required><option value="">请选择</option><option value="ok">通过，资料无误且可满足供货</option><option value="reject">退回，无法满足供货或资料有误</option></select></label><div id="supply" hidden>${field('supply', '可供数量', '', 'number', 'min="0" max="99999999"')}</div><label class="stack">审核意见（退回必填）<textarea name="reason" maxlength="160"></textarea></label>`) : ''}`,
            can(t) ? (sf ? '提交确认结果' : '提交审核结果') : null,
            (v) => {
              if (v.decision === 'reject' && !v.reason.trim()) throw Error('请填写退回原因');
              if (!sf && v.decision === 'reject' && !D.validNumber('available', v.supply))
                throw Error('请填写可供数量');
              record([t], v.decision === 'ok', v.reason.trim(), v.decision === 'reject' ? v.supply : '');
            },
          );
          if (can(t) && !sf)
            $('select', d).onchange = (e) => {
              $('#supply', d).hidden = e.target.value !== 'reject';
              $('input[name=supply]', d).disabled = e.target.value !== 'reject';
            };
        }),
    );
  }
  function exportView(id = '') {
    const focus = db.plans.find((a) => a.id === id);
    if (focus) filters.month = focus.month;
    const rows = monthly(),
      ready = rows.filter(D.exportable);
    const only = id && ready.some((a) => a.id === id);
    content.innerHTML =
      head(
        '导出资料',
        '品牌方审核通过、其他品牌使用的顺丰物料号全部确认后，可导出备货汇总和活动图册。',
        `<a class="button" href="csm-selection.html?month=${encodeURIComponent(filters.month)}">${icon('back')} 返回活动选品</a>`,
      ) +
      `<section class="box"><div class="section-title"><div class="actions"><input type="month" aria-label="选品月份" id="outMonth" value="${html(filters.month)}"><h2>可导出 ${ready.length} / ${rows.length} 场</h2></div><div class="actions">${btn('summary', '导出备货汇总', '', 'primary', 'down')}${btn('albumMonth', '预览活动图册', '', '', 'book')}</div></div>` +
      `<div id="outStats" class="note"></div>` +
      table(
        [
          '<input type="checkbox" id="outAll" aria-label="全选已通过活动">',
          '活动名称 / 代码',
          '版本',
          '审核进度',
          '状态',
          '备货笔数',
          '预估量（件）',
          '预估金额',
          '操作',
        ],
        rows.map((a) => {
          const eligible = ready.includes(a),
            st = stats(lines(a));
          return `<tr><td><input type="checkbox" data-out="${a.id}" aria-label="选择${html(a.name)}" ${eligible ? (!id || (only && a.id === id) ? 'checked' : '') : 'disabled'}></td><td>${html(a.name)}<small>${html(a.code)}</small></td><td>V${a.version}</td><td>${progress(a)}</td><td>${badge(a.status)}</td><td>${lines(a).length}</td><td>${num(st.qty)}</td><td>${money(st.amount)}</td><td><a href="csm-selection.html?plan=${a.id}">${eligible ? '查看明细' : a.status === '草稿' ? '继续选品' : a.status === '已退回' ? '修改重提' : '跟进审核'}</a></td></tr>`;
        }),
        '该月还没有选品活动',
      ) +
      '<div class="bottomnote">Excel 按独立备货行统计。图册保留各场景的展示位置，预览后可打印或另存为 PDF。</div></section>';
    const choose = () => ready.filter((a) => $$('[data-out]:checked').some((el) => el.dataset.out === a.id));
    const all = $('#outAll'),
      excel = $('[data-act=summary]'),
      book = $('[data-act=albumMonth]');
    function update() {
      const arr = choose(),
        st = stats(arr.flatMap(lines));
      all.disabled = !ready.length;
      all.checked = !!arr.length && arr.length === ready.length;
      all.indeterminate = !!arr.length && !all.checked;
      excel.disabled = book.disabled = !arr.length;
      $('#outStats').textContent = arr.length
        ? `已选 ${arr.length} 场活动　·　${arr.flatMap(lines).length} 笔备货　·　预估 ${num(st.qty)} 件　·　预估金额 ${money(st.amount)}`
        : !ready.length
          ? '本月暂无审核通过的活动。'
          : id && !only
            ? '指定的活动尚未通过审核，请先完成审核或勾选其他已通过的活动。'
            : '请勾选要导出的活动。';
    }
    all.onchange = () => {
      $$('[data-out]:not(:disabled)').forEach((el) => (el.checked = all.checked));
      update();
    };
    $$('[data-out]').forEach((el) => (el.onchange = update));
    $('#outMonth').onchange = (e) => {
      if (e.target.value) {
        filters.month = e.target.value;
        exportView();
      }
    };
    excel.onclick = () => exportFile(choose());
    book.onclick = () => album(choose());
    update();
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
      toast('请先完成当前版本的品牌方审核及所需的顺丰物料号确认');
      return false;
    }
    return true;
  }
  async function exportFile(arr) {
    if (!allowed(arr)) return;
    if (
      arr
        .flatMap(lines)
        .some((l) =>
          ['qty', 'cost', 'available', 'rsp', 'po'].some((k) => present(l[k]) && !D.validNumber(k, l[k])),
        )
    )
      return toast('备货数据含格式错误，请修正价格或数量后再导出');
    if (!arr.flatMap(lines).length) return toast('请先选择赠品');
    try {
      toast('正在生成带图 Excel…');
      await SelectionExport.download(arr);
      toast('已生成备货表，请查看浏览器下载');
    } catch (e) {
      toast('导出失败：' + e.message);
    }
  }
  function album(arr) {
    if (!allowed(arr)) return;
    const pages = SelectionExport.album(arr);
    if (!pages.length) return toast('请先选择赠品');
    const d = modal(
      `活动图册 · ${pages.length} 页`,
      `<div class="row albumTools"><span>按场景及坎级排版，展示价格为 RSP</span>${btn('print', '打印 / 另存 PDF', '', 'primary', 'print')}</div><div class="sheets">${pages.join('')}</div>`,
      null,
      null,
      'album',
    );
    $('[data-act=print]', d).onclick = async () => {
      if (!allowed(arr)) return;
      const print = document.createElement('div');
      print.id = 'printing';
      print.innerHTML = pages.join('');
      document.body.append(print);
      await Promise.all($$('img', print).map((img) => img.decode().catch(() => {})));
      window.addEventListener('afterprint', () => print.remove(), { once: true });
      window.print();
    };
  }
  function atRef(val) {
    const [n, i] = val.split('|').map(Number);
    const t = currentT(n);
    return { t, i, l: p.lines[t.refs[i]] };
  }
  function back() {
    if (dirty)
      return confirmAction('放弃未保存的修改？', '返回清单后将恢复到上次保存的版本。', '放弃并返回', list);
    list();
  }
  function act(a, v, b) {
    const find = (id) => db.plans.find((x) => x.id === id);
    switch (a) {
      case 'close':
        return b.closest('dialog').close();
      case 'open':
        return openPlan(v);
      case 'more':
        return more(find(v));
      case 'new':
        return newPlan();
      case 'copyLast':
        return newPlan('', null, true);
      case 'copyNext':
        return newPlan('', find(v));
      case 'reset':
        filters = { month: '2026-12', keyword: '', brand: '', status: '' };
        return list();
      case 'singleAlbum':
        return album([find(v)]);
      case 'singleExcel':
        return exportFile([find(v)]);
      case 'album':
        return album([p]);
      case 'excel':
        return exportFile([p]);
      case 'back':
        return back();
      case 'history':
        return history(find(v));
      case 'tab':
        tab = v;
        return work();
      case 'scene':
        sid = v;
        return showScene();
      case 'goLine':
        return goLine(v);
      case 'issues':
        stockOnly = true;
        stockFilter = '';
        tab = 'stock';
        return work();
      case 'problemLine':
        b.closest('dialog').close();
        return goLine(v);
      case 'problemScene':
        b.closest('dialog').close();
        sid = v;
        tab = 'scene';
        return work();
      case 'inspect':
        return detail(p.lines[v].gift, p.lines[v]);
      case 'detail': {
        const { l } = atRef(v);
        return detail(l.gift, l);
      }
      case 'revise':
        return confirmAction(
          '新建修订版',
          `保留 V${p.version} 的审核记录。新版本需重新审核赠品并确认相关物料号，期间该活动暂停导出。`,
          '创建修订版',
          () => {
            tab = 'scene';
            change(D.revise);
          },
        );
      case 'recall':
        return confirmAction(
          '撤回修改',
          '尚未完成的任务将暂停，重新提交时保留未受影响的审核结果。',
          '撤回',
          () => {
            tab = 'scene';
            change((x) => {
              x.status = '草稿';
              log(x, '业务撤回');
            });
          },
        );
    }
    if (!p || !canEdit()) return;
    switch (a) {
      case 'addScene':
      case 'editScene':
      case 'copyScene':
        return sceneDialog(a);
      case 'delScene':
        return confirmAction(
          '删除场景',
          `删除“${sceneNow().name}”及仅此场景使用的备货行，其他共用量保留。`,
          '删除',
          () => {
            p.scenes = p.scenes.filter((s) => s.id !== sid);
            sid = p.scenes[0]?.id;
            D.clean(p);
            redraw();
          },
        );
      case 'tierNew':
        return tierDialog();
      case 'tierEdit':
        return tierDialog(v);
      case 'delTier':
        return confirmAction('删除坎级', `将移除本场景的 ${v} 听礼和该坎级下的选品。`, '删除', () => {
          b.closest('dialog').close();
          const s = sceneNow();
          s.tiers = s.tiers.filter((t) => t.n !== +v);
          D.clean(p);
          redraw();
        });
      case 'pick':
        return picker(currentT(v));
      case 'replace': {
        const { t, i } = atRef(v);
        return picker(t, i);
      }
      case 'remove': {
        const { t, i, l } = atRef(v);
        return confirmAction(
          '移除赠品',
          `从当前坎级移除“${l.alias}”${uses(p, l.id).length === 1 ? '并删除对应备货行' : '，保留其他场景的共用量'}。`,
          '移除',
          () => {
            t.refs.splice(i, 1);
            D.clean(p);
            redraw();
          },
        );
      }
      case 'left':
      case 'right': {
        const { t, i } = atRef(v);
        const j = i + (a === 'left' ? -1 : 1);
        if (j >= 0 && j < t.refs.length) {
          [t.refs[i], t.refs[j]] = [t.refs[j], t.refs[i]];
          redraw();
        }
        return;
      }
      case 'relation':
        return relation(p.lines[v]);
      case 'save':
        change((x) => {
          if (x.status !== '已退回') x.status = '草稿';
          log(x, '保存草稿');
        });
        return toast('草稿已保存');
      case 'submit':
        if (!checkList()) return;
        {
          const n = lines(p).filter((l) => gap(l) && !l.checks.brand?.ok).length;
          return confirmAction(
            '提交审核',
            `共 ${lines(p).length} 笔备货，涉及 ${unique(lines(p).map((l) => l.gift.supplier)).length} 家品牌方。${sfProgress(p).total ? `其中 ${sfProgress(p).total} 笔为其他品牌使用顺丰物料号，需顺丰单独确认。` : '物料号均由品牌方确认。'}全部通过后即可导出。${n ? `其中 ${n} 笔存在缺口或可用量未填，需要品牌方确认可供货。` : ''}`,
            '提交审核',
            () => {
              tab = 'confirm';
              change((x) => {
                D.submit(x);
                log(x, '提交审核');
              });
              toast(locked(p) ? '资料未变更，原审核结果有效' : '审核任务已分发');
            },
          );
        }
    }
  }
  document.addEventListener('click', (e) => {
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
      else if (output) exportView(q.get('plan'));
      else if (id) openPlan(id, tab);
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
