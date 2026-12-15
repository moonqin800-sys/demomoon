// Shared by the single-gift editor and the batch preview on the brand page.
const BrandUpload = (() => {
  // One ordered schema for the spreadsheet, editor and query export. Photos are separate files.
  const columns = {
    supplier: '品牌名称',
    name: '产品名称',
    model: '产品型号',
    productType: '产品类型',
    age: '适用年龄段',
    service: '售后电话',
    direct: '是否一件代发',
    shipper: '发货商',
    shipperCode: '一件代发物料编号',
    weight: '毛重（kg）',
    size: '包装尺寸（cm）',
    available: '可用数量',
    rsp: '零售价（含税）',
    cost: '采购价（含税）',
    catalog: 'Catalog',
    qa: '是否过QA',
  };
  const fields = Object.keys(columns),
    titles = Object.values(columns);
  const identity = (r) =>
    JSON.stringify(
      [r.name, r.model].map((v) =>
        String(v ?? '')
          .normalize('NFKC')
          .trim()
          .toLowerCase(),
      ),
    );
  const dialog = $('#batchUpload'),
    form = $('#batchForm'),
    preview = $('#batchPreview'),
    save = $('#batchSave'),
    error = $('#batchError');
  let batch = [],
    round = 0,
    owner = '';
  async function image(file, limit = 900) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024)
      throw Error('请使用 2 MB 以内的 JPG、PNG 或 WebP 图片');
    const img = await createImageBitmap(file),
      scale = Math.min(1, limit / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.close();
    return canvas.toDataURL('image/jpeg', 0.88);
  }
  // Changes are kept inside the editor until the form is saved. The first image is the cover.
  const grid = $('#pictureGrid'),
    fileInput = $('#imageFile'),
    replaceInput = $('#replaceFile'),
    picError = $('#pictureError');
  let pictures = [],
    initialGift,
    editSession = 0,
    inspecting = false,
    busy = false,
    replaceAt = -1;
  function initPictures(g, view) {
    ++editSession;
    initialGift = g;
    inspecting = view;
    busy = false;
    replaceAt = -1;
    pictures = Selection.images(g);
    picError.textContent = '';
    fileInput.value = replaceInput.value = '';
    $('#pictureHelp').hidden = view;
    $('#save').disabled = false;
    renderPictures();
  }
  function renderPictures() {
    $('#pictureCount').textContent = `${pictures.length} / 3 张${busy ? ' · 正在处理图片…' : ''}`;
    grid.innerHTML = Array.from({ length: inspecting ? pictures.length : 3 }, (_, i) => {
      const src = pictures[i],
        title = i === 0 ? '主图' : '附图 ' + i;
      if (!src)
        return `<button type="button" class="photo-add" data-pic="add" aria-label="添加${title}" ${busy ? 'disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.5"/><path d="M4 17l5-5 3 3 4-5 5 6"/></svg><strong>＋ ${i ? '添加附图' : '上传主图'}</strong><small>${i ? '选填' : '必填，可多选'}</small></button>`;
      return `<div class="photo-cell" data-idx="${i}"><button type="button" aria-label="预览${title}" data-pic="zoom"><img src="${esc(src)}" alt="${title}">${i === 0 ? '<span>主图</span>' : ''}</button>${inspecting ? '' : `<div class="pic-actions">${i ? '<button type="button" data-pic="main">设为主图</button>' : ''}<button type="button" data-pic="replace">替换</button><button type="button" data-pic="remove">移除</button></div>`}</div>`;
    }).join('');
    if (busy) grid.querySelectorAll('button').forEach((el) => (el.disabled = true));
  }
  grid.onclick = (e) => {
    const button = e.target.closest('button[data-pic]');
    if (!button || busy) return;
    const i = Number(button.closest('[data-idx]')?.dataset.idx),
      action = button.dataset.pic;
    if (action === 'zoom') return GiftGallery.open(pictures, i, $('#editor').elements.name.value);
    if (inspecting) return;
    picError.textContent = '';
    if (action === 'add') return fileInput.click();
    if (action === 'replace') {
      replaceAt = i;
      return replaceInput.click();
    }
    if (action === 'remove') pictures.splice(i, 1);
    if (action === 'main') pictures.unshift(...pictures.splice(i, 1));
    renderPictures();
  };
  async function selectImages(e) {
    const input = e.target,
      files = [...input.files],
      token = editSession,
      replace = input === replaceInput;
    input.value = '';
    if (!files.length || inspecting || busy) return;
    if (!replace && files.length + pictures.length > 3) {
      picError.textContent = `每款最多上传 3 张，当前已有 ${pictures.length} 张。请重新选择或替换现有图片。`;
      return;
    }
    picError.textContent = '';
    busy = true;
    $('#save').disabled = true;
    renderPictures();
    try {
      const results = await Promise.all(files.map((f) => image(f, 800)));
      if (token !== editSession) return;
      if (replace) pictures.splice(replaceAt, 1, results[0]);
      else pictures.push(...results);
      $('#error').textContent = '';
    } catch {
      if (token === editSession)
        picError.textContent = '本次选择的图片未添加。请使用有效的 JPG、PNG 或 WebP，每张不超过 2 MB。';
    } finally {
      if (token === editSession) {
        busy = false;
        $('#save').disabled = false;
        renderPictures();
      }
    }
  }
  fileInput.onchange = replaceInput.onchange = selectImages;
  $('#modal').addEventListener('close', () => {
    editSession++;
    pictures = [];
    grid.innerHTML = '';
  });
  function getPictures() {
    if (busy || inspecting) return null;
    if (!pictures.length) {
      picError.textContent = '请至少上传 1 张赠品图片作为主图';
      $('#giftPictures').scrollIntoView({ block: 'center' });
      grid.querySelector('button')?.focus();
      return null;
    }
    const [first, ...extraImages] = pictures;
    return {
      image: initialGift.photo && demoPhotos[initialGift.photo] === first ? undefined : first,
      extraImages,
    };
  }

  function validate(r) {
    if (r.supplier && r.supplier !== activeSupplier) return '品牌名称与当前账号不一致';
    r.supplier = activeSupplier;
    for (const key of ['name', 'model', 'productType', 'direct']) {
      if (!r[key]?.trim()) return `请填写${columns[key]}`;
    }
    if (!['是', '否'].includes(r.direct)) return '是否一件代发请填写是或否';
    if (r.direct === '是') {
      r.shipper ||= r.supplier;
      if (!vendors.includes(r.shipper)) return '发货商未在列表中';
      if (!r.shipperCode) return '请填写一件代发物料编号';
    } else {
      if (r.shipper || r.shipperCode) return '非一件代发，请留空发货商和代发物料码';
      r.shipper = r.shipperCode = '';
    }
    if (r.weight && (!/^\d+(\.\d+)?$/.test(r.weight) || Number(r.weight) <= 0)) return '毛重需为正数';
    if (r.qa && !['是', '否'].includes(r.qa)) return '是否过 QA 请填写是或否';
    for (const k of ['available', 'rsp', 'cost']) {
      if (Selection.present(r[k]) && !Selection.validNumber(k, r[k]))
        return k === 'available'
          ? '可用数量须为 0 至 99999999 的整数'
          : `${columns[k]}须在 0 至 99999999 之间，最多两位小数`;
    }
    for (const k of fields) {
      const limit = { service: 30, weight: 20 }[k] || 80;
      if (String(r[k] ?? '').length > limit) return `${columns[k]}最多 ${limit} 字`;
    }
    return '';
  }
  function prepareEditor(g, view) {
    const editor = $('#editor'),
      f = editor.elements;
    editor.reset();
    f.shipper.innerHTML =
      '<option value="">请选择</option>' + vendors.map((v) => `<option>${esc(v)}</option>`).join('');
    $('#giftCode').value = g.id || '系统自动生成';
    for (const k of fields) {
      f[k].value = g[k] ?? '';
      f[k].disabled = view || k === 'supplier';
    }
    fileInput.disabled = replaceInput.disabled = view;
    f.direct.value = g.direct || '是';
    const updateShipping = () => {
      const mode = f.direct.value === '是';
      if (mode && !f.shipper.value) f.shipper.value = activeSupplier;
      if (!mode && !view) f.shipper.value = f.shipperCode.value = '';
      for (const k of ['shipper', 'shipperCode']) {
        f[k].required = mode;
        f[k].disabled = view || !mode;
        f[k].closest('label').firstChild.nodeValue = columns[k] + (mode ? ' *' : '');
      }
      $('#shippingHint').textContent = mode
        ? '默认由本品牌发货，请填写对应的代发物料码。'
        : g.direct === '否' && g.shipper && g.shipperCode
          ? `历史发货资料为 ${g.shipper} / ${g.shipperCode}。${view ? '' : '按非一件代发保存后这两项将留空。'}`
          : '由业务选品时补充发货商与发货物料号。';
    };
    let previousShipping = { shipper: f.shipper.value, code: f.shipperCode.value };
    f.direct.onchange = () => {
      if (f.direct.value === '是') {
        f.shipper.value = previousShipping.shipper || activeSupplier;
        f.shipperCode.value = previousShipping.code;
      } else {
        previousShipping = { shipper: f.shipper.value, code: f.shipperCode.value };
      }
      updateShipping();
    };
    updateShipping();
  }
  async function workbook(file) {
    if (!file.name.toLowerCase().endsWith('.xlsx')) throw Error('请使用下载的 XLSX 模板');
    const zip = await JSZip.loadAsync(file);
    const read = async (path) => {
      const item = zip.file(path);
      if (!item) throw Error('无法读取工作表，请检查模板');
      const doc = new DOMParser().parseFromString(await item.async('string'), 'application/xml');
      if (doc.querySelector('parsererror')) throw Error('工作簿格式不正确');
      return doc;
    };
    const strings = zip.file('xl/sharedStrings.xml')
      ? [...(await read('xl/sharedStrings.xml')).querySelectorAll('si')].map((n) => n.textContent)
      : [];
    const sheet = await read('xl/worksheets/sheet1.xml');
    const rows = [...sheet.querySelectorAll('sheetData row')].map((row) => {
      const cells = {};
      for (const c of row.querySelectorAll('c')) {
        const addr = c.getAttribute('r'),
          col = addr.replace(/\d+$/, '');
        if (c.querySelector('f')) throw Error(`单元格 ${addr} 请粘贴为文本或数值`);
        const text = c.querySelector('v, is')?.textContent || '';
        cells[col] = (c.getAttribute('t') === 's' ? strings[+text] || '' : text).trim();
      }
      return {
        row: row.getAttribute('r'),
        values: fields.map((_, i) => cells[String.fromCharCode(65 + i)] || ''),
      };
    });
    if (!rows.length || titles.some((t, i) => rows[0].values[i] !== t))
      throw Error('首行列名与模板不一致，请重新下载模板');
    const lines = rows.slice(1).filter((r) => r.values.some(Boolean));
    if (!lines.length) throw Error('赠品信息表中没有数据');
    return lines.map(({ row, values }) => ({
      row,
      record: Object.fromEntries(fields.map((k, i) => [k, values[i]])),
    }));
  }
  const norm = (s) =>
    s
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\s._()（）-]/g, '');
  // Never silently reuse a name or model that identifies multiple rows.
  function match(record, photos, counts) {
    const name = norm(record.name),
      model = norm(record.model);
    const keys = [name, model].filter((k) => k && counts.get(k) === 1);
    const slots = [null, null, null];
    for (let i = 0; i < 3; i++) {
      let candidates = [];
      for (const key of keys) {
        candidates = photos.filter((p) => p.base === key && p.slot === i);
        if (!i && !candidates.length) candidates = photos.filter((p) => p.key === key);
        if (candidates.length) break;
      }
      if (!i && !candidates.length && keys.includes(name) && !photos.some((p) => keys.includes(p.base))) {
        candidates = photos.filter(
          (p) =>
            p.slot === 0 && p.key && !counts.has(p.base) && (p.key.includes(name) || name.includes(p.key)),
        );
      }
      if (candidates.length === 1) slots[i] = candidates[0];
    }
    return slots;
  }
  function photoIssue(row) {
    const chosen = row.pictures.filter(Boolean);
    if (!row.pictures[0]) return '请选择主图';
    if (new Set(chosen).size !== chosen.length) return '同一款赠品请勿重复选择图片';
    return '';
  }
  function refresh() {
    const invalid = batch.filter((x) => x.problem || photoIssue(x)).length;
    const count = batch.reduce((n, r) => n + r.pictures.filter(Boolean).length, 0);
    $('#batchCount').textContent =
      `共 ${batch.length} 款，已匹配 ${count} 张图片${invalid ? '，' + invalid + ' 行需处理' : ''}`;
    save.disabled = !batch.length || !!invalid;
  }
  function renderRow(row, i, photos) {
    const { record: r, pictures, problem } = row;
    return `<tr><td>${esc(row.row)}</td><td>${esc(r.name)}<div class="sub">${esc(r.model)} · ${esc(r.productType)}</div></td><td>${esc(r.shipper || '业务补充')}<div class="sub">${esc(r.shipperCode)}</div></td><td><div class="batch-pictures">${pictures.map((photo, k) => `<div class="image-pair"><span class="pic-label">${k ? '附图' + k : '主图'}</span>${photo ? `<img class="thumb" tabindex="0" role="button" data-show="${i}" data-slot="${k}" alt="预览${esc(photo.name)}" src="${photo.src}">` : '<span class="empty-photo"></span>'}<select data-preview="${i}" data-slot="${k}" aria-label="第${esc(row.row)}行${k ? '附图' + k : '主图'}"><option value="">${k ? '不上传' : '请选择对应主图'}</option>${photos.map((p, j) => `<option value="${j}" ${photo === p ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>`).join('')}</div></td><td>${problem ? `<div class="match-error">${esc(problem)}</div>` : ''}${photoIssue(row) ? `<div class="match-error">${photoIssue(row)}</div>` : ''}${!problem && !photoIssue(row) ? '资料完整' : ''}</td></tr>`;
  }
  async function previewBatch() {
    const token = ++round;
    batch = [];
    save.disabled = true;
    preview.innerHTML = '';
    error.textContent = '';
    $('#batchCount').textContent = '';
    const book = $('#batchFile').files[0],
      images = [...$('#batchPhotos').files];
    if (!book) return;
    try {
      $('#batchCount').textContent = '正在校验赠品信息与主图…';
      const rows = await workbook(book),
        photos = [];
      for (const file of images) {
        if (token !== round) return;
        try {
          const stem = file.name.replace(/\.[^.]+$/, ''),
            parsed = stem.match(/^(.*?)[_\- ](0?[123]|主图|附图[12])$/);
          const label = parsed?.[2];
          const slot = label === '附图1' ? 1 : label === '附图2' ? 2 : Math.max(0, (Number(label) || 1) - 1);
          photos.push({
            key: norm(stem),
            base: norm(parsed ? parsed[1] : stem),
            slot,
            name: file.name,
            src: await image(file, 540),
          });
        } catch {
          throw Error(`请检查图片「${file.name}」，支持 2 MB 以内的 JPG、PNG 或 WebP`);
        }
      }
      if (token !== round) return;
      const seen = new Set(data.filter(ownsGift).map(identity));
      const counts = new Map();
      for (const { record } of rows) {
        for (const key of new Set([norm(record.name), norm(record.model)]))
          counts.set(key, (counts.get(key) || 0) + 1);
      }
      batch = rows.map(({ row, record: r }) => {
        const problem = validate(r) || (seen.has(identity(r)) ? '产品名称和型号重复' : '');
        seen.add(identity(r));
        return { row, record: r, problem, pictures: match(r, photos, counts) };
      });
      const used = new Set(),
        ambiguous = new Set();
      for (const photo of batch.flatMap((x) => x.pictures).filter(Boolean)) {
        if (used.has(photo)) ambiguous.add(photo);
        used.add(photo);
      }
      for (const item of batch) item.pictures = item.pictures.map((p) => (ambiguous.has(p) ? null : p));
      preview.innerHTML = `<table><thead><tr><th>行</th><th>产品名称 / 型号 / 类型</th><th>发货商 / 代发物料码</th><th>图片匹配（最多 3 张）</th><th>校验</th></tr></thead><tbody>${batch.map((row, i) => renderRow(row, i, photos)).join('')}</tbody></table>`;
      preview.onchange = (e) => {
        const input = e.target,
          i = Number(input.dataset.preview),
          k = Number(input.dataset.slot);
        const row = batch[i];
        if (!row) return;
        row.pictures[k] = input.value === '' ? null : photos[+input.value];
        input.closest('tr').outerHTML = renderRow(row, i, photos);
        preview.querySelector(`select[data-preview="${i}"][data-slot="${k}"]`).focus({ preventScroll: true });
        refresh();
      };
      preview.onclick = (e) => {
        const img = e.target.closest('[data-show]');
        if (!img) return;
        const row = batch[+img.dataset.show],
          chosen = row.pictures.filter(Boolean);
        GiftGallery.open(
          chosen.map((p) => p.src),
          chosen.indexOf(row.pictures[+img.dataset.slot]),
          row.record.name,
        );
      };
      preview.onkeydown = (e) => {
        if (e.target.matches('[data-show]') && [' ', 'Enter'].includes(e.key)) {
          e.preventDefault();
          e.target.click();
        }
      };
      refresh();
    } catch (e) {
      if (token === round) {
        error.textContent = e.message;
        $('#batchCount').textContent = '';
      }
    }
  }
  $('#batchOpen').onclick = () => {
    owner = activeSupplier;
    $('#batchBrand').textContent = owner;
    form.reset();
    previewBatch();
    dialog.showModal();
  };
  $('#batchClose').onclick = $('#batchCancel').onclick = () => dialog.close();
  dialog.onclose = () => {
    round++;
    batch = [];
    preview.innerHTML = '';
    preview.onclick = preview.onchange = preview.onkeydown = null;
    form.reset();
  };
  $('#batchFile').onchange = $('#batchPhotos').onchange = previewBatch;
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (
      save.disabled ||
      owner !== activeSupplier ||
      !batch.length ||
      batch.some((x) => x.problem || photoIssue(x))
    )
      return;
    const records = batch.map((x) => ({
      ...x.record,
      image: x.pictures[0].src,
      extraImages: x.pictures
        .slice(1)
        .filter(Boolean)
        .map((p) => p.src),
    }));
    const saved = await saveGifts(records, { button: save, error });
    if (!saved) return;
    page = 1;
    $('#filters').reset();
    query();
    const range = saved.length > 1 ? `${saved[0].id} 至 ${saved[saved.length - 1].id}` : saved[0].id;
    notify(`已上架 ${saved.length} 款赠品，统一赠品编码 ${range}`);
    dialog.close();
  };
  return { columns, identity, validate, prepareEditor, initPictures, getPictures };
})();
