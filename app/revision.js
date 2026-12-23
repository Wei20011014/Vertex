'use strict';
// A revision stays in memory. Read only the source and cell type, never outputs or metadata.
let revision = null;
let revisionRequest = 0;
function flatSource(cells, offset = 0) {
  const out = [];
  const sizeError = () =>
    Error(
      tr('Limit each file to 35,000 lines. Try a single cell.', '每份文件最多 35,000 行。请尝试单个单元。')
    );
  if (!Array.isArray(cells)) throw Error(tr('Invalid notebook.', '无效的 Notebook 文件。'));
  if (cells.length > 35000) throw sizeError();
  cells.forEach((c, j) => {
    if (!['code', 'markdown', 'raw'].includes(c?.kind) || typeof c.source !== 'string') {
      throw Error(tr('Unsupported cell type or invalid source.', '不支持的单元类型或源码格式无效。'));
    }
    const arr = c.source
      .replace(/\r\n?/g, '\n')
      .replace(/\n$/, '')
      .split('\n', 35001 - out.length);
    if (out.length + arr.length > 35000) throw sizeError();
    arr.forEach((t, i) => out.push({ kind: c.kind, t, i: i + 1, k: j + 1 + offset }));
  });
  return out;
}
function lineDiff(a, b) {
  const changes = [],
    equal = (i, j) => a[i].t === b[j].t && a[i].kind === b[j].kind;
  function line(op, x, y) {
    changes.push({ op, x, y });
  }
  let i = 0,
    j = 0,
    m = a.length,
    n = b.length;
  while (i < m && j < n && equal(i, j)) line(' ', a[i++], b[j++]);
  while (i < m && j < n && equal(m - 1, n - 1)) {
    --m;
    --n;
  }
  const width = n - j + 1;
  if ((m - i + 1) * width > 4800000)
    throw Error(
      tr(
        'Too many changes. Save a smaller .py file and compare it with one cell.',
        '差异范围太大。请选一段代码，保存成 .py 后对比单个单元。'
      )
    );
  const lcs = new Uint32Array((m - i + 1) * width),
    start = i,
    begin = j;
  const at = (u, v) => (u - start) * width + v - begin;
  for (let u = m - 1; u >= i; --u)
    for (let v = n - 1; v >= j; --v) {
      let k = at(u, v);
      lcs[k] = equal(u, v) ? 1 + lcs[k + width + 1] : Math.max(lcs[k + 1], lcs[k + width]);
    }
  while (i < m || j < n) {
    if (i < m && j < n && equal(i, j)) {
      line(' ', a[i++], b[j++]);
      continue;
    }
    if (j === n || (i < m && lcs[at(i + 1, j)] >= lcs[at(i, j + 1)])) {
      line('-', a[i++], null);
      continue;
    }
    line('+', null, b[j++]);
  }
  while (i < a.length) line(' ', a[i++], b[j++]);
  const groups = [];
  let plus = 0,
    minus = 0,
    prior = -10;
  changes.forEach((c, i) => {
    if (c.op === ' ') return;
    if (c.op === '+') plus++;
    else minus++;
    if (i - prior > 5) groups.push({ start: Math.max(i - 2, 0), end: i + 3 });
    else groups.at(-1).end = i + 3;
    prior = i;
  });
  return { plus, minus, blocks: groups.map((g) => changes.slice(g.start, g.end)) };
}
function revisionWarning(message) {
  if (dlg.open && $('.diffNav', dlg)) {
    let warning = $('.diffWarning', dlg);
    if (!warning) {
      warning = document.createElement('p');
      warning.className = 'risk diffWarning';
      warning.setAttribute('role', 'alert');
      $('.diffNav', dlg).after(warning);
    }
    warning.textContent = message;
  } else toast(message, 5500);
}
async function loadRevision(file) {
  if (!file || st.view !== 'book') return;
  const key = st.book,
    request = ++revisionRequest;
  try {
    if (file.size > 12 * 1024 * 1024) {
      throw Error(
        tr(
          'Select an .ipynb or .py file up to 12 MB. Try removing notebook outputs.',
          '请选择不超过 12 MB 的 .ipynb 或 .py 文件。可先清除输出。'
        )
      );
    }
    const src = await file.text();
    if (request !== revisionRequest || st.view !== 'book' || key !== st.book || !data.nb[key]) return;
    const nb = data.nb[key];
    let cells,
      base = 0;
    if (/\.py$/i.test(file.name)) {
      base =
        nb.cells[st.cell - 1]?.kind === 'code'
          ? Number(st.cell)
          : nb.cells.findIndex((x) => x.kind === 'code') + 1;
      if (!base)
        throw Error(
          tr(
            'This notebook has no code cells. Choose an .ipynb file to compare text.',
            '当前 Notebook 没有代码单元。请选择 .ipynb 文件对比文本。'
          )
        );
      cells = [{ source: src, kind: 'code' }];
    } else if (/\.ipynb$/i.test(file.name)) {
      const raw = JSON.parse(src);
      if (!Array.isArray(raw?.cells)) throw Error(tr('Invalid notebook.', '无效的 Notebook 文件。'));
      cells = raw.cells.map((c) => {
        const s = c?.source;
        if (typeof s === 'string') return { kind: c.cell_type, source: s };
        if (Array.isArray(s) && s.every((t) => typeof t === 'string'))
          return { kind: c.cell_type, source: s.join('') };
        throw Error(tr('Each notebook cell must contain text.', 'Notebook 各单元的源码必须是文本。'));
      });
    } else throw Error(tr('Choose an .ipynb or .py file.', '请选择 .ipynb 或 .py 文件。'));
    setRevision({ name: file.name, key, base, b: flatSource(cells), page: 0 }, base);
  } catch (e) {
    if (request === revisionRequest)
      revisionWarning(
        e instanceof SyntaxError || e instanceof TypeError || e instanceof DOMException
          ? tr('Could not read the file. Check its contents.', '无法识别文件，请检查文件内容。')
          : e.message
      );
  }
}
function setRevision(x, base) {
  if (!x || !data.nb[x.key]) return;
  try {
    const cells = data.nb[x.key].cells;
    if (base && cells[base - 1]?.kind !== 'code')
      throw Error(tr('Choose a code cell.', '请选择代码单元。'));
    const a = base ? flatSource([cells[base - 1]], base - 1) : flatSource(cells);
    const diff = lineDiff(a, x.b);
    revision = { ...x, ...diff, base };
    viewRevision(0);
  } catch (e) {
    if (dlg.open && revision) viewRevision(revision.page);
    revisionWarning(e.message);
  }
}
function diffLocation(row) {
  return row ? row.k + '·' + row.i : '';
}
function viewRevision(page = 0) {
  const x = revision;
  if (!x || !data.nb[x.key]) return;
  const nb = data.nb[x.key],
    n = x.blocks.length,
    i = (x.page = clamp(page, 0, Math.max(0, n - 1))),
    g = x.blocks[i] || [];
  const choices = x.base
    ? sel(
        'diffBase',
        tr('Original cell', '对比的原单元'),
        nb.cells.flatMap((c, j) =>
          c.kind === 'code' ? [[j + 1, tr('Original cell ', '原单元 ') + (j + 1)]] : []
        ),
        x.base
      )
    : tr('All source and notes', '全部代码与说明');
  const shown = g.slice(0, 350),
    hasRef = g.some((t) => t.x);
  const rows = shown
    .map(({ op, x, y }) => {
      const r = x || y,
        line = r.t.length > 1200 ? r.t.slice(0, 1200) + ' …' : r.t;
      return `<div class="changeLine ${op === '+' ? 'plus' : op === '-' ? 'minus' : ''}"><span>${diffLocation(x)}</span><span>${y && revision.base ? y.i : diffLocation(y)}</span><b>${op}</b><code>${r.kind === 'code' && line.length < 1000 ? codeInk(line) : esc(line)}</code></div>`;
    })
    .join('');
  const body = `<div class="row flow"><strong class="wrap">${esc(nb.name)}</strong> → <strong class="wrap">${esc(x.name)}</strong></div>
 <div class="row flow diffNav">${choices}<span class="spacer"></span><b class="good">+${x.plus}</b><b class="risk">−${x.minus}</b>${btn('pickChange', tr('Choose file', '换文件'), 'FileUp', 'line')}</div>
 ${
   n
     ? `<div class="row diffNav">${
         btn(
           'moveDiff:-1',
           '',
           'ChevronLeft',
           'square',
           tr('Previous change', '上一处'),
           i ? '' : 'disabled'
         ) +
         sel(
           'revision',
           tr('Jump to change', '定位改动'),
           x.blocks.map((r, j) => [j, tr('Change ', '改动 ') + (j + 1) + ' / ' + n]),
           i
         ) +
         btn(
           'moveDiff:1',
           '',
           'ChevronRight',
           'square',
           tr('Next change', '下一处'),
           i < n - 1 ? '' : 'disabled'
         )
       }<span class="spacer"></span><small>${tr('Original / New · Cell and line', '原版 / 新版 · 单元与行号')}</small></div>
 <div class="changeSet">${rows}</div>
 ${g.length > shown.length || shown.some((t) => (t.x || t.y).t.length > 1200) ? '<p class="risk small">' + tr('Preview limited to 350 lines and 1,200 characters per line.', '仅预览前 350 行，每行最多 1,200 字符。') + '</p>' : ''}`
     : '<p class="empty">' +
       tr('Both files have identical source lines.', '两份源码的文本行一致。') +
       '</p>'
 }
 <p class="small muted">${tr('Vertex compares source lines locally, ignoring cell boundaries, outputs and metadata. Imported code never runs.', '只在本机对比源码行，忽略单元边界、输出和元数据。不会执行导入的代码。')}</p>
 ${n ? `<div class="dialogfoot">${hasRef ? btn('diffTarget', tr('Show original', '定位原文'), 'ArrowUpRight', 'line') : ''}${btn('inspectChange', tr('Review with Codex', '交给 Codex'), 'PanelRight', 'primary')}</div>` : ''}`;
  modal(tr('Compare versions', '对比版本'), body, 'wide');
  $('.modalbody', dlg).scrollTop = 0;
}
function locateChange() {
  const x = revision,
    g = x?.blocks[x.page];
  if (!g || !data.nb[x.key]) return;
  const r = g.find((t) => t.op === '-')?.x || g.find((t) => t.x)?.x;
  if (r) showBook(x.key, r.k, r.i, r.i);
}
function inspectChange() {
  const x = revision,
    g = x?.blocks[x.page];
  if (!g || !data.nb[x.key]) return;
  const r = g.find((t) => t.op === '-')?.x || g.find((t) => t.x)?.x;
  const full = g.map((t) => t.op + ' ' + (t.x || t.y).t).join('\n'),
    evidence =
      full.length > 12500
        ? full.slice(0, 12500) + '\n' + tr('…remaining lines omitted', '…（其余差异省略）')
        : full;
  const location = r
    ? tr('Original cell ', '原单元 ') + r.k + tr(', line ', '，行 ') + r.i
    : tr('New lines', '新增片段');
  const c = {
    kind: 'revision',
    title: data.nb[x.key].name + ' ⇢ ' + x.name,
    text:
      tr('Change ', '改动 ') +
      (x.page + 1) +
      ' / ' +
      x.blocks.length +
      ' · ' +
      location +
      '\n' +
      evidence.slice(0, 240),
    section: r ? topicFor(x.key, r.k) : st.section,
    evidence,
  };
  openCodex(
    c,
    tr(
      'Review this change. Explain how behavior changes, identify inputs that could fail, and suggest a minimal test.',
      '审阅这一处改动。先解释行为变化，再指出可能出错的输入和最小验证方法。'
    )
  );
}
