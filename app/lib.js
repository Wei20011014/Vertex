'use strict';
const data = window.STUDY,
  D = document;
const $ = (s, p = D) => p.querySelector(s),
  $$ = (s, p = D) => Array.from(p.querySelectorAll(s));
const topBar = $('#top'),
  nav = $('#nav'),
  main = $('#main'),
  side = $('#side'),
  divider = $('#split'),
  pop = $('#pop'),
  dlg = $('#dialog');
const esc = (x) =>
  String(x ?? '').replace(
    /[<>"'&]/g,
    (k) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[k]
  );
const f = (n, d = 6) => (n == null ? '—' : Number(n).toFixed(d)),
  pct = (n, d = 2) => f(100 * n, d) + '%',
  num = (n) => Number(n).toLocaleString('en-US'),
  sign = (n, d = 2) => (n > 0 ? '+' : '') + f(n, d),
  clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const ic = (k, size = 17) =>
  `<svg aria-hidden="true" class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${(
    GLYPHS[k] || GLYPHS.CircleHelp
  )
    .map(
      ([tag, attr]) =>
        `<${tag} ${Object.entries(attr)
          .map(([a, b]) => `${a}="${esc(b)}"`)
          .join(' ')}/>`
    )
    .join('')}</svg>`;
function btn(a, label, icon = '', cls = '', title = '', attrs = '') {
  return `<button type="button" class="${cls}" data-a="${esc(a)}" ${title ? `title="${esc(title)}" aria-label="${esc(title)}"` : ''} ${attrs}>${icon ? ic(icon) : ''}${label}</button>`;
}
const ib = (a, label, icon, cls = '') => btn(a, '', icon, 'square ' + cls, label);
const sel = (a, label, opts, v, cl = '') =>
  `<label class="choose ${cl}" title="${esc(label)}"><select data-set="${a}" aria-label="${esc(label)}">${opts.map(([k, t]) => `<option value="${esc(k)}" ${String(k) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>${ic('ChevronDown', 14)}</label>`;
const seg = (a, arr, v) =>
  `<span class="seg">${arr.map(([k, t]) => btn(a + ':' + k, esc(t), '', String(k) === String(v) ? 'on' : '', '', 'aria-pressed="' + (String(k) === String(v)) + '"')).join('')}</span>`;
const maths = (tex, display = false, safe = false) =>
  katex.renderToString(tex, {
    displayMode: display,
    trust: safe ? (ctx) => ctx.command === '\\htmlData' : false,
    strict: 'ignore',
    throwOnError: false,
    maxSize: 12,
    maxExpand: 700,
    output: 'htmlAndMathml',
  });
const r = String.raw;
const runMap = Object.fromEntries(data.runs.map((o) => [o.id, o]));
const STORE = 'vertex.public.v1';
let memoryOnly = false;
function loadState() {
  try {
    return JSON.parse(localStorage.getItem(STORE) || '{}') || {};
  } catch {
    return {};
  }
}
const prefs = {
  section: 'motion',
  marks: {},
  notes: [],
  narrow: false,
  w: 446,
  run: 'central-0.1',
  doc: 'brief',
  docPages: { brief: 1 },
  ...loadState(),
};
let lang = prefs.lang || (/^zh/i.test(navigator.language) ? 'zh' : 'en');

const tr = (en, zh) => (lang === 'zh' ? zh : en);
let chapters, papers, tips, views;
function refreshLabels() {
  D.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  chapters = {
    motion: [
      tr('Position', '位移'),
      'Activity',
      1,
      'demo',
      2,
      9,
      10,
      tr('How does a spring move?', '弹簧如何运动？'),
    ],
    velocity: [
      tr('Velocity', '速度'),
      'TrendingUp',
      2,
      'demo',
      4,
      4,
      8,
      tr('How fast is it moving?', '物体运动得有多快？'),
    ],
    error: [
      tr('Error', '误差'),
      'ChartSpline',
      3,
      'demo',
      6,
      1,
      8,
      tr('How close is the estimate?', '估计值离真实值有多远？'),
    ],
  };
  papers = Object.values(chapters).map((c) => c[0]);
  tips = {
    motion: tr(
      'The mass starts 1 metre from equilibrium. An angular frequency of 2 rad/s gives a period of π seconds.',
      '物体从距平衡点 1 米处出发。角频率为 2 弧度每秒，周期为 π 秒。'
    ),
    velocity: tr(
      'A forward difference looks ahead. A central difference uses a sample on each side so the leading errors cancel for this smooth curve.',
      '前向差分用当前与下一时刻的位置。中心差分在两侧取样，对这条光滑曲线，一阶误差会抵消。'
    ),
    error: tr(
      'Each experiment uses the same 60 timestamps. Squaring the residuals emphasizes larger misses. The square root returns the measure to m/s.',
      '每次实验都用相同的 60 个时刻。残差平方会放大较大偏差的影响，开方后单位变回米每秒。'
    ),
  };
  views = {
    project: [tr('Files', '资料库'), 'FolderOpen'],
    study: [tr('Study', '研究'), 'BookOpen'],
    map: [tr('Map', '画布'), 'Workflow'],
    runs: [tr('Runs', '实验库'), 'Table2'],
    pdf: [tr('Reader', '文献'), 'Library'],
    notes: [tr('Notes', '笔记'), 'NotebookPen'],
  };
}
refreshLabels();
const allSections = Object.keys(chapters),
  byPage = (p) => allSections[p - 1] || 'motion';
if (!allSections.includes(prefs.section)) prefs.section = 'motion';
if (!Object.hasOwn(runMap, prefs.run)) prefs.run = data.runs[0].id;
const st = {
  view: 'study',
  section: prefs.section,
  side: '',
  prevSide: '',
  compare: 'code',
  mobile: false,
  term: '',
  source: null,
  run: prefs.run,
  runQuery: '',
  sort: 'rmse',
  reverse: false,
  book: 'demo',
  cell: 2,
  time: 1.2,
};
function save() {
  try {
    localStorage.setItem(STORE, JSON.stringify(prefs));
  } catch {
    memoryOnly = true;
    toast(
      tr('Storage unavailable. Please export a notes backup.', '当前浏览器无法保存更改，请导出笔记备份。')
    );
  }
}
let timer;
function toast(text, ms = 2600) {
  const el = $('#notice');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(timer);
  timer = setTimeout(() => el.classList.remove('show'), ms);
}
function modal(title, content, cl = '') {
  closePop();
  dlg.className = cl;
  dlg.innerHTML = `<div class="head"><h2>${esc(title)}</h2>${ib('dismiss', tr('Close', '关闭'), 'X')}</div><div class="modalbody">${content}</div>`;
  if (!dlg.open) dlg.showModal();
}
function download(blob, name) {
  const a = D.createElement('a');
  a.download = name;
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 8000);
}
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast(tr('Copied', '已复制'));
  } catch {
    modal(
      tr('Copy text', '复制以下内容'),
      `<textarea id="copybox" readonly rows="9">${esc(text)}</textarea>`
    );
    $('#copybox').select();
  }
}
const chapter = () => chapters[st.section];
const markIcons = { yes: 'CircleCheck', flag: 'Flag' };
const reviewButtons = () =>
  `<div class="reviewline">${btn('memo', tr('Note', '记笔记'), 'Pencil', 'quiet')}<span class="spacer"></span>${btn('mark:flag', prefs.marks[st.section] === 'flag' ? tr('Flagged', '已存疑') : tr('Flag', '存疑'), 'Flag', prefs.marks[st.section] === 'flag' ? 'warn' : 'quiet')}${btn('mark:yes', prefs.marks[st.section] === 'yes' ? tr('Reviewed', '已审阅') : tr('Mark reviewed', '标为已审'), 'Check', prefs.marks[st.section] === 'yes' ? 'teal' : 'line')}</div>`;
function source(sec = st.section) {
  return st.source || chapters[sec].slice(3, 7);
}
function cellText(ref = source()) {
  const [key, i, start, end] = ref;
  return data.nb[key].cells[i - 1].source
    .split('\n')
    .slice(start - 1, end)
    .join('\n');
}
function table(headers, rows, cls = '') {
  return `<div class="tablewrap"><table class="${cls}"><thead><tr>${headers.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr class="${row.cls || ''}">${(row.cells || row).map((x) => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function subhead(label, right = '') {
  return `<div class="subhead"><h3>${label}</h3>${right}</div>`;
}
function stat(label, value, note = '', tone = '') {
  return `<div class="stat"><label>${label}</label><b class="${tone}">${value}</b><small>${note}</small></div>`;
}
function keybutton(k, title) {
  return btn('sec:' + k, title || chapters[k][0], 'ArrowUpRight', 'inline');
}
function sourceRow(section = st.section) {
  const [, , p, , cell] = chapters[section];
  return `<div class="sourcerow">${btn('compare:paper', tr('Guide · p. ', '讲义 · 第 ') + p + tr('', ' 页'), 'BookOpen', 'text') + btn('compare:code', tr('Code · Cell ', '代码 · 单元 ') + cell, 'Code2', 'text') + btn('compare:note', tr('Reference', '参考笔记'), 'NotebookPen', 'text')}</div>`;
}
const plain = (s, max = 15000) =>
  String(s || '')
    .replace(/\s+/g, ' ')
    .replace(/(?<=[\u3400-\u9FFF，。！？；]) (?=[\u3400-\u9FFF，。！？；])/g, '')
    .trim()
    .slice(0, max);
const isSmall = () => innerWidth <= 885;
const isOverlay = () => innerWidth <= 1130;
const rawChar = (s) => s.replace(/\s+/g, '').trim();
const topicFor = (b, i) =>
  b === 'demo' ? (i <= 2 ? 'motion' : i <= 4 ? 'velocity' : 'error') : st.section;
