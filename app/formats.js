'use strict';

// Import files as text and data only. / 导入时只读取文本和数据。
(() => {
  const groups = {
    pdf: 'pdf',
    document: 'md markdown tex latex docx',
    text: 'txt text json jsonl log rst bib',
    table: 'csv tsv xlsx',
    code: 'py pyi pyw ipynb js jsx mjs cjs ts tsx css html htm xml sql java kt scala sh bash c h cpp cxx cc hpp cs rs go swift r m jl lua php rb dart f f90 yaml yml toml',
    image: 'png jpg jpeg webp gif',
  };
  const supported = new Map(
    Object.entries(groups).flatMap(([kind, list]) => list.split(' ').map((ext) => ['.' + ext, kind]))
  );
  const assetExtensions = Object.freeze([...supported.keys()]);
  const suffix = (path) => /\.[a-z\d]+$/i.exec(String(path || ''))?.[0]?.toLowerCase() || '';
  const assetKind = (path) => supported.get(suffix(path)) || '';
  const MIB = 1024 ** 2;
  const assetMime = (path) => {
    const format = suffix(path).slice(1);
    if (!assetKind(path)) return 'application/octet-stream';
    if (assetKind(path) === 'image') return 'image/' + (format === 'jpg' ? 'jpeg' : format);
    return (
      {
        pdf: 'application/pdf',
        docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        json: 'application/json',
        csv: 'text/csv',
        tsv: 'text/tab-separated-values',
        ipynb: 'application/x-ipynb+json',
      }[format] || 'text/plain'
    );
  };
  const fail = (en, zh) => {
    throw Error(tr(en, zh));
  };
  const invalidXml = () =>
    fail('The Office file is damaged, encrypted or unsupported.', 'Office 文件损坏、加密或不受支持。');
  const limits = { rows: 3000, cols: 100, cells: 60000, chars: 1200000, sheets: 32, blocks: 12000 };
  const clipped = () =>
    tr('Showing part of this file. The original is preserved.', '仅预览了部分内容，原件已保留。');

  function decode(bytes) {
    let label = 'utf-8';
    if (bytes[0] === 0xff && bytes[1] === 0xfe) label = 'utf-16le';
    if (bytes[0] === 0xfe && bytes[1] === 0xff) label = 'utf-16be';
    let value;
    try {
      value = new TextDecoder(label, { fatal: true }).decode(bytes);
    } catch {
      fail('Use UTF-8 or UTF-16 with a byte-order mark.', '请使用 UTF-8 或带字节顺序标记的 UTF-16 编码。');
    }
    if (value.includes('\0'))
      fail('Binary content is not supported as text.', '文本文件中包含不支持的二进制内容。');
    return value.replace(/\r\n?/g, '\n');
  }

  function raster(bytes) {
    const tag = (i) => String.fromCharCode(...bytes.slice(i, i + 4));
    if (tag(0) === '\x89PNG' && tag(4) === '\r\n\x1a\n') return 'image/png';
    if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
    if (tag(0) === 'GIF8' && (bytes[4] === 55 || bytes[4] === 57) && bytes[5] === 97) return 'image/gif';
    if (tag(0) === 'RIFF' && tag(8) === 'WEBP') return 'image/webp';
    return '';
  }

  function readCode(text, format) {
    let cells;
    if (format === 'ipynb') {
      try {
        const raw = JSON.parse(text).cells;
        if (!Array.isArray(raw) || !raw.length || raw.length > 1000) throw Error();
        cells = raw.map((c) => {
          const source =
            Array.isArray(c.source) && c.source.every((s) => typeof s === 'string')
              ? c.source.join('')
              : c.source;
          if (typeof source !== 'string' || !['markdown', 'code', 'raw'].includes(c.cell_type))
            throw Error();
          return { kind: c.cell_type, source: source.replace(/\r\n?/g, '\n') };
        });
      } catch {
        fail('Open a notebook with 1–1,000 valid cells.', '请选择包含 1 到 1,000 个有效单元的笔记本。');
      }
    } else cells = [{ kind: 'code', source: text }];
    flatSource(cells);
    return cells;
  }

  // Parse quoted fields, embedded newlines, doubled quotes and blank cells.
  // 引号字段可包含换行、分隔符和转义的双引号。
  function delimited(s, sep, state) {
    const rows = [];
    let fields = [],
      field = '',
      quoted = false,
      afterQuote = false,
      cols = 0;
    const commit = () => {
      if (fields.length < limits.cols) fields.push(field);
      else state.truncated = true;
      field = '';
      afterQuote = false;
    };
    const finish = () => {
      commit();
      cols = Math.max(cols, fields.length);
      rows.push({ n: rows.length + 1, values: fields });
      fields = [];
    };
    const invalid = () => fail('Check quotation marks in the table.', '请检查表格中的引号。');
    for (let i = 0; i < s.length; i++) {
      if (rows.length >= limits.rows || (rows.length + 1) * cols > limits.cells || i > limits.chars) {
        state.truncated = true;
        return { name: '', rows, cols };
      }
      const ch = s[i];
      if (quoted) {
        if (ch === '"' && s[i + 1] === '"') {
          field += '"';
          i++;
        } else if (ch === '"') {
          quoted = false;
          afterQuote = true;
        } else field += ch;
      } else if (ch === sep) commit();
      else if (ch === '\n') finish();
      else if (afterQuote) {
        if (!/\s/.test(ch)) invalid();
      } else if (ch === '"' && !field) quoted = true;
      else field += ch;
    }
    if (quoted) invalid();
    if ((field || afterQuote || fields.length) && !quoted) finish();
    return { name: '', rows, cols };
  }

  // Parse Open XML relationships within the archive. External links are never opened.
  // 仅解析压缩包内部关系，不打开外部链接。
  const descendants = (root, name) => Array.from(root.getElementsByTagNameNS('*', name));
  const first = (root, name) => root.getElementsByTagNameNS('*', name)[0];
  const child = (root, name) => Array.from(root?.children || []).find((el) => el.localName === name);
  const attr = (el, name) =>
    Array.from(el?.attributes || []).find((a) => a.localName === name)?.value || '';
  const runs = (el) =>
    descendants(el, 't')
      .map((t) => t.textContent)
      .join('');
  function office(bytes) {
    const files = safeUnzip(bytes, { maxTotal: 64 * MIB, maxEntry: 32 * MIB });
    const get = (path) => (Object.hasOwn(files, path) ? files[path] : null);
    function xml(path) {
      const bytes = get(path);
      if (!bytes || bytes.length > 20 * MIB) invalidXml();
      const raw = decode(bytes);
      if (/<!DOCTYPE|<!ENTITY/i.test(raw)) invalidXml();
      const doc = new DOMParser().parseFromString(raw, 'application/xml');
      if (!doc.documentElement || first(doc, 'parsererror')) invalidXml();
      return doc;
    }
    function relations(path) {
      const split = path.lastIndexOf('/') + 1,
        folder = path.slice(0, split),
        relPath = folder + '_rels/' + path.slice(split) + '.rels';
      const map = new Map();
      if (!get(relPath)) return map;
      for (const el of descendants(xml(relPath), 'Relationship')) {
        if (/^external$/i.test(attr(el, 'TargetMode'))) continue;
        let to = attr(el, 'Target');
        try {
          to = decodeURIComponent(to);
        } catch {
          continue;
        }
        if (!to || /[:\\\u0000-\u001f]/.test(to) || to.startsWith('//')) continue;
        let segments = [];
        for (const part of (to.startsWith('/') ? to : folder + to).split('/')) {
          if (part === '..') {
            if (!segments.length) {
              segments = null;
              break;
            }
            segments.pop();
          } else if (part && part !== '.') segments.push(part);
        }
        if (segments) map.set(attr(el, 'Id'), segments.join('/'));
      }
      return map;
    }
    return { get, xml, relations };
  }

  function workbook(bytes, state) {
    const { get, xml, relations } = office(bytes),
      book = 'xl/workbook.xml';
    const sheets = descendants(xml(book), 'sheet');
    if (!sheets.length) invalidXml();
    const rel = relations(book),
      shared = get('xl/sharedStrings.xml') ? descendants(xml('xl/sharedStrings.xml'), 'si').map(runs) : [];
    const result = [];
    let count = 0,
      chars = 0;
    for (const sheet of sheets) {
      if (result.length >= limits.sheets || count >= limits.cells || chars > limits.chars) {
        state.truncated = true;
        break;
      }
      if (['hidden', 'veryHidden'].includes(attr(sheet, 'state'))) {
        state.hidden = true;
        continue;
      }
      const path = rel.get(attr(sheet, 'id'));
      if (!path || !get(path)) invalidXml();
      const worksheet = xml(path);
      const content = first(worksheet, 'sheetData');
      if (!content) {
        state.truncated = true;
        continue;
      }
      const hidden = new Set();
      for (const col of descendants(worksheet, 'col')) {
        if (!['1', 'true'].includes(attr(col, 'hidden'))) continue;
        const from = Math.max(1, Number(attr(col, 'min'))),
          to = Math.min(limits.cols, Number(attr(col, 'max')));
        for (let i = from; i <= to; i++) hidden.add(i - 1);
        state.hidden = true;
      }
      const rows = [];
      let cols = 0;
      for (const row of content.children) {
        if (row.localName !== 'row') continue;
        if (rows.length >= limits.rows || count >= limits.cells || chars > limits.chars) {
          state.truncated = true;
          break;
        }
        if (['1', 'true'].includes(attr(row, 'hidden'))) {
          state.hidden = true;
          continue;
        }
        const values = [];
        let cursor = 0;
        for (const cell of row.children) {
          if (cell.localName !== 'c') continue;
          const ref = /^[A-Z]{1,3}/.exec(attr(cell, 'r'));
          const col = ref ? [...ref[0]].reduce((n, c) => 26 * n + c.charCodeAt(0) - 64, 0) - 1 : cursor;
          if (col >= limits.cols) {
            state.truncated = true;
            break;
          }
          cursor = col + 1;
          if (hidden.has(col)) continue;
          const kind = attr(cell, 't'),
            formula = child(cell, 'f');
          let value = child(cell, 'v')?.textContent ?? '';
          if (kind === 's') value = shared[Number(value)] ?? '';
          else if (kind === 'inlineStr') value = runs(cell);
          else if (kind === 'b' && value) value = value === '1' ? 'TRUE' : 'FALSE';
          if (formula) {
            state.formulas = true;
            if (!value) value = '=' + formula.textContent;
          }
          if (chars + value.length > limits.chars) {
            state.truncated = true;
            break;
          }
          chars += value.length;
          values[col] = value;
        }
        cols = Math.max(cols, values.length);
        const rowNo = Number(attr(row, 'r'));
        rows.push({ n: Number.isInteger(rowNo) && rowNo > 0 ? rowNo : rows.length + 1, values });
        count += Math.max(values.length, 1);
      }
      result.push({ name: attr(sheet, 'name'), rows, cols });
    }
    return result;
  }

  // Translate a small, structural subset of Office Math. Treat all runs as literal symbols.
  // 按结构转换常用 Office 公式，文本片段始终作为字面符号处理。
  function wordMath(node) {
    if (node.textContent.length > 4000 || node.getElementsByTagName('*').length > 3000) return '';
    function tex(el, depth = 0) {
      if (!el || depth > 48) throw Error();
      const field = (k) => tex(child(el, k), depth + 1);
      switch (el.localName) {
        case 't':
          return el.textContent.replace(/[\\{}_^$#%~&]/g, (s) =>
            s === '\\' ? '\\backslash ' : s === '~' ? '\\sim ' : s === '^' ? '\\hat{}' : '\\' + s
          );
        case 'f':
          return '\\frac{' + field('num') + '}{' + field('den') + '}';
        case 'sSub':
          return '{' + field('e') + '}_{' + field('sub') + '}';
        case 'sSup':
          return '{' + field('e') + '}^{' + field('sup') + '}';
        case 'sSubSup':
          return '{' + field('e') + '}_{' + field('sub') + '}^{' + field('sup') + '}';
        case 'rad': {
          const degree = child(el, 'deg') && field('deg');
          return '\\sqrt' + (degree ? '[{' + degree + '}]' : '') + '{' + field('e') + '}';
        }
        case 'd': {
          const open = attr(first(el, 'begChr'), 'val') || '(',
            close = attr(first(el, 'endChr'), 'val') || ')';
          if (!['()', '[]', '||'].includes(open + close)) throw Error();
          return '\\left' + open + field('e') + '\\right' + close;
        }
        case 'oMath':
        case 'r':
        case 'e':
        case 'sub':
        case 'sup':
        case 'num':
        case 'den':
        case 'deg':
          return Array.from(el.children)
            .filter((n) => !n.localName.endsWith('Pr'))
            .map((n) => tex(n, depth + 1))
            .join('');
        default:
          throw Error();
      }
    }
    try {
      return tex(node);
    } catch {
      return '';
    }
  }
  function word(bytes, state) {
    const { get, xml, relations } = office(bytes),
      path = 'word/document.xml';
    const body = first(xml(path), 'body');
    if (!body) invalidXml();
    const rel = relations(path),
      media = new Map(),
      blocks = [];
    let chars = 0,
      embedded = 0,
      cellCount = 0;
    function image(id) {
      const key = rel.get(id),
        b = key && get(key),
        mime = b && raster(b);
      if (!mime || embedded + b.length > 12 * MIB) {
        state.truncated = true;
        return '';
      }
      embedded += b.length;
      if (!media.has(key)) {
        let binary = '';
        for (let i = 0; i < b.length; i += 16384)
          binary += String.fromCharCode(...b.subarray(i, i + 16384));
        media.set(key, 'data:' + mime + ';base64,' + btoa(binary));
      }
      return media.get(key);
    }
    for (const el of body.children) {
      if (chars > limits.chars || blocks.length >= limits.blocks) {
        state.truncated = true;
        break;
      }
      if (el.localName === 'p') {
        const style = attr(first(el, 'pStyle'), 'val');
        const parts = [];
        let math;
        for (const part of el.getElementsByTagName('*')) {
          if (math?.contains(part)) continue;
          if (part.localName === 'oMath') {
            math = part;
            const formula = wordMath(part);
            if (formula) parts.push({ formula, value: '\\(' + formula + '\\)' });
            else {
              state.simpleMath = true;
              parts.push({ value: runs(part) });
            }
          }
          if (part.localName === 't') parts.push({ value: part.textContent });
          if (part.localName === 'tab' && part.parentElement.localName === 'r') parts.push({ value: '\t' });
          if (part.localName === 'br' || part.localName === 'cr') parts.push({ value: '\n' });
          if (part.localName === 'blip') {
            const src = image(attr(part, 'embed'));
            if (src) parts.push({ src });
          }
        }
        const text = parts.map((p) => p.value || '').join('');
        chars += text.length;
        if (parts.length) blocks.push({ type: 'word', style, parts, text });
      } else if (el.localName === 'tbl') {
        const rows = [];
        let cols = 0;
        for (const row of el.children) {
          if (row.localName !== 'tr') continue;
          if (cellCount >= limits.cells || chars > limits.chars) {
            state.truncated = true;
            break;
          }
          const values = [];
          for (const cell of row.children) {
            if (cell.localName !== 'tc') continue;
            if (values.length >= limits.cols) {
              state.truncated = true;
              break;
            }
            const value = Array.from(cell.children)
              .filter((p) => p.localName === 'p')
              .map(runs)
              .join('\n');
            values.push(value);
            chars += value.length;
          }
          cols = Math.max(cols, values.length);
          cellCount += Math.max(values.length, 1);
          rows.push({ n: rows.length + 1, values });
        }
        blocks.push({ type: 'table', table: { name: '', rows, cols } });
      }
    }
    return blocks;
  }

  // Local references never trigger a request. / 本地引用不会自动发起网络请求。
  function localName(value) {
    let name = value.trim().replace(/^<|>$/g, '').split('#')[0].split('?')[0];
    try {
      name = decodeURIComponent(name);
    } catch {
      /* Literal percent in filename. */
    }
    if (!name || name.length > 1000 || /^(?:[a-z][\w+.-]*:|[\\/])|[\\\0-\x1f]/i.test(name)) return '';
    return name;
  }
  const linkPat =
    /(!?)\[([^\]\n]{0,300})\]\((<[^>\n]{1,999}>|[^)\n]{1,999})\)|\\(includegraphics\*?|include|input|bibliography|href|url)(?:\[[^\]\n]{0,250}\])?\{([^{}\n]{1,999})\}/g;
  function linkTarget(m) {
    return localName((m[5] || m[3]).replace(/\s+["'][^"']*["']\s*$/, ''));
  }
  function references(source) {
    const names = new Set();
    for (const m of source.matchAll(linkPat)) {
      const name = linkTarget(m);
      if (name) names.add(name);
      if (names.size >= 500) break;
    }
    return [...names];
  }
  function jsonPreview(text, state) {
    let value;
    try {
      value = JSON.parse(text);
    } catch {
      state.invalidJson = true;
      return text;
    }
    // Keep source precision, key order and duplicate keys intact. Avoid indenting deep structures.
    // 保留原数字精度、键顺序与重复键。过深的结构按原文显示。
    if (text.length > 200000) return text;
    let depth = 0;
    for (const [c] of text.matchAll(/"(?:\\.|[^"\\])*"|[{}\[\]]/g)) {
      if (c === '{' || c === '[') depth++;
      if (c === '}' || c === ']') depth--;
      if (Math.abs(depth) > 40) return text;
    }
    const compact = JSON.stringify(value);
    if (compact.replace(/\s/g, '') !== text.replace(/\s/g, '')) return text;
    const formatted = JSON.stringify(value, null, 2);
    return formatted.length < limits.chars ? formatted : text;
  }
  function tableText(table) {
    return (
      (table.name ? table.name + '\n' : '') + table.rows.map((row) => row.values.join('\t')).join('\n')
    );
  }
  function blocksText(blocks) {
    return blocks.map((block) => (block.table ? tableText(block.table) : block.text || '')).join('\n');
  }
  // Count blank cells too. Sparse sheets can become large rectangular HTML tables.
  // 空单元格也计入上限，避免稀疏工作表生成过大的 HTML 表格。
  function boundGrids(data) {
    let left = limits.cells;
    for (const table of data.tables || data.blocks?.filter((b) => b.table).map((b) => b.table) || []) {
      const maxRows = Math.min(limits.rows, Math.floor(left / Math.max(1, table.cols)));
      if (table.rows.length > maxRows) {
        table.rows.length = maxRows;
        data.truncated = true;
      }
      left -= table.rows.length * Math.max(1, table.cols);
    }
  }

  async function parseAsset(file, path = file?.name || '') {
    const kind = assetKind(path),
      format = suffix(path).slice(1);
    if (!kind) fail('Unsupported file format.', '暂不支持此文件格式。');
    const data = { kind, format, text: '', references: [] };
    if (kind === 'pdf') return data;
    const maxMiB = kind === 'image' || format === 'docx' || format === 'xlsx' ? 32 : 12;
    if (file.size > maxMiB * MIB)
      fail('Limit this file to ' + maxMiB + ' MB.', '该类文件上限为 ' + maxMiB + ' MB。');
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (kind === 'image') {
      if (raster(bytes) !== assetMime(path))
        fail('The image does not match its format.', '图片内容与格式不符。');
      data.mime = assetMime(path);
      if (typeof createImageBitmap === 'function') {
        try {
          const sample = await createImageBitmap(new Blob([bytes], { type: data.mime }), {
            resizeWidth: 1,
            resizeHeight: 1,
          });
          sample.close();
        } catch {
          fail('Could not decode this image.', '无法解码此图片。');
        }
      }
      return data;
    }
    if (format === 'docx') {
      data.blocks = word(bytes, data);
      boundGrids(data);
      data.text = blocksText(data.blocks);
    } else if (format === 'xlsx') {
      data.tables = workbook(bytes, data);
      boundGrids(data);
      data.text = data.tables.map(tableText).join('\n');
    } else {
      const text = decode(bytes);
      if (kind === 'code') {
        data.cells = readCode(text, format);
        data.text = data.cells.map((c) => c.source).join('\n');
        data.references = references(
          data.cells
            .filter((c) => c.kind === 'markdown')
            .map((c) => c.source)
            .join('\n')
        );
      } else if (kind === 'table') {
        data.tables = [delimited(text, format === 'tsv' ? '\t' : ',', data)];
        boundGrids(data);
        data.text = tableText(data.tables[0]);
      } else {
        data.text = text.slice(0, limits.chars);
        data.truncated = text.length > limits.chars;
        if (kind === 'document') {
          data.blocks = markupBlocks(data.text, format === 'tex' || format === 'latex', data);
          boundGrids(data);
          data.references = references(
            data.blocks
              .filter((b) => b.type !== 'code' && b.type !== 'raw')
              .map((b) => b.text || '')
              .join('\n')
          );
        }
        if (format === 'json' && !data.truncated) data.text = jsonPreview(text, data);
      }
    }
    data.text = data.text.slice(0, limits.chars);
    return data;
  }

  function markupBlocks(text, tex, state) {
    if (tex && text.includes('\\begin{document}')) {
      const title = /\\title\{([^{}\n]+)\}/.exec(text)?.[1];
      text =
        (title ? '# ' + title + '\n' : '') + text.split('\\begin{document}')[1].split('\\end{document}')[0];
    }
    const lines = text.split('\n'),
      blocks = [];
    let paragraph = [];
    function flush() {
      if (paragraph.length) blocks.push({ type: 'p', text: paragraph.join('\n') });
      paragraph = [];
    }
    const splitCells = (line) =>
      line
        .trim()
        .replace(/^\||\|$/g, '')
        .split('|')
        .slice(0, limits.cols)
        .map((s) => s.trim());
    for (let i = 0; i < lines.length; i++) {
      if (blocks.length >= limits.blocks) {
        state.truncated = true;
        break;
      }
      const original = lines[i],
        line = original.trim(),
        next = lines[i + 1]?.trim();
      if (!line) {
        flush();
        continue;
      }
      if (tex && line.startsWith('%')) continue;
      let match;
      if ((match = /^(```|~~~|\\begin\{verbatim\}|\\begin\{lstlisting\})/.exec(line))) {
        flush();
        const close = match[1].replace('begin', 'end'),
          code = [];
        while (++i < lines.length && !lines[i].trim().startsWith(close)) code.push(lines[i]);
        blocks.push({ type: 'code', text: code.join('\n') });
      } else if (
        (match = /^(\$\$|\\\[|\\begin\{(equation|align|gather|multline|displaymath)\*?\})/.exec(line))
      ) {
        flush();
        const start = match[1],
          end = start === '\\[' ? '\\]' : start.replace('begin', 'end');
        const parts = [line.slice(start.length)];
        while (!parts.at(-1).includes(end) && i + 1 < lines.length) parts.push(lines[++i]);
        const body = parts.join('\n');
        const at = body.indexOf(end);
        if (at === -1) {
          blocks.push({ type: 'raw', text: start + body });
          continue;
        }
        const formula = body
          .slice(0, at)
          .replace(/\\label\{[^{}]*\}/g, '')
          .trim();
        const env =
          match[2] === 'align' ? 'aligned' : ['gather', 'multline'].includes(match[2]) ? 'gathered' : '';
        blocks.push({
          type: 'equation',
          text: env ? '\\begin{' + env + '}' + formula + '\\end{' + env + '}' : formula,
        });
        if (body.slice(at + end.length).trim()) paragraph.push(body.slice(at + end.length).trim());
      } else if (
        (match = /^(#{1,6})\s+(.+)/.exec(line)) ||
        (match = /^\\(chapter|section|subsection|subsubsection|title)\*?\{(.+)\}\s*$/.exec(line))
      ) {
        flush();
        blocks.push({
          type: 'heading',
          size: ['chapter', 'title', 'section', '#'].includes(match[1]) ? 2 : 3,
          text: match[2],
        });
      } else if (
        line.includes('|') &&
        next &&
        next.includes('|') &&
        splitCells(next).every((s) => /^:?-{2,}:?$/.test(s))
      ) {
        flush();
        const first = splitCells(line),
          rows = [{ n: 1, values: first }];
        let cols = first.length;
        i++;
        while (i + 1 < lines.length && lines[i + 1].includes('|')) {
          const cells = splitCells(lines[++i]);
          if (
            rows.length >= limits.rows ||
            (rows.length + 1) * Math.max(cols, cells.length) > limits.cells
          ) {
            state.truncated = true;
            continue;
          }
          rows.push({ n: rows.length + 1, values: cells });
          cols = Math.max(cols, cells.length);
        }
        blocks.push({ type: 'table', table: { name: '', rows, cols, header: true } });
      } else if ((match = /^(?:[-*+]|\d+[.)]|\\item)\s+(.+)/.exec(line))) {
        flush();
        blocks.push({ type: 'bullet', text: match[1] });
      } else if (line.startsWith('> ')) {
        flush();
        blocks.push({ type: 'quote', text: line.slice(2) });
      } else if (
        tex &&
        /^\\(?:begin|end)\{(?:itemize|enumerate|figure|center|abstract)\}|^\\maketitle$/.test(line)
      ) {
        flush();
      } else {
        if (line.startsWith('![') || line.startsWith('\\includegraphics')) flush();
        paragraph.push(original);
        if (paragraph.length >= 80) flush();
      }
    }
    flush();
    return blocks;
  }

  function imageTag(src, title) {
    if (typeof src !== 'string' || !/^(blob:|data:image\/(?:png|jpeg|gif|webp);base64,)/i.test(src))
      return '';
    return `<img loading="lazy" decoding="async" src="${esc(src)}" alt="${esc(title)}">`;
  }
  function richText(text, resolve, budget) {
    const raw = (value) => {
      const s = value
        .replace(/\\textbf\{([^{}\n]*)\}/g, '**$1**')
        .replace(/\\(?:emph|textit|texttt|caption)\{([^{}\n]*)\}/g, '$1');
      const cost = s.split('$').length - 1 + (s.match(/\\[[(]/g) || []).length;
      if (s.length > 16000 || cost > budget.math * 2) return esc(value).replace(/\n/g, '<br>');
      budget.math -= Math.ceil(cost / 2);
      try {
        return md(s);
      } catch {
        return esc(s);
      }
    };
    let html = '',
      offset = 0;
    for (const m of text.matchAll(linkPat)) {
      if (budget.links-- <= 0) break;
      html += raw(text.slice(offset, m.index));
      const name = linkTarget(m),
        label = m[2] || m[5] || m[3];
      const pic = m[1] || m[4]?.startsWith('includegraphics');
      const src = pic && name && budget.images-- > 0 ? resolve(name) : '';
      const img = src && imageTag(src, label);
      if (img) html += img;
      else if (
        name &&
        !pic &&
        typeof shelfCurrent === 'function' &&
        shelfCurrent() &&
        relatedItem(shelfCurrent(), name)
      ) {
        html += btn(
          'libOpen:' + relatedItem(shelfCurrent(), name).id,
          esc(label),
          'ArrowUpRight',
          'inline',
          name
        );
      } else
        html += `<span class="asset-citation" title="${esc(m[0])}">${esc(label)}${pic ? ' · ' + tr('Image unavailable', '图片不可用') : ''}</span>`;
      offset = m.index + m[0].length;
    }
    return html + raw(text.slice(offset));
  }
  function letters(index) {
    let out = '';
    for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26))
      out = String.fromCharCode(65 + ((n - 1) % 26)) + out;
    return out;
  }

  // Draw only a fully numeric series in source order. Never infer units or treat missing values as zeros.
  // 仅按原顺序绘制完整数值列。不推测单位，不用零代填。
  function seriesPreview({ rows, cols }) {
    if (cols < 2 || rows.length < 4 || rows.length > 3000) return '';
    const numeric = (s) =>
      typeof s === 'string' &&
      /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(s.trim()) &&
      Number.isFinite(Number(s));
    const header = rows[0].values;
    if (!header[0] || !header[1] || numeric(header[0]) || numeric(header[1])) return '';
    const x = [],
      y = [];
    for (const row of rows.slice(1)) {
      const [a, b] = row.values;
      if (!numeric(a) || !numeric(b) || (x.length && +a <= x.at(-1))) return '';
      x.push(+a);
      y.push(+b);
    }
    const min = Math.min(...y),
      max = Math.max(...y);
    if (!(min < max) || !Number.isFinite(max - min) || !Number.isFinite(x.at(-1) - x[0])) return '';
    const pts = y
      .map((v, i) =>
        [93 + 500 * ((x[i] - x[0]) / (x.at(-1) - x[0])), 140 - 116 * ((v - min) / (max - min))]
          .map((n) => n.toFixed(2))
          .join(',')
      )
      .join(' ');
    const label = esc(header[1].slice(0, 100)) + ' / ' + esc(header[0].slice(0, 100));
    const fmt = (v) => String(Number(v.toPrecision(4)));
    return `<figure class="asset-series"><figcaption>${label}</figcaption>
     <svg role="img" aria-label="${label}" viewBox="0 0 640 174">
     <path stroke="var(--line)" d="M93 24H593 M93 82H593 M93 140H593"/>
     <polyline stroke="var(--violet)" vector-effect="non-scaling-stroke" stroke-linejoin="round" fill="none" stroke-width="2.3" points="${pts}"/>
     <g fill="var(--muted)" text-anchor="end" font-size="12">
       <text x="84" y="28">${fmt(max)}</text><text x="84" y="144">${fmt(min)}</text>
       <text x="93" y="164" text-anchor="middle">${fmt(x[0])}</text><text x="593" y="164" text-anchor="middle">${fmt(x.at(-1))}</text>
     </g></svg></figure>`;
  }
  function renderTable(sheet, loc, preview = false) {
    const { name, rows, cols } = sheet;
    const columns = Array.from({ length: cols }, (_, i) => i);
    const heading = `<div class="asset-sheet-name">${name ? '<strong>' + esc(name) + '</strong>' : ''}<small>${rows.length} × ${cols}</small></div>`;
    if (!rows.length || !cols) return heading + `<p class="muted">${tr('Empty table', '空表')}</p>`;
    const header = columns.map((c) => `<th scope="col">${letters(c)}</th>`).join('');
    const content = rows
      .map(
        (
          { n, values },
          i
        ) => `<tr data-loc="${loc}-r${n}"${sheet.header && i === 0 ? ' class="asset-label"' : ''}>
      <th scope="row">${n}</th>${columns.map((c) => `<td>${esc(values[c])}</td>`).join('')}</tr>`
      )
      .join('');
    return `<section class="asset-grid" data-loc="${loc}">${heading}${preview ? seriesPreview(sheet) : ''}
     <div class="asset-scroll" tabindex="0" role="region" aria-label="${esc(name || tr('Data table', '数据表'))}">
     <table><thead><tr><th></th>${header}</tr></thead><tbody>${content}</tbody></table>
     </div></section>`;
  }
  function renderBlock(block, i, resolve, budget) {
    const loc = 'p' + (i + 1),
      attr = ` data-loc="${loc}"`;
    if (block.type === 'table') return renderTable(block.table, loc);
    if (block.type === 'word') {
      const tag = /^(?:heading|标题|title|subtitle|[1-6]$)/i.test(block.style) ? 'h3' : 'p';
      const parts = block.parts.map((p) => {
        if (p.src) return imageTag(p.src, tr('Embedded image', '内嵌图片'));
        if (p.formula && budget.math-- > 0) {
          try {
            return maths(p.formula, false);
          } catch {}
        }
        return esc(p.value).replace(/\n/g, '<br>');
      });
      return `<${tag}${attr}>${parts.join('')}</${tag}>`;
    }
    if (block.type === 'code' || block.type === 'raw')
      return `<pre${attr}><code>${esc(block.text)}</code></pre>`;
    if (block.type === 'equation') {
      if (block.text.length <= 8000 && budget.math-- > 0) {
        try {
          return `<div class="asset-equation"${attr}>${maths(block.text, true)}</div>`;
        } catch {}
      }
      return `<pre${attr}>${esc(block.text)}</pre>`;
    }
    const text = richText(block.text, resolve, budget);
    if (block.type === 'heading') return `<h${block.size}${attr}>${text}</h${block.size}>`;
    if (block.type === 'quote') return `<blockquote${attr}>${text}</blockquote>`;
    return `<div${attr} class="asset-${block.type}">${text}</div>`;
  }
  function renderAsset(asset, { resolve = () => '', sheetIndex } = {}) {
    const notices = [];
    if (asset.truncated) notices.push(clipped());
    if (asset.hidden)
      notices.push(
        tr(
          'Hidden sheets, rows and columns are omitted from this preview.',
          '预览中省略了隐藏的工作表、行和列。'
        )
      );
    if (asset.formulas)
      notices.push(
        tr('Saved values or formula text. Formulas do not run.', '显示缓存值或公式文本，不执行公式。')
      );
    if (asset.invalidJson)
      notices.push(tr('Invalid JSON. Showing the original text.', 'JSON 格式无效，已显示原文。'));
    if (asset.simpleMath)
      notices.push(
        tr(
          'Some Word equations are shown as plain text. Check the original for layout.',
          '部分 Word 公式以纯文本显示，排版请核对原件。'
        )
      );
    if (asset.format === 'xlsx')
      notices.push(
        tr('Raw values. Date cells may show serial numbers.', '显示原始数值，日期可能以序号呈现。')
      );
    const note = notices.length ? `<p class="asset-hint">${notices.join(' ')}</p>` : '';
    const budget = { math: 350, images: 180, links: 500 };
    let html = '';
    if (asset.kind === 'image')
      html = `<figure data-loc="p1">${imageTag(resolve(''), tr('Local image', '本机图片')) || tr('Image unavailable', '图片不可用')}</figure>`;
    else if (asset.tables?.[sheetIndex])
      html = renderTable(asset.tables[sheetIndex], 's' + (sheetIndex + 1), true);
    else if (asset.tables) html = asset.tables.map((s, i) => renderTable(s, 's' + (i + 1), true)).join('');
    else if (asset.blocks) html = asset.blocks.map((b, i) => renderBlock(b, i, resolve, budget)).join('');
    else if (asset.text) {
      const parts = asset.text.match(/[\s\S]{1,8000}/g) || [];
      html = `<pre class="asset-source">${parts.map((p, i) => `<span data-loc="p${i + 1}">${esc(p)}</span>`).join('')}</pre>`;
    }
    return `<div class="asset-reader">${note}${html || tr('No readable content.', '未找到可读内容。')}</div>`;
  }
  Object.assign(window, { assetExtensions, assetKind, assetMime, parseAsset, renderAsset });
})();
