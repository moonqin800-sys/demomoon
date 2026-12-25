const SelectionExport = (() => {
  const D = Selection;
  const esc = (v) =>
    String(v ?? '')
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
      .replace(
        /[&<>"']/g,
        (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[x],
      );
  function requireApproval(plans) {
    if (!plans.length || !plans.every(D.exportable)) throw Error('请先完成品牌方确认及相关顺丰物料号确认。');
  }
  // Native OOXML workbook. Images are anchored in rows and embedded in the ZIP, so the file opens offline.
  const decl = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
    rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const col = (i) => String.fromCharCode(65 + i);
  const relationships = (arr) =>
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${arr.map(([type, target], i) => `<Relationship Id="rId${i + 1}" Type="${rel}/${type}" Target="${target}"/>`).join('')}</Relationships>`;
  const style = `<styleSheet xmlns="${ns}"><numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;¥&quot;#,##0.00"/><numFmt numFmtId="165" formatCode="#,##0"/></numFmts><fonts count="3"><font><sz val="10"/><color rgb="FF243C56"/><name val="Microsoft YaHei"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Microsoft YaHei"/></font><font><b/><sz val="14"/><color rgb="FFFFFFFF"/><name val="Microsoft YaHei"/></font></fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${['183B5D', '1968A7', 'E8F3F8'].map((c) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/><bgColor indexed="64"/></patternFill></fill>`).join('')}</fills><borders count="2"><border/><border><bottom style="thin"><color rgb="FFE0E8F1"/></bottom></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="8">${[
    [0, 0, 0],
    [2, 2, 0],
    [1, 3, 0],
    [0, 0, 164],
    [0, 0, 165],
    [0, 4, 0],
    [0, 4, 164],
    [0, 4, 165],
  ]
    .map(
      ([font, fill, fmt]) =>
        `<xf numFmtId="${fmt}" fontId="${font}" fillId="${fill}" borderId="1" xfId="0" applyFill="1" applyAlignment="1" applyFont="1" applyNumberFormat="1"><alignment horizontal="${fmt ? 'right' : 'left'}" vertical="center" wrapText="1" indent="1"/></xf>`,
    )
    .join(
      '',
    )}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const numeric = (v) => (D.present(v) && Number.isFinite(+v) ? +v : '');
  const formula = (f, v) => ({ f, v });
  function metadata(plans) {
    const detailColumns = [
      '活动名称', '对应坎级', '发货物料号', '供应商', '发货商', '美素赠品名称', '赠品图片',
      '含税采购价', '可用数量', '预估数量', '预估金额', '零售价 RSP', '产品类型', '型号',
      '供应商物料号', '赠品原名', '备注', '活动代码', '备货记录 ID', '物料号归属',
    ];
    const cost = detailColumns.indexOf('含税采购价'),
      qty = detailColumns.indexOf('预估数量'),
      amount = detailColumns.indexOf('预估金额');
    const groups = new Map(),
      config = [],
      summary = [];
    for (const p of plans) {
      const name = p.brand,
        ls = D.lines(p);
      if (!groups.has(name)) groups.set(name, []);
      const bucket = groups.get(name);
      const label = p.name;
      for (const supplier of D.unique(ls.map((l) => l.gift.supplier))) {
        const subset = ls.filter((l) => l.gift.supplier === supplier);
        const start = 4 + bucket.length,
          stop = start + subset.length - 1;
        const sum = D.stats(subset);
        const sheet = `'${name.replaceAll("'", "''")}'!`;
        const sumColumn = (i) => `SUM(${sheet}${col(i)}${start}:${col(i)}${stop})`;
        summary.push([
          name,
          label,
          p.code,
          p.status,
          supplier,
          formula(sumColumn(qty), sum.qty),
          formula(sumColumn(amount), sum.amount),
          sum.missing ? '部分明细金额未齐' : '',
        ]);
        for (const l of subset) {
          const row = bucket.length + 4,
            priceRef = col(cost) + row,
            qtyRef = col(qty) + row,
            all = D.uses(p, l.id);
          bucket.push([
            label,
            all.map(({ t }) => t.n + ' 听礼').join('\n'),
            l.material,
            supplier,
            l.shipper,
            l.alias,
            { image: l.gift },
            numeric(l.cost),
            numeric(l.available),
            numeric(l.qty),
            formula(`IF(COUNT(${priceRef},${qtyRef})=2,ROUND(${priceRef}*${qtyRef},2),"")`, D.amount(l)),
            numeric(l.rsp),
            D.productType(l.gift),
            l.gift.model,
            l.gift.supplierCode || '',
            l.gift.name,
            l.memo,
            p.code,
            l.id,
            D.ownerName(l),
          ]);
        }
      }
      for (const { t, l } of D.places(p)) {
        config.push([
          label,
          p.code,
          t.n,
          l.alias,
          l.shipper,
          l.material,
          l.id,
          p.start,
          p.end,
          D.ownerName(l),
          (l.productBrands || []).join('、'),
          (l.stages || []).join('、'),
        ]);
      }
    }
    const sheets = [
      {
        name: '月度汇总',
        cols: [
          '产品线',
          '活动名称',
          '活动代码',
          '状态',
          '供应商',
          '预估数量',
          '预估金额',
          '提示',
        ],
        widths: [15, 32, 28, 14, 18, 16, 21, 22],
        rows: summary,
        totals: [5, 6],
        prices: [6],
      },
    ];
    for (const [name, rows] of groups)
      sheets.push({
        name,
        cols: detailColumns,
        widths: [30, 35, 21, 16, 16, 32, 17, 17, 14, 14, 19, 17, 20, 20, 22, 34, 30, 28, 30, 18],
        rows,
        totals: [qty, amount],
        prices: [cost, amount, detailColumns.indexOf('零售价 RSP')],
      });
    sheets.push({
      name: '活动配置明细',
      cols: [
        '活动名称',
        '活动代码',
        '坎级（听）',
        '展示名称',
        '发货商',
        '发货物料号',
        '备货记录 ID',
        '开始时间',
        '结束时间',
        '物料号归属',
        '美素产品品牌',
        '阶段',
      ],
      widths: [30, 28, 15, 35, 16, 21, 31, 17, 17, 18, 30, 28],
      rows: config,
      totals: [],
      prices: [],
    });
    return sheets;
  }
  function cell(v, ref, st) {
    if (v && typeof v === 'object' && 'f' in v)
      return `<c r="${ref}" s="${st}"${v.v === null ? ' t="str"' : ''}><f>${esc(v.f)}</f><v>${v.v ?? ''}</v></c>`;
    if (typeof v === 'number') return `<c r="${ref}" s="${st}"><v>${v}</v></c>`;
    return `<c r="${ref}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${esc(v?.image ? '' : v)}</t></is></c>`;
  }
  async function thumbnail(g) {
    const im = new Image();
    im.src = D.image(g);
    await im.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 170;
    const c = canvas.getContext('2d'),
      scale = 164 / Math.max(im.width, im.height);
    c.fillStyle = '#fff';
    c.fillRect(0, 0, 170, 170);
    c.drawImage(
      im,
      (170 - im.width * scale) / 2,
      (170 - im.height * scale) / 2,
      im.width * scale,
      im.height * scale,
    );
    return canvas.toDataURL('image/jpeg', 0.88).split(',')[1];
  }
  // Keep the original JPEG or convert the source at its native resolution, never the worksheet thumbnail.
  async function jpeg(src) {
    if (/^data:image\/jpeg;base64,\/9j\//i.test(src)) return src.split(',')[1];
    const im = new Image();
    im.src = src;
    await im.decode();
    const canvas = document.createElement('canvas');
    canvas.width = im.naturalWidth;
    canvas.height = im.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(im, 0, 0);
    const data = canvas.toDataURL('image/jpeg', 0.93);
    if (!data.startsWith('data:image/jpeg;base64,')) throw Error('无法转换图片');
    return data.split(',')[1];
  }
  function queryPictures(plans) {
    const files = [], names = new Set(), groups = new Map();
    const safe = (v) => String(v).trim().replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
      .replace(/^(?:con|prn|aux|nul|com\d|lpt\d)(?=\.|$)/i, '_$&');
    for (const p of plans) for (const l of D.lines(p)) {
      const sources = D.images(l.gift);
      const prior = groups.get(l.material) || [];
      if (prior.some(group => group.length === sources.length && group.every((s, i) => s === sources[i]))) continue;
      prior.push(sources);
      groups.set(l.material, prior);
      const namesForLine = sources.map((_, i) => safe(l.material) + (sources.length > 1 ? '_' + (i + 1) : '') + '.jpg');
      // A different snapshot or another material like 000128_1 must not overwrite an earlier file.
      const conflict = namesForLine.some(name => names.has(name.toLowerCase()));
      const prefix = conflict ? safe(p.code) + '_' + safe(l.id) + '/' : '';
      for (const [i, name] of namesForLine.entries()) {
        const path = prefix + name;
        if (names.has(path.toLowerCase())) throw Error('图片文件重名，请核对物料号 ' + l.material);
        names.add(path.toLowerCase());
        files.push({ path, src: sources[i] });
      }
    }
    return files;
  }
  async function download(plans, scope = 'activity') {
    requireApproval(plans);
    const name = scope === 'query' ? '查询结果' : scope === 'month' || plans.length > 1 ? '月度' : plans[0].name;
    const label = plans[0].month + ' 赠品备货 · ' + (scope === 'query' ? '查询结果 · ' : '') + '确认通过';
    const blob = await workbook(metadata(plans), label);
    const filename = `${plans[0].month}_${name}_赠品备货汇总_确认通过.xlsx`;
    if (scope !== 'query') return saveFile(blob, filename);
    const zip = new JSZip(), folder = zip.folder('产品图片');
    zip.file(filename, blob);
    for (const {path, src} of queryPictures(plans)) {
      try {
        folder.file(path, await jpeg(src), {base64: true});
      } catch {
        throw Error('请检查产品图片 ' + path + ' 后重试');
      }
    }
    saveFile(await zip.generateAsync({type: 'blob'}), plans[0].month + '_查询结果_赠品备货汇总及图片.zip');
  }
  async function workbook(sheets, label) {
    const zip = new JSZip(),
      xml = (path, s) => zip.file(path, decl + s),
      images = new Map();
    const overrides = [
      ['workbook.xml', 'spreadsheetml.sheet.main'],
      ['styles.xml', 'spreadsheetml.styles'],
    ];
    xml('_rels/.rels', relationships([['officeDocument', 'xl/workbook.xml']]));
    xml('xl/styles.xml', style);
    xml(
      'xl/workbook.xml',
      `<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`,
    );
    xml(
      'xl/_rels/workbook.xml.rels',
      relationships([
        ...sheets.map((s, i) => ['worksheet', `worksheets/sheet${i + 1}.xml`]),
        ['styles', 'styles.xml'],
      ]),
    );
    for (const [index, s] of sheets.entries()) {
      const n = index + 1,
        end = col(s.cols.length - 1),
        imageCol = s.cols.indexOf('赠品图片'),
        last = s.rows.length + 3;
      const drawings = [],
        links = [];
      const row = (r, arr, ht, getStyle) =>
        `<row r="${r}" ht="${ht}" customHeight="1">${arr.map((v, j) => cell(v, col(j) + r, getStyle(j, v))).join('')}</row>`;
      let body =
        row(1, [label + '   /   ' + s.name], 34, () => 1) +
        row(
          2,
          [
            s.note || (index === 0
              ? '按选品明细汇总预估数量和金额。未填单价或数量的明细不计入金额。'
              : '数量单位为件，金额单位为人民币元。按活动和坎级列出赠品，数量与金额以各产品品牌工作表为准。'),
          ],
          25,
          () => 5,
        ) +
        row(3, s.cols, 30, () => 2);
      for (const [idx, data] of s.rows.entries()) {
        body += row(
          idx + 4,
          data,
          imageCol >= 0 ? Math.max(65, String(data[1]).split('\n').length * 18) : 42,
          (j, v) => (s.prices.includes(j) ? 3 : typeof v === 'number' || v?.f ? 4 : 0),
        );
        if (imageCol >= 0) {
          const gift = data[imageCol].image,
            src = D.image(gift);
          if (!src) continue;
          if (!images.has(src)) {
            const path = 'media/product' + (images.size + 1) + '.jpg';
            images.set(src, path);
            zip.file('xl/' + path, await thumbnail(gift), { base64: true });
          }
          links.push(['image', '../' + images.get(src)]);
          drawings.push(
            `<xdr:oneCellAnchor><xdr:from><xdr:col>${imageCol}</xdr:col><xdr:colOff>171450</xdr:colOff><xdr:row>${idx + 3}</xdr:row><xdr:rowOff>38100</xdr:rowOff></xdr:from><xdr:ext cx="742950" cy="742950"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${links.length}" name="${esc(gift.name)}"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId${links.length}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`,
          );
        }
      }
      if (s.totals.length && s.rows.length)
        body += row(
          last + 1,
          s.cols.map((_, j) =>
            j === 0
              ? '合计'
              : s.totals.includes(j)
                ? formula(
                    `SUM(${col(j)}4:${col(j)}${last})`,
                    Math.round(s.rows.reduce((a, r) => a + Number(r[j]?.f ? r[j].v : r[j] || 0), 0) * 100) /
                      100,
                  )
                : '',
          ),
          30,
          (j) => (s.prices.includes(j) ? 6 : s.totals.includes(j) ? 7 : 5),
        );
      if (drawings.length) {
        xml(
          `xl/drawings/drawing${n}.xml`,
          `<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${rel}">${drawings.join('')}</xdr:wsDr>`,
        );
        xml(`xl/drawings/_rels/drawing${n}.xml.rels`, relationships(links));
        xml(
          `xl/worksheets/_rels/sheet${n}.xml.rels`,
          relationships([['drawing', `../drawings/drawing${n}.xml`]]),
        );
        overrides.push([`drawings/drawing${n}.xml`, 'drawing']);
      }
      xml(
        `xl/worksheets/sheet${n}.xml`,
        `<worksheet xmlns="${ns}" xmlns:r="${rel}"><sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane xSplit="2" ySplit="3" topLeftCell="C4" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><cols>${s.widths.map((w, j) => `<col min="${j + 1}" max="${j + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${body}</sheetData><autoFilter ref="A3:${end}${last}"/><mergeCells count="2"><mergeCell ref="A1:${end}1"/><mergeCell ref="A2:${end}2"/></mergeCells>${drawings.length ? '<drawing r:id="rId1"/>' : ''}</worksheet>`,
      );
      overrides.push([`worksheets/sheet${n}.xml`, 'spreadsheetml.worksheet']);
    }
    xml(
      '[Content_Types].xml',
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="jpg" ContentType="image/jpeg"/>${overrides.map(([name, type]) => `<Override PartName="/xl/${name}" ContentType="application/vnd.openxmlformats-officedocument.${type}+xml"/>`).join('')}</Types>`,
    );
    return zip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
  }
  function saveFile(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  async function giftArchive(gifts, columns) {
    const zip = new JSZip(), folder = zip.folder('产品图片'), rows = [], names = new Set();
    const keys = ['shipperCode', ...Object.keys(columns).filter((k) => k !== 'shipperCode')];
    const clean = (s) => String(s).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim().slice(0, 38);
    let total = 0;
    for (const g of gifts) {
      const files = [];
      for (const [i, src] of D.images(g).entries()) {
        const stem = `${clean(g.shipperCode || '无物料号')}_${i + 1}_${clean(g.name)}`;
        let name = stem, suffix = 1;
        while (names.has(name.toLowerCase())) name = stem + '_' + ++suffix;
        names.add(name.toLowerCase());
        const type = /^data:image\/(jpeg|png|webp);base64,/i.exec(src)?.[1].toLowerCase();
        const filename = name + '.' + (type && type !== 'jpeg' ? type : 'jpg');
        if (type) folder.file(filename, src.split(',')[1], {base64: true});
        else folder.file(filename, await jpeg(src), {base64: true});
        files.push(filename);
        total++;
      }
      rows.push([
        ...keys.map((k) => ['available', 'rsp', 'cost'].includes(k) ? numeric(g[k]) : String(g[k] ?? '')),
        files.length, files.length ? '有图' : '缺图', ...[0, 1, 2].map((i) => files[i] || ''),
        g.status, g.created || '', g.updated || '',
      ]);
    }
    const sheet = {
      name: '赠品明细',
      note: `共 ${gifts.length} 款赠品，${total} 张产品图，${gifts.filter((g) => !D.images(g).length).length} 款缺图。图片文件见「产品图片」目录。`,
      cols: [...keys.map((k) => columns[k]), '产品图片数量', '图片状态', '产品图片 1', '产品图片 2', '产品图片 3', '状态', '创建时间', '更新时间'],
      widths: [21,18,30,20,16,18,22,17,18,15,22,16,20,20,16,16,17,15,42,42,42,14,23,23],
      rows, totals: [], prices: [keys.indexOf('rsp'), keys.indexOf('cost')],
    };
    zip.file('品牌方赠品.xlsx', await workbook([sheet], '品牌方赠品管理'));
    saveFile(await zip.generateAsync({type: 'blob'}), '品牌方赠品及图片.zip');
  }
  return { download, saveFile, giftArchive, queryPictures };
})();
