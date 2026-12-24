(function (root) {
  'use strict';
  const xml = (s) =>
    String(s ?? '')
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const types = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  function ref(n) {
    return n > 26
      ? ref(Math.floor((n - 1) / 26)) + ref(((n - 1) % 26) + 1)
      : String.fromCharCode(64 + n);
  }
  async function download(title, columns, items, extraSheets = [], date = LsmData.day()) {
    const sheets = [{ title, columns, items }, ...extraSheets];
    const zip = new JSZip();
    const put = (name, content) =>
      zip.file(name, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${content}`);
    const relations = (entries) =>
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${entries.map(([type, path], i) => `<Relationship Id="rId${i + 1}" Type="${rel}/${type}" Target="${path}"/>`).join('')}</Relationships>`;
    put(
      '[Content_Types].xml',
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${types}.sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${types}.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="${types}.styles+xml"/></Types>`,
    );
    put('_rels/.rels', relations([['officeDocument', 'xl/workbook.xml']]));
    put(
      'xl/workbook.xml',
      `<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>${sheets.map((sheet, i) => `<sheet name="${xml(sheet.title)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    );
    put(
      'xl/_rels/workbook.xml.rels',
      relations([
        ...sheets.map((_, i) => ['worksheet', `worksheets/sheet${i + 1}.xml`]),
        ['styles', 'styles.xml'],
      ]),
    );
    put(
      'xl/styles.xml',
      `<styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="11"/><name val="Microsoft YaHei"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Microsoft YaHei"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1767B3"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf xfId="0" numFmtId="0" fontId="0" fillId="0" borderId="0"/><xf xfId="0" numFmtId="0" fontId="1" fillId="2" borderId="0" applyFill="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    );
    sheets.forEach(({ columns, items }, index) => {
      const rows = [columns.map((c) => c[1]), ...items.map((o) => columns.map((c) => o[c[0]] ?? ''))];
      const widths = columns.map((_, i) => {
        const w = rows.reduce(
          (n, r) => Math.max(n, String(r[i]).replace(/[^\x00-\xff]/g, 'xx').length + 4),
          14,
        );
        return `<col min="${i + 1}" max="${i + 1}" width="${Math.min(w, 68)}" customWidth="1"/>`;
      });
      const range = `A1:${ref(columns.length)}${rows.length}`;
      const cells = rows
        .map(
          (row, i) =>
            `<row r="${i + 1}" ht="${i ? 21 : 27}" customHeight="1">${row
              .map((v, j) => {
                const attr = `r="${ref(j + 1)}${i + 1}" s="${i ? 0 : 1}"`;
                return typeof v === 'number'
                  ? `<c ${attr}><v>${v}</v></c>`
                  : `<c ${attr} t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
              })
              .join('')}</row>`,
        )
        .join('');
      put(
        `xl/worksheets/sheet${index + 1}.xml`,
        `<worksheet xmlns="${ns}"><dimension ref="${range}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.join('')}</cols><sheetData>${cells}</sheetData><autoFilter ref="${range}"/></worksheet>`,
      );
    });
    const blob = await zip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      mimeType: types + '.sheet',
    });
    const a = document.createElement('a');
    a.download = `${title}_${date}.xlsx`;
    a.href = URL.createObjectURL(blob);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 15000);
  }
  async function read(file, schema) {
    if (!/\.xlsx$/i.test(file.name)) throw Error('请选择 .xlsx 格式的 Excel 文件。');
    if (file.size > 10 * 1024 * 1024) throw Error('文件超过 10 MB，请分批导入。');
    const zip = await JSZip.loadAsync(file);
    const elements = (el, tag) => Array.from(el.getElementsByTagNameNS('*', tag));
    async function parse(path) {
      const entry = zip.file(path);
      if (!entry) throw Error('无法读取工作簿，请检查 Excel 文件。');
      if (entry._data?.uncompressedSize > 20 * 1024 * 1024) throw Error('工作表过大，请分批导入。');
      const doc = new DOMParser().parseFromString(await entry.async('string'), 'application/xml');
      if (doc.querySelector('parsererror')) throw Error('工作表格式错误。');
      return doc;
    }
    const workbook = await parse('xl/workbook.xml'),
      rels = await parse('xl/_rels/workbook.xml.rels');
    const first = elements(workbook, 'sheet')[0],
      id = first?.getAttributeNS(rel, 'id') || first?.getAttribute('r:id');
    const target = elements(rels, 'Relationship')
      .find((r) => r.getAttribute('Id') === id)
      ?.getAttribute('Target');
    if (!target) throw Error('未找到首张工作表。');
    const sheet = await parse(target.startsWith('/') ? target.slice(1) : 'xl/' + target);
    const strings = zip.file('xl/sharedStrings.xml')
      ? elements(await parse('xl/sharedStrings.xml'), 'si').map((s) => s.textContent)
      : [];
    const styles = zip.file('xl/styles.xml') ? await parse('xl/styles.xml') : null;
    const formats = styles
      ? Array.from(elements(styles, 'cellXfs')[0]?.children || []).map((x) =>
          Number(x.getAttribute('numFmtId')),
        )
      : [];
    const customDates = styles
      ? elements(styles, 'numFmt')
          .filter((x) => /y+.*[md]|m+.*d/i.test(x.getAttribute('formatCode')))
          .map((x) => Number(x.getAttribute('numFmtId')))
      : [];
    const date1904 = ['1', 'true'].includes(
      elements(workbook, 'workbookPr')[0]?.getAttribute('date1904'),
    );
    let headers;
    const result = [];
    for (const row of elements(sheet, 'row')) {
      const r = Object.create(null);
      for (const c of elements(row, 'c')) {
        const col = c.getAttribute('r')?.match(/^[A-Z]+/)?.[0],
          t = c.getAttribute('t');
        let v = elements(c, 'v')[0]?.textContent ?? '';
        if (t === 's') v = strings[Number(v)] ?? '';
        else if (t === 'inlineStr') v = elements(c, 'is')[0]?.textContent ?? '';
        else if (
          v &&
          (!t || t === 'n') &&
          [
            ...customDates,
            14,
            15,
            16,
            17,
            22,
            27,
            28,
            29,
            30,
            31,
            34,
            35,
            36,
            50,
            51,
            52,
            53,
            54,
            55,
            56,
            57,
            58,
          ].includes(formats[Number(c.getAttribute('s'))])
        ) {
          v = new Date((Number(v) - (date1904 ? 24107 : 25569)) * 86400000).toISOString().slice(0, 10);
        }
        if (col && String(v).trim()) r[col] = String(v).trim();
      }
      if (!Object.keys(r).length) continue;
      if (!headers) {
        headers = r;
        continue;
      }
      const rec = Object.create(null);
      for (const [col, key] of Object.entries(headers)) rec[key] = r[col] || '';
      rec._line = Number(row.getAttribute('r'));
      result.push(rec);
    }
    const columns = Object.values(headers || {});
    const required = schema?.headers ?? ['活动代码', '供应商代码', '物料号', '赠品编号', '禁发原因'];
    const allowed = [...required, ...(schema?.optionalHeaders ?? [])];
    if (new Set(columns).size !== columns.length || columns.some(name=>!allowed.includes(name)) ||
        required.some((name) => !columns.includes(name)))
      throw Error(schema?.message ?? '请使用活动赠品黑名单导入模板，保留活动代码、供应商代码、物料号、赠品编号和禁发原因五列。');
    if (!result.length) throw Error('没有可导入的数据行。');
    return result;
  }
  root.LsmExcel = { download, read };
})(globalThis);
