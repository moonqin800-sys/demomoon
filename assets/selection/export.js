const SelectionExport = (() => {
  const D = Selection;
  const esc = (v) =>
    String(v ?? '')
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
      .replace(
        /[&<>"']/g,
        (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[x],
      );
  const themes = {
    源悦: ['#0762a3', '#e3f4fc'],
    皇家: ['#916215', '#fff4d9'],
    旺玥: ['#9d6318', '#fff2d8'],
    莼悦: ['#35713c', '#eaf6e5'],
    妈妈粉: ['#a63d6a', '#ffecf4'],
  };
  function requireApproval(plans) {
    if (!plans.length || !plans.every(D.exportable)) throw Error('请先完成品牌方审核及相关顺丰物料号确认。');
  }
  function album(plans) {
    requireApproval(plans);
    const pages = [];
    for (const p of plans)
      for (const s of p.scenes) {
        const [accent, tint] = themes[p.brand] || themes['源悦'];
        const groups = [];
        for (const t of s.tiers)
          for (let i = 0; i < t.refs.length; i += 4)
            groups.push({ t, ls: t.refs.slice(i, i + 4).map((id) => p.lines[id]) });
        for (let i = 0; i < groups.length; i += 3) {
          const part = groups.slice(i, i + 3);
          pages.push(
            `<article class="sheet" style="--accent:${accent};--tint:${tint}"><div class="sheet-inner"><div class="album-top"><h2>${esc(p.name)} · ${esc(s.name)}</h2><div>${s.start.replaceAll('-', '.')} – ${s.end.replaceAll('-', '.')}</div></div><div class="album-info">${[s.brands.join(' / '), s.stages.join('、'), s.spec, s.channel, s.customer].map(esc).join('　｜　')}</div><div class="album-table">${part.map(({ t, ls }) => `<div class="album-tier"><div class="level">${t.n} 听礼${t.note ? `<small>${esc(t.note)}</small>` : ''}</div>${ls.map((l) => `<div class="album-item"><img src="${esc(D.image(l.gift))}" alt="${esc(l.alias)}"><strong>${esc(l.alias || l.gift.name)}</strong><span>RSP ${D.present(l.rsp) ? '¥' + esc(l.rsp) : '待填写'}</span></div>`).join('')}</div>`).join('')}</div><div class="album-bottom"><div>${esc(s.rule)}</div><b>审核通过 · V${p.version}　${String(pages.length + 1).padStart(2, '0')}</b></div></div></article>`,
          );
        }
      }
    return pages;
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
    const groups = new Map(),
      config = [],
      summary = [];
    for (const p of plans) {
      const name = p.brand,
        ls = D.lines(p);
      if (!groups.has(name)) groups.set(name, []);
      const bucket = groups.get(name);
      const label = `${p.name} · V${p.version}`;
      for (const supplier of D.unique(ls.map((l) => l.gift.supplier))) {
        const subset = ls.filter((l) => l.gift.supplier === supplier);
        const start = 4 + bucket.length,
          stop = start + subset.length - 1;
        const sum = D.stats(subset);
        const sheet = `'${name.replaceAll("'", "''")}'!`;
        summary.push([
          name,
          label,
          p.code,
          p.status,
          supplier,
          subset.length,
          formula(`SUM(${sheet}K${start}:K${stop})`, sum.qty),
          formula(`SUM(${sheet}L${start}:L${stop})`, sum.amount),
          sum.missing ? `${sum.missing} 笔金额未齐` : '',
        ]);
        for (const l of subset) {
          const row = bucket.length + 4,
            all = D.uses(p, l.id);
          bucket.push([
            label,
            all.map(({ s, t }) => s.name + ' ' + t.n + '听').join('\n'),
            l.gift.id,
            l.material,
            supplier,
            l.shipper,
            l.alias,
            { image: l.gift },
            numeric(l.cost),
            numeric(l.available),
            numeric(l.qty),
            formula(`IF(COUNT(I${row},K${row})=2,ROUND(I${row}*K${row},2),"")`, D.amount(l)),
            numeric(l.rsp),
            numeric(l.po),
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
      const seen = new Set();
      for (const { s, t, l } of D.places(p)) {
        config.push([
          label,
          p.code,
          s.name,
          s.channel,
          s.customer,
          s.brands.join('、'),
          s.stages.join('、'),
          s.spec,
          t.n,
          t.note,
          l.alias,
          l.gift.id,
          l.shipper,
          l.material,
          l.id,
          seen.has(l.id) ? '共用，仅展示' : '计入备货',
          s.start,
          s.end,
          s.rule,
          D.ownerName(l),
        ]);
        seen.add(l.id);
      }
    }
    const sheets = [
      {
        name: '月度汇总',
        cols: [
          '产品线',
          '活动 / 版本',
          '活动代码',
          '状态',
          '供应商',
          '备货笔数',
          '预估数量',
          '预估金额',
          '提示',
        ],
        widths: [15, 32, 28, 14, 18, 14, 16, 21, 22],
        rows: summary,
        totals: [5, 6, 7],
        prices: [7],
      },
    ];
    for (const [name, rows] of groups)
      sheets.push({
        name,
        cols: [
          '活动 / 版本',
          '场景及坎级',
          '统一赠品编码',
          '发货物料号',
          '供应商',
          '发货商',
          '美素赠品名称',
          '赠品图片',
          '含税采购价',
          '可用数量',
          '预估数量',
          '预估金额',
          '零售价 RSP',
          '剩余 PO',
          '产品类型',
          '型号',
          '供应商物料号',
          '赠品原名',
          '备注',
          '活动代码',
          '备货记录 ID',
          '物料号归属',
        ],
        widths: [30, 35, 20, 21, 16, 16, 32, 17, 17, 14, 14, 19, 17, 14, 20, 20, 22, 34, 30, 28, 30, 18],
        rows,
        totals: [10, 11],
        prices: [8, 11, 12],
        pictures: true,
      });
    sheets.push({
      name: '活动配置明细',
      cols: [
        '活动 / 版本',
        '活动代码',
        '场景',
        '渠道',
        '适用客户',
        '品牌',
        '阶段',
        '规格',
        '坎级（听）',
        '例外条件',
        '展示名称',
        '赠品编码',
        '发货商',
        '发货物料号',
        '备货记录 ID',
        '备货关系',
        '开始时间',
        '结束时间',
        '机制说明',
        '物料号归属',
      ],
      widths: [30, 28, 18, 16, 20, 20, 18, 14, 15, 20, 35, 18, 16, 21, 31, 18, 17, 17, 52, 18],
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
  async function download(plans) {
    requireApproval(plans);
    const sheets = metadata(plans),
      zip = new JSZip(),
      xml = (path, s) => zip.file(path, decl + s),
      images = new Map();
    const version = '审核通过',
      label = plans[0].month + ' 赠品备货 · ' + version;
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
            index === 0
              ? '每笔备货只统计一次。未填单价或数量的明细不计入金额，剩余 PO 仅记录。'
              : '数量单位为件，金额单位为人民币元。同一备货记录在多个场景展示时只计一次。',
          ],
          25,
          () => 5,
        ) +
        row(3, s.cols, 30, () => 2);
      for (const [idx, data] of s.rows.entries()) {
        body += row(
          idx + 4,
          data,
          s.pictures ? Math.max(65, String(data[1]).split('\n').length * 18) : 42,
          (j, v) => (s.prices.includes(j) ? 3 : typeof v === 'number' || v?.f ? 4 : 0),
        );
        if (s.pictures) {
          const gift = data[7].image,
            src = D.image(gift);
          if (!src) continue;
          if (!images.has(src)) {
            const path = 'media/product' + (images.size + 1) + '.jpg';
            images.set(src, path);
            zip.file('xl/' + path, await thumbnail(gift), { base64: true });
          }
          links.push(['image', '../' + images.get(src)]);
          drawings.push(
            `<xdr:oneCellAnchor><xdr:from><xdr:col>7</xdr:col><xdr:colOff>171450</xdr:colOff><xdr:row>${idx + 3}</xdr:row><xdr:rowOff>38100</xdr:rowOff></xdr:from><xdr:ext cx="742950" cy="742950"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${links.length}" name="${esc(gift.name)}"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId${links.length}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`,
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
    const url = URL.createObjectURL(
      await zip.generateAsync({
        type: 'blob',
        compression: 'DEFLATE',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = `${plans[0].month}_${plans.length === 1 ? plans[0].name + '_V' + plans[0].version : '月度'}_赠品备货汇总_${version}.xlsx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  return { album, download };
})();
