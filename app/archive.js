'use strict';
function mapNode(k, h, detail, icon, go) {
  const active = st.section === k;
  return btn(
    go || 'sec:' + k,
    `<span class="nodeico">${ic(icon, 20)}</span><span><b>${h}</b><small>${detail}</small></span>${prefs.marks[k] ? ic(markIcons[prefs.marks[k]], 14) : ''}`,
    '',
    'node ' + (active ? 'active' : ''),
    h
  );
}
const downline = '<div class="downline"></div>';
function mapPage() {
  return `<article class="sheet map"><div class="kicker">${ic('Workflow')} ${tr('Computation map', '计算画布')}</div>
 <h1>${tr('From displacement to error', '从位移到误差')}</h1>
 <p class="lead">${tr('Choose any step to inspect its equation, code and guide.', '选择任意一步，查看相应的公式、代码和讲义。')}</p>
 <div class="graph">${mapNode('motion', tr('Position', '位置'), 'x(t) = cos(2t)', 'Activity')}<div class="fork"></div>
 <div class="pair">${mapNode('velocity', tr('Exact velocity', '真实速度'), '−2 sin(2t)', 'TrendingUp', 'jump:v') + mapNode('velocity', tr('Estimate', '速度估计'), tr('Finite differences', '有限差分'), 'GitBranch', 'jump:central')}</div>
 <div class="fork invert"></div>${mapNode('error', tr('Error over time', '逐时刻误差'), 'RMSE · MAE', 'ChartSpline')}
 ${downline}${mapNode('', tr('Compare 8 runs', '对比 8 次实验'), tr('2 methods × 4 steps', '2 种方法 × 4 种步长'), 'Table2', 'view:runs')}</div></article>`;
}
const runInfo = (x) =>
  (x.cfg.method === 'forward' ? tr('Forward', '前向差分') : tr('Central', '中心差分')) +
  ' · ' +
  x.cfg.dt +
  ' s';
function runRows() {
  const val = (x) => x.overall[st.sort] ?? x.cfg[st.sort] ?? x[st.sort];
  const a = data.runs
    .filter((x) => (x.id + ' ' + runInfo(x)).toLowerCase().includes(st.runQuery.trim().toLowerCase()))
    .sort(
      (x, y) =>
        (typeof val(x) === 'number' ? val(x) - val(y) : String(val(x)).localeCompare(String(val(y)))) *
        (st.reverse ? -1 : 1)
    );
  const keys = [
    ['method', tr('Experiment', '实验')],
    ['dt', 'h (s)'],
    ['rmse', 'RMSE'],
    ['mae', 'MAE'],
    ['max_abs', tr('Max |e|', '最大 |e|')],
  ];
  return a.length
    ? table(
        keys.map(([k, label]) =>
          btn(
            'sort:' + k,
            label + ic(st.sort === k ? (st.reverse ? 'ArrowDown' : 'ArrowUp') : 'ArrowUpDown', 13),
            '',
            'sort ' + (st.sort === k ? 'active' : '')
          )
        ),
        a.map((x) => ({
          cls: st.run === x.id ? 'current' : '',
          cells: [
            btn('run:' + x.id, runInfo(x), '', 'runname'),
            x.cfg.dt,
            f(x.overall.rmse),
            f(x.overall.mae),
            f(x.overall.max_abs),
          ],
        })),
        'runtable'
      )
    : `<p class="empty">${tr('No matching runs.', '没有匹配的实验。')}</p>`;
}
function runsPage() {
  return `<article class="sheet" data-scope="runs"><div class="kicker">${ic('Table2')} ${tr('Harmonic motion', '简谐运动')} · 60 ${tr('times per run', '个采样时刻')}</div>
 <h1>${tr('Compare the two methods', '比较两种方法')}</h1><p class="lead">${tr('Sort a column or open a row to inspect the velocity errors in m/s.', '按列排序或点开一行，查看以米每秒为单位的速度误差。')}</p>
 <div class="row spread flow"><label class="find">${ic('Search', 15)}<input id="runQuery" aria-label="${tr('Search runs', '搜索实验')}" placeholder="${tr('Method or step size', '方法或步长')}" value="${esc(st.runQuery)}"></label>${btn('downloadData', tr('Export JSON', '导出 JSON'), 'Download', 'line')}</div>
 <div id="runrows">${runRows()}</div></article>`;
}
function replaceRuns() {
  if ($('#runrows')) $('#runrows').innerHTML = runRows();
}
function runDetail(n) {
  const x = runMap[n],
    v = x.overall;
  return `<div class="runbody" data-scope="run"><div class="kicker">${ic('FlaskConical')} ${x.id}</div><h2>${runInfo(x)}</h2>
 <p class="small muted">n = ${v.n} · ${esc(x.time)}</p>
 <div class="stats three">${stat('RMSE', f(v.rmse), '', 'purple') + stat('MAE', f(v.mae)) + stat('Max |e|', f(v.max_abs))}</div>
 ${keybutton('error', tr('Plot the error', '查看误差曲线'))}
 ${subhead(tr('Configuration', '原始配置'), ib('copycfg', tr('Copy configuration', '复制配置'), 'Copy'))}
 <pre class="json">${esc(JSON.stringify(x.cfg, null, 2))}</pre>
 ${btn('jump:' + x.cfg.method, tr('See finite difference code', '查看差分代码'), 'Code2', 'inline')}</div>`;
}
function codeInk(s) {
  if (s.length > 2500) return esc(s);
  const pat =
    /(#.*$)|((?:[rfbu])?(?:'[^'\n]*'|"[^"\n]*"))|(\b(?:if|as|assert|import|from|def|for|else|elif|in|with|is|not|None|True|False|return|del|class|and|or|while|try|except|raise|continue|break)\b)|(\b\d+(?:\.\d+)?(?:e[+\-]?\d+)?\b)|(\b[a-zA-Z_]\w*(?=\s*\())/g;
  let h = '',
    i = 0;
  for (const m of s.matchAll(pat)) {
    const cl = ['comment', 'string', 'keyword', 'literal', 'function'][m.slice(1).findIndex(Boolean)];
    h += esc(s.slice(i, m.index)) + `<span class="py-${cl}">${esc(m[0])}</span>`;
    i = m.index + m[0].length;
  }
  return h + esc(s.slice(i));
}
function codeBlock(b, k, first = 0, last = 0, compact = false) {
  const cell = data.nb[b].cells[k - 1],
    raw = cell.source.split('\n'),
    lo = compact ? Math.max(1, first - 3) : 1,
    hi = compact ? Math.min(raw.length, last + 3) : raw.length;
  const lines = raw.slice(lo - 1, hi),
    indent = compact ? Math.min(100, ...lines.filter((x) => x.trim()).map((x) => x.search(/\S/))) : 0;
  return `<div class="codebox" data-nb="${b}" data-cell="${k}" data-scope="code"><div class="codetop"><span>${ic('Code2', 15)} ${tr('Cell', '单元')} ${k} ${compact ? tr(' · Lines ', ' · 行 ') + first + (first !== last ? '–' + last : '') : ''}</span><span class="spacer"></span>${ib('copycell:' + b + ':' + k, tr('Copy cell', '复制此代码单元'), 'Copy')}</div><div class="codearea">${lines.map((l, i) => `<div class="codeLine ${i + lo >= first && i + lo <= last ? 'selected' : ''}" data-l="${lo + i}"><button data-a="line:${b}:${k}:${lo + i}" title="${tr('Line', '行')} ${lo + i}">${lo + i}</button><code>${codeInk(l.slice(indent)) || ' '}</code></div>`).join('')}</div></div>`;
}
function bookPage() {
  const label = data.nb[st.book],
    ref = source();
  return `<article class="sheet book" data-scope="notebook"><div class="row spread flow"><div class="kicker">${ic('FileCode2')} ${tr('Source · Read only', '源文件 · 只读')}</div><div class="row">${btn('diff', tr('Compare revision', '对比版本'), 'Columns2', 'line') + btn('downloadNB', tr('Save a copy', '导出副本'), 'Download', 'line')}</div></div>
 <h1>${esc(label.name)}</h1>
 <div class="row flow">${sel(
   'book',
   'Notebook',
   Object.entries(data.nb).map(([k, v]) => [k, v.name]),
   st.book
 )}${sel(
   'cell',
   tr('Go to cell', '转到单元'),
   label.cells.map((c, i) => [
     i + 1,
     `${tr('Cell', '单元')} ${i + 1} · ${c.kind === 'code' ? 'Python' : tr('Text', '说明')}`,
   ]),
   st.cell
 )}</div>
 ${label.cells
   .map((cell, i) => {
     const chosen = ref[0] === st.book && ref[1] === i + 1;
     return `<section id="cell${i + 1}" class="cell" data-nb="${st.book}" data-cell="${i + 1}">${cell.kind === 'code' ? codeBlock(st.book, i + 1, chosen ? ref[2] : 0, chosen ? ref[3] : 0) : `<label class="cellLabel">${tr('Cell', '单元')} ${i + 1}</label><div class="cellprose">${md(cell.source)}</div>`}</section>`;
   })
   .join('')}</article>`;
}
function md(s) {
  if (s.length > 50000) return esc(s).replace(/\n/g, '<br>');
  const pat =
    /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$([^$\n]+?)\$|`([^`\n]+)`|\*\*([^*\n]+)\*\*/g;
  let out = '',
    i = 0;
  for (const m of s.matchAll(pat)) {
    out += esc(s.slice(i, m.index));
    i = m.index + m[0].length;
    out += m[5]
      ? '<code>' + esc(m[5]) + '</code>'
      : m[6]
        ? '<b>' + esc(m[6]) + '</b>'
        : maths(m[1] || m[2] || m[3] || m[4], !!(m[1] || m[2]));
  }
  return (out + esc(s.slice(i))).replace(/^#{1,4} (.*)$/gm, '<h3>$1</h3>').replace(/\n/g, '<br>');
}
function compareCode() {
  const [b, i, start, end] = source(),
    n = data.nb[b],
    ref = refs[st.section][st.term];
  return `<div class="comparebody" data-scope="counter"><div class="kicker">${ic('FileCode2')} ${esc(n.name)}</div>
 <h2>${esc(ref ? ref[0] : chapter()[0])}</h2>
 ${codeBlock(b, i, start, end, true)}
 ${btn('book:' + b + ':' + i, tr('Open full cell', '打开完整单元'), 'ArrowUpRight', 'inline')}
 ${ref && st.view === 'study' ? '' : `<p>${esc(ref ? ref[5] : tips[st.section])}</p>`}</div>`;
}
function compareNote() {
  return `<div class="comparebody" data-scope="counter"><div class="kicker">${ic('NotebookPen')} ${tr('Reference', '参考笔记')}</div><h2>${chapter()[7]}</h2><p>${tips[st.section]}</p>
 ${sourceRow()}${subhead(tr('Other topics', '相关主题'))}
 ${allSections
   .filter((k) => k !== st.section)
   .map((k) => btn('sec:' + k, chapters[k][0] + ic('ChevronRight', 14), chapters[k][1], 'linkrow'))
   .join('')}
 ${subhead(tr('My notes', '我的笔记'), btn('memo', tr('Add', '新建'), 'Plus', 'text'))}
 ${noteList(prefs.notes.filter((n) => n.section === st.section))}</div>`;
}
// Imported sources live only in this tab. Outputs and executable metadata are discarded.
async function openLocalCode(file) {
  if (!file) return;
  try {
    if (file.size > 12 * 1024 * 1024) throw Error(tr('File exceeds 12 MB.', '文件大于 12 MB。'));
    const bytes = await file.arrayBuffer(),
      src = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const isPy = /\.py$/i.test(file.name);
    if (!isPy && !/\.ipynb$/i.test(file.name)) throw TypeError();
    const raw = isPy ? [{ cell_type: 'code', source: src }] : JSON.parse(src).cells;
    if (!Array.isArray(raw) || !raw.length || raw.length > 1000) throw TypeError();
    const cells = raw.map((c) => {
      const v = c.source,
        source =
          typeof v === 'string'
            ? v
            : Array.isArray(v) && v.every((s) => typeof s === 'string')
              ? v.join('')
              : null;
      if (source === null || typeof c.cell_type !== 'string') throw TypeError();
      return { kind: c.cell_type, source: source.replace(/\r\n?/g, '\n') };
    });
    flatSource(cells);
    const key =
      'local' +
      Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) =>
        b.toString(16).padStart(2, '0')
      ).join('');
    data.nb[key] = { name: file.name, cells, isPy };
    revision = null;
    dlg.close();
    showBook(key, 1);
  } catch (e) {
    toast(
      e instanceof SyntaxError || e instanceof TypeError
        ? tr(
            'Open a UTF-8 Python file or a notebook with 1–1,000 cells.',
            '请选择 UTF-8 的 Python 文件或包含 1 到 1,000 个单元的笔记本。'
          )
        : e.message,
      4800
    );
  }
}
