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
    shipperCode: '物料号',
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
  const identity = Selection.giftIdentity;
  const dialog = $('#batchUpload'),
    form = $('#batchForm'),
    preview = $('#batchPreview'),
    save = $('#batchSave'),
    error = $('#batchError');
  let batch = [],
    round = 0,
    owner = '';
  const { image } = GiftPictures;
  const { initPictures, getPictures } = GiftPictures.editor($('#modal'), $('#save'), $('#error'));

  function defaults() {
    const account = Selection.brandProfiles().find((b) => b.name === activeSupplier);
    return { service: account?.service || '', direct: account?.direct || '是' };
  }
  function validate(r, originalType) {
    if (r.supplier && r.supplier !== activeSupplier) return '品牌名称与当前账号不一致';
    r.supplier = activeSupplier;
    for (const key of ['name', 'model', 'productType', 'direct']) {
      if (!r[key]?.trim()) return `请填写${columns[key]}`;
    }
    if (!Selection.productTypes.includes(r.productType) && r.productType !== originalType)
      return '产品类型不在可选范围内，请按模板下拉选项填写';
    if (!['是', '否'].includes(r.direct)) return '是否一件代发请填写是或否';
    if (r.direct === '是') {
      r.shipper ||= r.supplier;
      if (!vendors.includes(r.shipper)) return '发货商未在列表中';
      if (!r.shipperCode) return '请填写物料号';
    } else {
      if (r.shipper) return '非一件代发，请留空发货商';
      r.shipper = '';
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
    // A historical custom value can be kept on its own record only.
    const types = Selection.unique([...Selection.productTypes, g.productType].filter(Boolean));
    f.productType.replaceChildren(new Option('请选择产品类型', ''), ...types.map((t) => new Option(t, t)));
    const hint = $('#serviceHint');
    hint.textContent = '';
    f.service.placeholder = view ? '未填写' : '可填写区号或分机号';
    f.shipper.innerHTML =
      '<option value="">请选择</option>' + vendors.map((v) => `<option>${esc(v)}</option>`).join('');
    for (const k of fields) {
      f[k].value = g[k] ?? '';
      f[k].disabled = view || k === 'supplier';
    }
    if (!g.id) {
      const profile = defaults();
      f.service.value = profile.service;
      if (profile.service) hint.textContent = '已带入品牌商电话';
      else f.service.placeholder = '品牌商未设置，可在此填写';
      f.direct.value = profile.direct;
    }
    f.service.oninput = () => { hint.textContent = ''; };
    let previousShipper = f.shipper.value || activeSupplier;
    const updateShipping = () => {
      const mode = f.direct.value === '是';
      if (!mode && f.shipper.value) previousShipper = f.shipper.value;
      if (!view) f.shipper.value = mode ? f.shipper.value || previousShipper : '';
      f.shipper.disabled = view || !mode;
      for (const k of ['shipper', 'shipperCode']) {
        f[k].required = mode;
        f[k].closest('label').firstChild.nodeValue = columns[k] + (mode ? ' *' : '');
      }
    };
    f.direct.onchange = updateShipping;
    updateShipping();
  }
  $('#downloadTemplate').onclick = async (e) => {
    e.preventDefault();
    const { service, direct } = defaults();
    const brand = activeSupplier;
    try {
      const response = await fetch(e.currentTarget.href);
      if (!response.ok) throw Error();
      const zip = await JSZip.loadAsync(await response.arrayBuffer());
      const sheet = 'xl/worksheets/sheet1.xml';
      const xml = await zip.file(sheet).async('string');
      const cells = [['A', brand], ['F', service], ['G', direct]].filter(([, value]) => value)
        .map(([column, value]) => `<c r="${column}2" t="inlineStr"><is><t>${esc(value)}</t></is></c>`).join('');
      zip.file(sheet, xml.replace('A1:P1"', 'A1:P2"')
        .replace('</sheetData>', () => `<row r="2">${cells}</row></sheetData>`));
      SelectionExport.saveFile(await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }),
        '品牌方赠品批量上传模板.xlsx');
    } catch {
      error.textContent = '模板下载失败，请检查网络后重试。';
    }
  };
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
    if (rows[0]?.values[8] === '一件代发物料编号') rows[0].values[8] = columns.shipperCode;
    if (!rows.length || titles.some((t, i) => rows[0].values[i] !== t))
      throw Error('首行列名与模板不一致，请重新下载模板');
    // A, F and G may be prefilled without a product on row 2.
    const lines = rows.slice(1).filter((r) => {
      if (!r.values.some(Boolean)) return false;
      return r.row !== '2' || r.values.some((value, i) => value && ![0, 5, 6].includes(i));
    });
    if (!lines.length) throw Error('赠品信息表中没有数据');
    return lines.map(({ row, values }) => ({
      row,
      record: Object.fromEntries(fields.map((k, i) => [k, values[i]])),
    }));
  }
  // Keep leading zeros and punctuation. An exact material number takes precedence
  // over a potential image suffix, e.g. when both AB and AB-1 are real numbers.
  const materialKey = (text) => String(text ?? '').normalize('NFKC').trim().toLowerCase();
  function match(record, photos, counts) {
    const key = materialKey(record.shipperCode);
    const slots = [null, null, null];
    if (!key || counts.get(key) !== 1) return slots;
    for (let i = 0; i < slots.length; i++) {
      const matches = photos.filter((p) => p.base === key && p.slot === i);
      if (matches.length === 1) slots[i] = matches[0];
    }
    return slots;
  }
  async function pairPhotos(records, files) {
    const counts = new Map(), photos = [];
    for (const r of records) {
      const key = materialKey(r.shipperCode);
      if (key) counts.set(key, (counts.get(key) || 0) + 1);
    }
    for (const file of files) {
      const stem = materialKey(file.name.replace(/\.[^.]+$/, ''));
      const parsed = counts.has(stem) ? null : stem.match(/^(.*)[_\- ](0?[123]|主图|附图[12])$/)
        || stem.match(/^(.*?)[_\- ](0?[123]|主图|附图[12])_.+$/);
      const base = parsed ? parsed[1] : stem;
      if (!counts.has(base)) continue;
      const label = parsed?.[2];
      const slot = label === '附图1' ? 1 : label === '附图2' ? 2 : Math.max(0, (Number(label) || 1) - 1);
      try {
        photos.push({ base, slot, name: file.name, src: await image(file, 540) });
      } catch {
        throw Error(`请检查图片「${file.name}」，支持 2 MB 以内的 JPG、PNG 或 WebP`);
      }
    }
    return { photos, counts };
  }
  function photoIssue(row) {
    const chosen = row.pictures.filter(Boolean);
    if (chosen.length && !row.pictures[0]) return '请选择主图';
    if (new Set(chosen).size !== chosen.length) return '同一款赠品请勿重复选择图片';
    return '';
  }
  function refresh() {
    const invalid = batch.filter((x) => x.problem || photoIssue(x)).length;
    const count = batch.reduce((n, r) => n + r.pictures.filter(Boolean).length, 0);
    const missing = batch.filter((r) => !r.pictures[0]).length;
    $('#batchCount').textContent =
      `共 ${batch.length} 款，已匹配 ${count} 张图片${missing ? '，' + missing + ' 款缺图将下架保存' : ''}${invalid ? '，' + invalid + ' 行需处理' : ''}`;
    save.disabled = !batch.length || !!invalid;
  }
  function renderRow(row, i, photos) {
    const { record: r, pictures, problem } = row;
    return `<tr><td>${esc(row.row)}</td><td>${esc(r.name)}<div class="sub">${esc(r.model)} · ${esc(r.productType)}</div></td><td>${esc(r.shipperCode || '—')}<div class="sub">${esc(r.shipper || '业务补充')}</div></td><td><div class="batch-pictures">${pictures.map((photo, k) => `<div class="image-pair"><span class="pic-label">${k ? '附图' + k : '主图'}</span>${photo ? `<img class="thumb" tabindex="0" role="button" data-show="${i}" data-slot="${k}" alt="预览${esc(photo.name)}" src="${photo.src}">` : '<span class="empty-photo"></span>'}<select data-preview="${i}" data-slot="${k}" aria-label="第${esc(row.row)}行${k ? '附图' + k : '主图'}"><option value="">${k ? '不上传' : '请选择对应主图'}</option>${photos.map((p, j) => `<option value="${j}" ${photo === p ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>`).join('')}</div></td><td>${problem ? `<div class="match-error">${esc(problem)}</div>` : ''}${photoIssue(row) ? `<div class="match-error">${photoIssue(row)}</div>` : ''}${!problem && !photoIssue(row) ? pictures[0] ? '资料完整' : '<span class="missing">缺图 · 下架保存</span>' : '' }</td></tr>`;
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
    if (!book) {
      if (images.length) $('#batchCount').textContent = '请选择赠品信息表，系统将按物料号匹配图片。';
      return;
    }
    try {
      $('#batchCount').textContent = '正在校验赠品信息与主图…';
      const rows = await workbook(book);
      const { photos, counts } = await pairPhotos(rows.map((row) => row.record), images);
      if (token !== round) return;
      const profile = defaults();
      const seen = new Set(data.filter(ownsGift).map(identity));
      batch = rows.map(({ row, record: r }) => {
        r.service ||= profile.service;
        r.direct ||= profile.direct;
        const problem = validate(r) || (seen.has(identity(r)) ? '产品名称和型号重复' : '');
        seen.add(identity(r));
        return { row, record: r, problem, pictures: match(r, photos, counts) };
      });
      preview.innerHTML = `<table><thead><tr><th>行</th><th>产品名称 / 型号 / 类型</th><th>物料编号 / 发货商</th><th>图片匹配（最多 3 张）</th><th>校验</th></tr></thead><tbody>${batch.map((row, i) => renderRow(row, i, photos)).join('')}</tbody></table>`;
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
  $('#batchOpen').onclick = () => startUpload(() => {
    owner = activeSupplier;
    $('#batchBrand').textContent = owner;
    form.reset();
    previewBatch();
    dialog.showModal();
  });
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
      image: x.pictures[0]?.src || '',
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
    const pending = saved.filter(missingImage).length;
    notify(`已上架 ${saved.length - pending} 款赠品${pending ? '，另有 ' + pending + ' 款缺图，已下架保存' : ''}`);
    dialog.close();
  };
  return { columns, identity, validate, prepareEditor, initPictures, getPictures };
})();
