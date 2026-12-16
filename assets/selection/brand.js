const $ = (s) => document.querySelector(s),
  esc = (s) =>
    String(s ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
const vendors = Selection.vendors;
// The management page always starts with a cross-brand view. Confirmation accounts stay separate.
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

// Static prototype of one server-side save. Codes are shared across brands and never come from the form.
// Re-read on create under the same lock as edits, so two tabs cannot allocate the same sequence.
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
    let last = 0;
    if (!id) {
      for (const gift of live) {
        const match = /^BG(\d+)$/.exec(gift.id);
        if (match) last = Math.max(last, Number(match[1]));
      }
      if (last + records.length > 99999999) throw Error('统一赠品编码已用完，请联系管理员。');
    }
    const updated = Selection.time();
    const saved = records.map((record, i) => ({
      ...original,
      ...record,
      supplier: owner,
      id: id || 'BG' + String(last + i + 1).padStart(8, '0'),
      status: statusOnly ? record.status : original?.status || '已上架',
      updated,
    }));
    if (id && !statusOnly) {
      delete saved[0].category;
      delete saved[0].subtype;
    }
    const next = id ? live.map((g) => (g.id === id ? saved[0] : g)) : [...saved, ...live];
    // The single write commits the records and their numbers together. Failure consumes no number.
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
    type = filter.elements.productType;
  const types = Selection.unique(visible.map(Selection.productType).filter(Boolean)).sort((a, b) =>
    a.localeCompare(b, 'zh-CN'),
  );
  const options = (items) => items.map((t) => `<option>${esc(t)}</option>`).join('');
  const chosenType = type.value;
  type.innerHTML = '<option value="">全部</option>' + options(types);
  type.value = types.includes(chosenType) ? chosenType : '';
  $('#typeChoices').innerHTML = options(Selection.unique([...types, ...Selection.productTypes]));
  const f = Object.fromEntries(new FormData(filter));
  filtered = visible.filter(
    (r) =>
      [r.name, r.model, r.id].join(' ').toLowerCase().includes(f.keyword.trim().toLowerCase()) &&
      (!f.productType || Selection.productType(r) === f.productType) &&
      (!f.shipper || r.shipper === f.shipper) &&
      (!f.status || r.status === f.status),
  );
  page = Math.min(page, Math.max(1, Math.ceil(filtered.length / 6)));
  render();
}
const price = (v) => (Selection.present(v) ? '¥' + Number(v).toFixed(2) : '—');
function render() {
  $('#count').textContent = `赠品列表（${filtered.length}）`;
  $('#page').textContent = `${page} / ${Math.max(1, Math.ceil(filtered.length / 6))}`;
  $('#prev').disabled = page <= 1;
  $('#next').disabled = page * 6 >= filtered.length;
  $('#rows').innerHTML =
    filtered
      .slice((page - 1) * 6, page * 6)
      .map(
        (
          r,
        ) => `<tr><td><div style="display:flex;gap:12px;align-items:center"><button type="button" class="gift-cover" data-act="photos" data-id="${esc(r.id)}" aria-label="预览${esc(r.name)}的${Selection.images(r).length}张图片"><img class="thumb" src="${esc(Selection.image(r))}" alt="${esc(r.name)}">${Selection.images(r).length > 1 ? `<span>${Selection.images(r).length} 张</span>` : ''}</button><div>${esc(r.name)}<div class="sub gift-code">${esc(r.id)}</div></div></div></td><td>${esc(Selection.productType(r))}<div class="sub">${esc(r.model)}</div></td>
  <td>${esc(r.supplier)}</td><td>${esc(r.available ?? '') || '—'}</td><td>${price(r.rsp)}<div class="sub">${price(r.cost)}</div></td>
  <td>${esc(r.shipper || '—')}<div class="sub">${esc(r.shipperCode || '—')}</div></td><td><span class="tag ${r.status === '已下架' ? 'off' : ''}">${esc(r.status)}</span></td><td>${esc(r.updated)}</td>
  <td><button class="action" data-act="view" data-id="${esc(r.id)}">查看</button>${ownsGift(r)
    ? `<button class="action" data-act="edit" data-id="${esc(r.id)}">编辑</button><button class="action" data-act="toggle" data-id="${esc(r.id)}">${r.status === '已上架' ? '下架' : '上架'}</button>`
    : vendors.includes(r.supplier) ? `<button class="action" data-act="switch" data-id="${esc(r.id)}">切换至该品牌</button>` : ''}</td></tr>`,
      )
      .join('') ||
    '<tr><td colspan="9" style="text-align:center;padding:60px;color:#677286">暂无符合条件的赠品，请调整查询条件或切换品牌方账号。</td></tr>';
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
  if (b.dataset.act === 'photos') {
    GiftGallery.open(Selection.images(r), 0, r.name);
    return;
  }
  if (b.dataset.act === 'switch') return switchAccount(r.supplier);
  if (b.dataset.act === 'toggle') {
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
  const error = BrandUpload.validate(r);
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
  notify(current ? '赠品资料已保存' : `已保存并上架，统一赠品编码 ${saved[0].id}`);
};
$('#export').onclick = () => {
  query();
  if (!filtered.length) {
    notify('暂无可导出的赠品');
    return;
  }
  const columns = [
    ['id', '统一赠品编码'],
    ...Object.entries(BrandUpload.columns),
    ['photoCount', '产品图片数量'],
    ['status', '状态'],
    ['updated', '更新时间'],
  ];
  const cell = (v) =>
    '"' +
    String(v ?? '')
      .replace(/^[=+@-]/, "'$&")
      .replace(/"/g, '""') +
    '"';
  let csv =
    '\uFEFF' +
    [
      columns.map((x) => cell(x[1])).join(','),
      ...filtered.map((r) =>
        columns.map(([k]) => cell(k === 'photoCount' ? Selection.images(r).length : r[k])).join(','),
      ),
    ].join('\r\n');
  let a = document.createElement('a'),
    url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.href = url;
  a.download = '品牌方赠品查询结果.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  notify('已导出查询结果');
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
  $('#statusGift').textContent = r.name + '（' + r.id + '）';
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
