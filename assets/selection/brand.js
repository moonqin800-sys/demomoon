const $ = (s) => document.querySelector(s),
  esc = (s) =>
    String(s ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
const vendors = Selection.vendors;
// Pass the demo account to confirmation, never the management search filter.
const reviewLink = $('a[href*="view=review"]');
let activeSupplier = '';
const canViewGift = (r) => !!r && (!activeSupplier || r.supplier === activeSupplier);
const ownsGift = (r) => !!activeSupplier && canViewGift(r);
$('#filters').elements.shipper.innerHTML =
  '<option value="">全部</option>' + vendors.map((v) => `<option>${esc(v)}</option>`).join('');
let savedState = localStorage.getItem('brand-gifts-v1'),
  data = Selection.library();
let filtered = [],
  page = 1,
  current = null,
  readonly = false;
let toastTimer;
function notify(t) {
  clearTimeout(toastTimer);
  $('#toast').textContent = t;
  $('#toast').hidden = false;
  toastTimer = setTimeout(() => ($('#toast').hidden = true), 3500);
}

// Re-read under the same lock as edits so two uploads cannot bypass duplicate checking.
async function saveGifts(records, { id, statusOnly = false, button, error }) {
  if (button.disabled) return null;
  const owner = activeSupplier,
    base = savedState;
  const commit = () => {
    const stored = localStorage.getItem('brand-gifts-v1');
    if (stored !== base && id) throw Error('赠品库已在其他页面更新，请关闭并重新打开后再修改。');
    const live = stored === base ? data : Selection.library();
    const original = id ? live.find((g) => g.id === id) : null;
    if (!vendors.includes(owner) || owner !== activeSupplier || (id && (!ownsGift(original) || records.length !== 1)))
      throw Error('赠品或品牌方账号已变化，请重新操作。');
    if (!statusOnly) {
      const seen = new Set(live.filter((g) => ownsGift(g) && g.id !== id).map(BrandUpload.identity));
      for (const record of records) {
        const key = BrandUpload.identity(record);
        if (seen.has(key)) throw Error(`本品牌已有相同名称和型号的产品「${record.name}」，请编辑原赠品。`);
        seen.add(key);
      }
    }
    const updated = Selection.time();
    const saved = records.map((record) => ({
      ...original,
      ...record,
      supplier: owner,
      // This storage key survives material changes and is never a business code.
      id: id || Selection.uid(),
      status: statusOnly ? record.status : original?.status || (Selection.images(record).length ? '已上架' : '已下架'),
      created: original ? original.created : updated,
      updated,
    }));
    if (id && !statusOnly) {
      if (original.shipper !== saved[0].shipper || original.shipperCode !== saved[0].shipperCode)
        delete saved[0].materialOwner;
      delete saved[0].category;
      delete saved[0].subtype;
    }
    const next = id ? live.map((g) => (g.id === id ? saved[0] : g)) : [...saved, ...live];
    const serialized = JSON.stringify(next);
    localStorage.setItem('brand-gifts-v1', serialized);
    data = next;
    savedState = serialized;
    return saved;
  };
  const dialog = button.closest('dialog'),
    label = button.textContent;
  const preventClose = (event) => event.preventDefault();
  dialog.addEventListener('cancel', preventClose);
  dialog.setAttribute('aria-busy', 'true');
  for (const child of dialog.children) child.inert = true;
  button.disabled = true;
  button.textContent = '保存中…';
  try {
    return navigator.locks ? await navigator.locks.request('brand-gifts-v1', commit) : commit();
  } catch (e) {
    const msg = e.name === 'QuotaExceededError' ? '浏览器存储空间不足，请缩小图片后重试。' : e.message;
    if (error) error.textContent = msg;
    else notify(msg);
    return null;
  } finally {
    dialog.removeEventListener('cancel', preventClose);
    dialog.removeAttribute('aria-busy');
    for (const child of dialog.children) child.inert = false;
    button.textContent = label;
    button.disabled = false;
  }
}
function query() {
  const filter = $('#filters'),
    visible = data.filter(canViewGift),
    supplier = filter.elements.supplier,
    type = filter.elements.productType;
  const options = (items) => items.map((t) => `<option>${esc(t)}</option>`).join('');
  if (!activeSupplier) {
    const chosenBrand = supplier.value;
    const brands = Selection.unique([...vendors, ...data.map((g) => g.supplier).filter(Boolean)]);
    supplier.innerHTML = '<option value="">全部</option>' + options(brands);
    supplier.value = brands.includes(chosenBrand) ? chosenBrand : '';
  }
  const scoped = activeSupplier || !supplier.value ? visible : visible.filter((r) => r.supplier === supplier.value);
  const types = Selection.unique(scoped.map(Selection.productType).filter(Boolean)).sort((a, b) =>
    a.localeCompare(b, 'zh-CN'),
  );
  const chosenType = type.value;
  type.innerHTML = '<option value="">全部</option>' + options(types);
  type.value = types.includes(chosenType) ? chosenType : '';
  const f = Object.fromEntries(new FormData(filter));
  const results = scoped.filter(
    (r) =>
      [r.shipperCode, r.name, r.model].join(' ').toLowerCase().includes(f.keyword.trim().toLowerCase()) &&
      (!f.productType || Selection.productType(r) === f.productType) &&
      (!f.shipper || r.shipper === f.shipper) &&
      (!f.status || r.status === f.status),
  );
  filtered = results.filter((r) => !f.missing || missingImage(r) === (f.missing === 'yes'));
  renderSummary(results);
  page = Math.min(page, Math.max(1, Math.ceil(filtered.length / 6)));
  render();
}
const missingImage = (g) => !Selection.images(g).length;
function renderSummary(results) {
  const missing = results.filter(missingImage).length;
  const noNumber = results.filter((r) => !r.shipperCode).length;
  $('#summary').innerHTML = `
    <div><strong>${results.length}</strong>赠品总数</div>
    <div><strong class="published">${results.filter((r) => r.status === '已上架').length}</strong>已上架</div>
    <button id="missingLink" class="${missing ? 'has-missing' : ''}" title="点击筛选缺图赠品" aria-pressed="${$('#filters').elements.missing.value === 'yes'}"><strong class="${missing ? 'missing' : ''}">${missing}</strong>缺少产品图</button>
    <div><strong class="${noNumber ? 'missing' : ''}">${noNumber}</strong>缺少物料号</div>`;
  $('#missingLink').onclick = () => {
    const field = $('#filters').elements.missing;
    field.value = field.value === 'yes' ? '' : 'yes';
    $('#filters').requestSubmit();
  };
}
$('#filters').elements.missing.onchange = () => $('#filters').requestSubmit();
$('#audit').onclick = () => {
  query();
  const items = filtered.filter(missingImage);
  $('#auditResult').textContent = `已核查当前查询结果 ${filtered.length} 款赠品，${items.length} 款缺少产品图。`;
  $('#auditRows').innerHTML = items.length ? `<table><thead><tr><th>物料编号</th><th>产品名称</th><th>品牌方</th></tr></thead>
    <tbody>${items.map((g) => `<tr><td class="missing">${esc(g.shipperCode || '未填写')}</td><td>${esc(g.name)}</td><td>${esc(g.supplier)}</td></tr>`).join('')}</tbody></table>` : '';
  $('#showMissing').hidden = !items.length;
  $('#auditDialog').showModal();
};
for (const button of document.querySelectorAll('[data-close-audit]'))
  button.onclick = () => $('#auditDialog').close();
$('#showMissing').onclick = () => {
  $('#auditDialog').close();
  $('#filters').elements.missing.value = 'yes';
  $('#filters').requestSubmit();
};
const displayTime = (value) => esc(value || '—').replace(' ', '<br>');
const price = (v) => (Selection.present(v) ? '¥' + Number(v).toFixed(2) : '—');
function missingCover(gift) {
  const icon = `<svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.5"/>
    <path d="m4 17 5-4 4 3 3-3 4 4M20 2v5m0 3h.01"/>
  </svg>`;
  if (!ownsGift(gift))
    return `<span class="missing no-photo" title="缺少产品图，请切换至所属品牌后补充">${icon}缺图</span>`;
  return `<button type="button" class="missing no-photo" data-act="addImage" data-id="${esc(gift.id)}"
    title="点击补充产品图" aria-label="为${esc(gift.name)}补充产品图">${icon}缺图</button>`;
}
function render() {
  $('#count').textContent = `赠品列表（${filtered.length}）`;
  $('#page').textContent = `${page} / ${Math.max(1, Math.ceil(filtered.length / 6))}`;
  $('#prev').disabled = page <= 1;
  $('#next').disabled = page * 6 >= filtered.length;
  $('#rows').innerHTML =
    filtered
      .slice((page - 1) * 6, page * 6)
      .map((r) => `<tr><td class="material-no">${r.shipperCode ? esc(r.shipperCode) : '<span class="missing">未填写</span>'}</td>
  <td><div class="gift-name">${missingImage(r) ? missingCover(r) : `<button type="button" class="gift-cover" data-act="photos" data-id="${esc(r.id)}" aria-label="预览${esc(r.name)}的${Selection.images(r).length}张图片"><img class="thumb" src="${esc(Selection.image(r))}" alt="${esc(r.name)}">${Selection.images(r).length > 1 ? `<span>${Selection.images(r).length} 张</span>` : ''}</button>`}<span>${esc(r.name)}</span></div></td><td>${esc(Selection.productType(r))}<div class="sub">${esc(r.model)}</div></td>
  <td>${esc(r.supplier)}</td><td>${esc(r.available ?? '') || '—'}</td><td>${price(r.rsp)}<div class="sub">${price(r.cost)}</div></td>
  <td>${esc(r.shipper || '—')}</td><td><span class="tag ${r.status === '已下架' ? 'off' : ''}">${esc(r.status)}</span></td><td>${displayTime(r.created)}</td><td>${displayTime(r.updated)}</td>
  <td><button class="action" data-act="view" data-id="${esc(r.id)}">查看</button>${ownsGift(r)
    ? `<button class="action" data-act="edit" data-id="${esc(r.id)}">编辑</button><button class="action" data-act="toggle" data-id="${esc(r.id)}">${r.status === '已上架' ? '下架' : '上架'}</button>`
    : ''}</td></tr>`,
      )
      .join('') ||
    '<tr><td colspan="11" style="text-align:center;padding:60px;color:#677286">暂无符合条件的赠品，请调整查询条件或切换品牌方账号。</td></tr>';
}
function openEditor(id, view = false) {
  const gift = data.find((x) => x.id === id);
  if (id && !(view ? canViewGift(gift) : ownsGift(gift))) {
    notify('无权访问其他品牌的赠品');
    return;
  }
  current = id;
  readonly = view;
  const r = gift || { supplier: activeSupplier };
  BrandUpload.prepareEditor(r, view);
  BrandUpload.initPictures(r, view);
  $('#save').textContent = id ? '保存修改' : '保存并上架';
  $('#error').textContent = '';
  $('#modalTitle').textContent = view ? '赠品详情' : id ? '编辑赠品' : '上传赠品';
  $('#save').hidden = view;
  $('#cancel').textContent = view ? '关闭' : '取消';
  $('#modal').showModal();
  $('#modal .formbody').scrollTop = 0;
}
function startUpload(open) {
  if (activeSupplier) return open();
  const dialog = $('#chooseBrand');
  $('#uploadAccount').value = '';
  $('#chooseBrandForm').onsubmit = (e) => {
    e.preventDefault();
    const brand = $('#uploadAccount').value;
    if (!vendors.includes(brand)) return;
    dialog.close();
    switchAccount(brand);
    open();
  };
  dialog.showModal();
}
$('#cancelBrand').onclick = () => $('#chooseBrand').close();
$('#add').onclick = () => startUpload(() => openEditor(null));
if (location.hash === '#upload') {
  window.addEventListener('DOMContentLoaded', () => {
    $('#add').click();
    history.replaceState(null, '', location.pathname + location.search);
  });
}
$('#close').onclick = $('#cancel').onclick = () => $('#modal').close();
$('#filters').onsubmit = (e) => {
  e.preventDefault();
  page = 1;
  query();
};
$('#filters').onreset = () =>
  setTimeout(() => {
    page = 1;
    query();
  }, 0);
$('#prev').onclick = () => {
  page--;
  render();
};
$('#next').onclick = () => {
  page++;
  render();
};
$('#rows').onclick = (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const r = data.find((x) => x.id === b.dataset.id);
  if (!canViewGift(r)) {
    notify('无权操作其他品牌的赠品');
    return;
  }
  if (b.dataset.act === 'addImage' && ownsGift(r)) {
    openEditor(r.id);
    const add = $('#pictureGrid [data-pic="add"]');
    add?.scrollIntoView({ block: 'center' });
    add?.focus({ preventScroll: true });
    return;
  }
  if (b.dataset.act === 'photos') {
    GiftGallery.open(Selection.images(r), 0, r.name);
    return;
  }
  if (b.dataset.act === 'toggle') {
    if (r.status !== '已上架' && missingImage(r)) return notify('请先补充产品图再上架');
    showStatusConfirm(r);
  } else openEditor(r.id, b.dataset.act === 'view');
};
$('#editor').addEventListener('input', () => {
  $('#error').textContent = '';
});
$('#editor').onsubmit = async (e) => {
  e.preventDefault();
  if (readonly) return;
  if (current && !ownsGift(data.find((x) => x.id === current))) {
    notify('无权编辑其他品牌的赠品');
    return;
  }
  let r = Object.fromEntries(new FormData(e.target));
  r.supplier = activeSupplier;
  r = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.trim()]));
  const originalType = current && data.find((gift) => gift.id === current)?.productType;
  const error = BrandUpload.validate(r, originalType);
  if (error) {
    $('#error').textContent = error;
    return;
  }
  const pictures = BrandUpload.getPictures();
  if (!pictures) return;
  const saved = await saveGifts([{ ...r, ...pictures }], {
    id: current,
    button: $('#save'),
    error: $('#error'),
  });
  if (!saved) return;
  $('#modal').close();
  if (!current) {
    $('#filters').reset();
    page = 1;
  }
  query();
  notify(current ? '赠品资料已保存' : '赠品已保存并上架');
};
$('#export').onclick = async () => {
  query();
  if (!filtered.length) return notify('暂无可导出的赠品');
  const button = $('#export');
  const records = filtered;
  button.disabled = true;
  button.textContent = '打包中…';
  try {
    await SelectionExport.giftArchive(records, BrandUpload.columns);
    notify(`已按查询条件导出 ${records.length} 款赠品的表格和图片`);
  } catch (err) {
    notify('导出失败，' + err.message);
  } finally {
    button.disabled = false;
    button.textContent = '导出表格和图片';
  }
};
function syncLibrary() {
  if (
    !$('#modal').open &&
    !$('#statusDialog').open &&
    !$('#batchUpload').open &&
    savedState !== localStorage.getItem('brand-gifts-v1')
  ) {
    data = Selection.library();
    savedState = localStorage.getItem('brand-gifts-v1');
    query();
  }
}
window.addEventListener('storage', syncLibrary);
window.addEventListener('pageshow', syncLibrary);
for (const dialog of document.querySelectorAll('#modal, #batchUpload, #statusDialog')) {
  dialog.addEventListener('close', syncLibrary);
}
const brandOptions = vendors.map((v) => `<option>${esc(v)}</option>`).join('');
$('#supplierAccount').innerHTML = '<option value="">全部</option>' + brandOptions;
$('#uploadAccount').innerHTML = '<option value="">请选择品牌方</option>' + brandOptions;
function switchAccount(brand) {
  if (brand && !vendors.includes(brand)) return;
  $('#statusDialog').close();
  $('#modal').close();
  $('#batchUpload').close();
  activeSupplier = brand;
  $('#supplierAccount').value = brand;
  const filter = $('#filters');
  const supplier = document.createElement(brand ? 'input' : 'select');
  supplier.name = 'supplier';
  if (brand) {
    supplier.readOnly = true;
    supplier.defaultValue = brand;
  } else {
    supplier.onchange = () => filter.requestSubmit();
  }
  filter.elements.supplier.replaceWith(supplier);
  const url = new URL(reviewLink.href);
  if (brand) url.searchParams.set('account', brand);
  else url.searchParams.delete('account');
  reviewLink.href = url.href;
  $('#accountHint').textContent = brand
    ? '维护本品牌的赠品资料，每款可上传 1–3 张图片。上架后业务即可选用。'
    : '总管理账号可查看和导出所有品牌方的赠品。切换至具体品牌方后可维护赠品资料。';
  page = 1;
  query();
}
$('#supplierAccount').onchange = (e) => switchAccount(e.target.value);
switchAccount('');

let pendingStatus = null;
function showStatusConfirm(r) {
  if (!ownsGift(r)) return;
  const action = r.status === '已上架' ? '下架' : '上架';
  pendingStatus = { id: r.id, status: r.status, supplier: activeSupplier };
  $('#statusTitle').textContent = '确认' + action + '赠品';
  $('#statusGift').textContent = r.name + (r.shipperCode ? '（' + r.shipperCode + '）' : '');
  $('#statusDescription').textContent =
    action === '下架'
      ? '下架后，该赠品将不再出现在新的活动选品中。是否确认下架？'
      : '上架后，该赠品可用于新的活动选品。是否确认上架？';
  $('#statusConfirm').textContent = '确认' + action;
  $('#statusConfirm').style.background = action === '下架' ? 'var(--red)' : 'var(--brand)';
  $('#statusDialog').showModal();
}
$('#statusClose').onclick = $('#statusCancel').onclick = () => $('#statusDialog').close();
$('#statusDialog').addEventListener('close', () => (pendingStatus = null));
$('#statusConfirm').onclick = async () => {
  const p = pendingStatus,
    r = p && data.find((x) => x.id === p.id);
  if (!p || p.supplier !== activeSupplier || !ownsGift(r) || r.status !== p.status) {
    $('#statusDialog').close();
    notify('赠品状态或账号已变化，请重新操作');
    return;
  }
  const status = r.status === '已上架' ? '已下架' : '已上架';
  const saved = await saveGifts([{ status }], { id: r.id, statusOnly: true, button: $('#statusConfirm') });
  $('#statusDialog').close();
  if (!saved) return;
  query();
  notify(status === '已上架' ? '赠品已上架' : '赠品已下架');
};
