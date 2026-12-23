'use strict';
let selection = null,
  popRect = null,
  pinned = false,
  convo = [],
  popJob = 0,
  editContext = null,
  editId = null,
  lastRef = null;
const bridge = {
  active: false,
  ready: false,
  info: tr('Offline', '离线阅读'),
  token: '',
  draft: '',
  context: null,
  messages: [],
  busy: false,
  job: 0,
};
async function connect() {
  if (location.protocol !== 'http:' || location.hostname !== '127.0.0.1') return;
  try {
    const res = await fetch('/api/status', {
      headers: { 'X-Vertex': 'client' },
      cache: 'no-store',
      redirect: 'error',
    });
    if (!res.ok) throw Error();
    const b = await res.json();
    if (!b.token || typeof b.ready !== 'boolean') throw Error();
    bridge.active = true;
    bridge.token = b.token;
    bridge.ready = b.ready;
    bridge.info = b.status;
  } catch {
    bridge.active = bridge.ready = false;
    bridge.token = '';
    bridge.info = tr('Disconnected', '本机连接已断开');
  }
  if (st.side === 'codex') renderSide();
  if ($('#codexOptions')?.open) {
    cxRender();
    if (bridge.ready && !cxMeta) cxLoad();
  }
}
async function apiCall(op, args, binary = false) {
  if (
    !bridge.active ||
    !bridge.token ||
    !['pdf', 'ask', 'options'].includes(op) ||
    (op !== 'pdf' && !bridge.ready)
  )
    throw Error(tr('The local service is unavailable.', '本机服务暂不可用。'));
  if (op === 'ask') args = { options: cxRequestSettings(), ...args };
  const res = await fetch('/api/' + op, {
    method: 'POST',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json', 'X-Vertex': bridge.token },
    body: JSON.stringify(args),
  });
  if (binary && res.ok) return res;
  const o = await res.json();
  if (!res.ok || o.error) throw Error(cxBridgeText(o.error) || tr('Request failed.', '请求失败。'));
  if (op === 'ask') cxRemember(o);
  return o;
}
function contextFor(el, text, pdf = null) {
  const code = el?.closest('[data-nb]'),
    doc = el?.closest('[data-pdf]');
  if (!code && !doc && !pdf && st.view === 'resource' && typeof resourceContext === 'function')
    return resourceContext(el, text);
  let section = st.section,
    ref = null,
    title = '',
    kind = 'study';
  if (code) {
    const b = code.dataset.nb,
      i = +code.dataset.cell,
      ln = el.closest('[data-l]');
    const first = ln ? +ln.dataset.l : 1,
      end = Math.min(
        data.nb[b].cells[i - 1].source.split('\n').length,
        first + text.split('\n').length - 1
      );
    section = topicFor(b, i);
    ref = [b, i, first, end];
    title = data.nb[b].name + tr(' · Cell ', ' · 单元 ') + i + (ln ? tr(' · Line ', ' · 行 ') + first : '');
    kind = 'code';
  } else if (doc || pdf) {
    pdf = pdf || { id: doc.dataset.pdf, p: +doc.dataset.p };
    if (pdf.id === 'brief') section = byPage(pdf.p);
    else section = prefs.links?.[pdf.id + ':' + pdf.p] || st.section;
    title = (paper.info[pdf.id]?.name || 'PDF') + tr(' · Page ' + pdf.p, ' · 第 ' + pdf.p + ' 页');
    kind = 'pdf';
  } else if (el?.closest('[data-scope=run]') || st.view === 'runs') {
    title = runMap[st.run] ? tr('Run · ', '实验 · ') + st.run : tr('Experiments', '实验库');
    kind = 'run';
  } else {
    title = chapters[section][0];
    if (st.view === 'study' && source()?.[0] === 'demo') ref = source();
  }
  const focus = kind === 'study' ? saveFocus() : null;
  return {
    text: String(text ?? '').slice(0, 3500),
    section,
    ref,
    title,
    kind,
    pdf,
    run: kind === 'run' ? st.run : null,
    focus,
  };
}
function mainContext() {
  if (st.view === 'project')
    return { kind: 'resource', text: shelfName(), title: shelfName(), section: st.section, excerpt: '' };
  if (st.view === 'resource' && typeof resourceContext === 'function') return resourceContext(null, '');
  if (st.view === 'pdf') {
    const p = pageNow(),
      id = paper.current;
    return contextFor(null, id === 'brief' ? papers[p - 1] : tr('Current page', '当前页'), { p, id });
  }
  if (st.view === 'book') {
    const i = +st.cell,
      b = st.book,
      src = data.nb[b].cells[i - 1].source;
    return {
      text: src.slice(0, 2700),
      title: data.nb[b].name + tr(' · Cell ', ' · 单元 ') + i,
      ref: [b, i, 1, src.split('\n').length],
      section: topicFor(b, i),
      kind: 'code',
    };
  }
  if (st.view === 'runs') return contextFor(null, st.run);
  if (st.view === 'map')
    return {
      title: tr('Vertex · Map', 'Vertex · 计算画布'),
      kind: 'study',
      section: st.section,
      text: tr('Motion, velocity and numerical error', '运动、速度和数值误差'),
    };
  return contextFor(null, refs[st.section]?.[st.term]?.[0] || chapter()[7] || chapter()[0]);
}
function rememberSel(origin) {
  if (
    !origin ||
    origin.closest('input,textarea,button,select,#pop,dialog,#side .codex') ||
    origin.closest('.boxmode')
  )
    return;
  const native = getSelection();
  if (!native.rangeCount || native.isCollapsed || !native.toString().trim()) return;
  const range = native.getRangeAt(0),
    start = range.startContainer.nodeType === 3 ? range.startContainer.parentElement : range.startContainer;
  const scope = start?.closest('[data-scope]');
  if (!scope || !scope.contains(range.endContainer)) return;
  let text = native.toString().trim(),
    pdf = null;
  const m = start.closest('.pageMount');
  if (m) {
    const host = m.closest('.pdfpane');
    pdf = {
      id: host.dataset.pdf,
      p: +host.dataset.p,
      text: plain(text, 3500),
      rects: m.classList.contains('reflow') ? null : rectsOnPage(range.getClientRects(), m),
    };
    paper.sel = pdf;
    markInPdf(m, pdf);
  }
  let c = contextFor(start, text, pdf);
  if (c.kind === 'code') {
    const last = range.endContainer.parentElement?.closest('[data-l]')?.dataset.l;
    if (last) c.ref[3] = Number(last);
  }
  showSelection(c, range.getBoundingClientRect());
}
// Glossary entries are local references. They never invoke the bridge.
const glossary = [
  [
    /\brmse\b|root mean square|均方根/i,
    'RMSE is the square root of the mean squared error. Here it compares estimated and exact velocities in m/s. Larger errors count more strongly.',
    '均方根误差是先对各项误差平方，再求平均，最后开平方。这里它比较估算速度和精确速度，单位是米每秒，对较大误差更敏感。',
  ],
  [
    /\bmae\b|mean absolute|平均绝对误差/i,
    'MAE is the average magnitude of the errors. Positive and negative differences cannot cancel.',
    '平均绝对误差对每个误差取绝对值后求平均，正负误差不会相互抵消。',
  ],
  [
    /central|中心差分/i,
    'The central difference estimates velocity from positions equally spaced on either side of t. It divides their difference by the full interval $2h$.',
    '中心差分在时刻 t 前后各取相距 h 的位置，两者之差除以完整时间跨度 $2h$，得到速度估计。',
  ],
  [
    /forward|前向差分/i,
    'The forward difference uses the displacement from $t$ to $t+h$ divided by $h$. It gives the average velocity over that interval.',
    '前向差分用 $t+h$ 时的位置减去 $t$ 时的位置，再除以时间步长 $h$，得到这个区间内的平均速度。',
  ],
  [
    /step size|\bdt\b|time step|步长/i,
    'The time step is the spacing between successive samples in a difference formula. Reducing it generally improves the estimate until numerical rounding matters.',
    '时间步长是差分公式中相邻采样时刻之间的间隔。缩短步长通常能改善估计，过小时舍入误差会产生影响。',
  ],
  [
    /angular frequency|omega|ω|角频率/i,
    'Angular frequency $\\omega$ tells you how fast the phase changes, in radians per second. One cycle takes $2\\pi/\\omega$ seconds.',
    '角频率 $\\omega$ 表示相位每秒变化多少弧度。完成一个周期需要 $2\\pi/\\omega$ 秒。',
  ],
  [
    /amplitude|振幅/i,
    'Amplitude is the largest distance from equilibrium. The position oscillates between $-A$ and $A$.',
    '振幅是到平衡位置的最大距离。位移在 $-A$ 和 $A$ 之间变化。',
  ],
  [
    /velocity|速度|derivative|导数/i,
    'Velocity is the derivative of position with respect to time. For $x=A\\cos(\\omega t)$, it is $v=-A\\omega\\sin(\\omega t)$.',
    '速度是位移对时间的导数。如果 $x=A\\cos(\\omega t)$，就有 $v=-A\\omega\\sin(\\omega t)$。',
  ],
  [
    /harmonic|oscillat|displacement|cos\(|振动|简谐|位移/i,
    'In simple harmonic motion, displacement follows a sinusoid. Here $x=A\\cos(\\omega t)$ starts at maximum displacement and zero velocity.',
    '简谐运动的位移随时间按正弦或余弦规律变化。这里 $x=A\\cos(\\omega t)$ 从最大位移开始，初速度为零。',
  ],
];
const pythonGlossary = [
  [
    /\brange\(/,
    'In Python, range(start, stop) includes start and stops before stop. The default step is one.',
    '在 Python 中，range(start, stop) 包含起点，不包含终点，默认步长为 1。',
  ],
  [
    /\bzip\(/,
    'Python’s zip pairs items by position. By default it stops at the end of the shortest input.',
    'Python 的 zip 按照位置把各个序列中的元素配对，默认在最短序列结束时停止。',
  ],
  [
    /\bdef\s+|\breturn\b/,
    'In Python, def defines a function. The return statement ends a call and gives its result back to the caller.',
    'Python 的 def 用来定义函数。return 结束当前调用并返回结果。',
  ],
  [
    /\b(?:sqrt|pow)\(|\*\*/,
    'In Python, ** raises a number to a power. math.sqrt computes the nonnegative square root of a nonnegative real number.',
    'Python 中 ** 表示乘方。math.sqrt 计算非负实数的非负平方根。',
  ],
  [
    /\b(?:abs|max)\(/,
    'Python’s abs gives a number’s magnitude. Applying max to absolute errors finds the largest deviation regardless of its sign.',
    'Python 的 abs 返回数的绝对值。对绝对误差求 max 就能找出偏离最大的一项。',
  ],
];
async function localExplain(ctx, q = '') {
  if (ctx.kind === 'resource') return ctx.excerpt || ctx.text;
  const book = ctx.ref?.[0];
  const entries = book?.startsWith('local')
    ? ['py', 'pyw', 'python', 'ipynb'].includes(data.nb[book]?.format)
      ? pythonGlossary
      : []
    : [...glossary, ...pythonGlossary];
  const match = entries.find(([re]) => re.test(q)) || entries.find(([re]) => re.test(ctx.text));
  if (ctx.pdf && ctx.pdf.id !== 'brief') {
    const page = await pageText(ctx.pdf.id, ctx.pdf.p);
    const i = page.indexOf(ctx.text.slice(0, 28));
    if (!page) return tr('This page has no text layer.', '此页没有文字层。');
    const label = i < 0 ? tr('Start of this page', '本页开头') : tr('Nearby text', '原文上下文');
    return label + '\n' + page.slice(Math.max(0, i - 120), Math.max(i, 0) + 295);
  }
  if (match) return tr(match[1], match[2]);
  if (ctx.kind === 'run') {
    const run = runMap[ctx.run];
    if (!run) return tr('Choose an experiment to see its results.', '选择一条实验查看结果。');
    const method =
      run.cfg.method === 'forward'
        ? tr('Forward difference', '前向差分')
        : tr('Central difference', '中心差分');
    return `${method} · h = ${run.cfg.dt} s · RMSE ${f(run.overall.rmse)} m/s · MAE ${f(run.overall.mae)} m/s`;
  }
  if (ctx.kind === 'code' && ctx.ref?.[0] !== 'demo')
    return tr(
      'No local glossary match. You can copy the question with its source.',
      '离线术语库没有匹配项。可以复制提问和出处。'
    );
  const ref = refs[ctx.section]?.[st.term];
  return ref?.[5] || tips[ctx.section] || tr('No matching notes.', '暂无相关笔记。');
}
function clearMarks() {
  paper.sel = null;
  $$('.rectMark').forEach((e) => e.remove());
  $$('.found').forEach((e) => e.classList.remove('found'));
}
function closePop(clear = true) {
  if (!pop.hidden) {
    pop.hidden = true;
    pop.innerHTML = '';
    pop.removeAttribute('style');
  }
  selection = null;
  pinned = false;
  popJob++;
  if (clear) clearMarks();
}
function placePop(reset = false) {
  if (!selection || !popRect) return;
  let rect = popRect,
    w = pop.offsetWidth,
    h = pop.offsetHeight;
  let left = clamp((rect.left + rect.right - w) / 2, 8, Math.max(8, innerWidth - w - 8));
  let y = rect.bottom + 10;
  if (y + h > innerHeight - 8) y = rect.top - h - 10;
  if (y < 8 && innerWidth - rect.right > w + 16) {
    left = rect.right + 9;
    y = clamp(rect.top, 8, innerHeight - h - 8);
  }
  if (y < 8 && rect.left > w + 16) {
    left = rect.left - w - 9;
    y = clamp(rect.top, 8, innerHeight - h - 8);
  }
  if (!pinned || reset) {
    pop.style.left = left + 'px';
    pop.style.top = clamp(y, 8, Math.max(8, innerHeight - h - 8)) + 'px';
  }
}
function showSelection(c, rect) {
  if (pinned && !pop.hidden) return;
  closePop(false);
  selection = c;
  popRect = rect;
  convo = [];
  pop.hidden = false;
  pop.className = 'quick';
  pop.dataset.useCodex = bridge.ready ? 'yes' : 'no';
  const explain = bridge.ready ? tr('Explain via Codex', 'Codex 解释') : tr('Explain', '解释');
  const explainTitle = bridge.ready ? cxHint() : tr('Look up offline references', '查本地参考资料');
  pop.innerHTML =
    btn('explain', explain, 'Sparkles', '', explainTitle) +
    btn('ask', tr('Ask', '提问'), 'MessageSquare') +
    (shelfItem(assetKey(c))
      ? btn('relate', linkStart ? tr('Link here', '关联到这里') : tr('Link', '关联'), 'Link2')
      : btn('relate', tr('Compare', '对照'), 'Columns2')) +
    ib('memoSel', tr('Save to notes', '摘录到笔记'), 'Bookmark') +
    ib('closepop', tr('Close', '收起'), 'X');
  placePop(true);
}
function popDetail() {
  if (!selection) return;
  const isAsk = pop.className === 'answer';
  pop.className = 'answer';
  const qtext = $('#askText')?.value || '';
  const pin = ib(
    'pin',
    pinned ? tr('Unpin', '取消固定') : tr('Pin', '固定浮窗'),
    pinned ? 'PinOff' : 'Pin',
    pinned ? 'on' : ''
  );
  const tools =
    pin +
    ib('memoSel', tr('Add note', '记笔记'), 'Bookmark') +
    ib('handoff', tr('Open Codex sidebar', '交给 Codex'), 'PanelRight') +
    ib('closepop', tr('Close', '关闭'), 'X');
  const placeholder = convo.length
    ? tr('Ask a follow-up…', '继续追问…')
    : tr('What would you like to know?', '想了解选中的哪一部分？');
  const online = bridge.ready && pop.dataset.useCodex === 'yes';
  const hint = online ? cxHint() : tr('Offline · Local references', '离线 · 术语与研究笔记');
  const log = convo
    .map((m, i) => {
      const user = m.role === 'q';
      const label = user ? '' : '<small>' + esc(m.label || 'Codex') + '</small>';
      const content =
        i + 2 < convo.length && !user
          ? '<details><summary>' +
            tr('Earlier answer', '前一条回答') +
            '</summary>' +
            md(m.text) +
            '</details>'
          : md(m.text);
      return `<div class="turn ${user ? 'question' : ''}">${label}${content}</div>`;
    })
    .join('');
  pop.innerHTML = `<div class="pophandle"><span class="truncate">${esc(selection.title)}</span><span class="spacer"></span>${tools}</div>
 <blockquote>${esc(selection.text)}</blockquote><div id="chatlog" aria-live="polite">${log}</div>
 <div class="askbar"><textarea id="askText" aria-label="${tr('Ask about the selection', '在浮窗中提问')}" rows="2" placeholder="${placeholder}">${esc(qtext)}</textarea>${ib('sendask', online ? tr('Send question', '发送问题') : tr('Look up', '查询'), 'ArrowUp', 'primary')}</div>
 <div class="small muted askmeta">${online ? '<span data-cx-hint>' + hint + '</span>' + cxButton() : hint}${btn('copyq', tr('Copy', '复制提问'), 'Copy', 'text')}</div>`;
  $('#chatlog').scrollTop = $('#chatlog').scrollHeight;
  if (!isAsk || !pinned) placePop();
}
async function askPop(explicit) {
  if (!selection) return;
  const query = explicit || $('#askText')?.value.trim();
  if (!query || convo.some((a) => a.pending)) return;
  if ($('#askText')) $('#askText').value = '';
  const ctx = selection,
    job = ++popJob,
    hist = convo.slice(-6);
  const online = bridge.ready && pop.dataset.useCodex === 'yes';
  if (!explicit) convo.push({ role: 'q', text: query });
  const reply = {
    role: 'a',
    text: tr('Reading context…', '正在读取上下文…'),
    pending: true,
    label: online ? 'Codex' : tr('Offline reference', '离线参考'),
  };
  convo.push(reply);
  popDetail();
  try {
    if (online) {
      const result = await askAI(ctx, query, hist);
      reply.text = result.text;
      reply.label = cxResultLabel(result);
    } else {
      reply.label =
        ctx.kind === 'resource' || (ctx.pdf?.id && ctx.pdf.id !== 'brief')
          ? tr('Local excerpt', '本地原文')
          : tr('Offline reference', '离线资料');
      reply.text = await localExplain(ctx, query);
      if (!explicit && hist.some((m) => m.text === reply.text)) {
        reply.text = tr(
          'The offline notes have no more details. Copy your question or start Vertex with Codex CLI to ask a follow-up.',
          '离线资料没有更具体的回答。可以复制提问和出处，或通过启动器连接 Codex CLI 后重试。'
        );
      }
    }
  } catch (e) {
    reply.label = tr('Could not complete', '未完成');
    reply.text = e.message;
  }
  reply.pending = false;
  if (selection === ctx && job === popJob) popDetail();
}
function dragPop(e) {
  if (!e.target.closest('.pophandle') || e.target.closest('button')) return;
  e.preventDefault();
  const x = e.clientX - pop.offsetLeft,
    y = e.clientY - pop.offsetTop;
  pop.setPointerCapture(e.pointerId);
  pop.onpointermove = (v) => {
    pop.style.left = clamp(v.clientX - x, 6, innerWidth - pop.offsetWidth - 6) + 'px';
    pop.style.top = clamp(v.clientY - y, 6, innerHeight - pop.offsetHeight - 6) + 'px';
    pinned = true;
  };
  pop.onpointerup = pop.onpointercancel = () => {
    pop.onpointermove = pop.onpointerup = pop.onpointercancel = null;
    if (pinned) popDetail();
  };
}
function attachCode(c) {
  if (!c.ref) return '';
  const [b, i, start, end] = c.ref,
    cell = data.nb[b]?.cells[i - 1];
  if (!cell) return '';
  const lines = cell.source.split('\n'),
    prefix =
      data.nb[b].name + tr(' · Cell ', ' · 单元 ') + i + tr(' · Lines ', ' · 行 ') + start + '–' + end;
  return (
    prefix +
    '\n' +
    lines
      .slice(Math.max(start - 7, 0), end + 5)
      .join('\n')
      .slice(0, 12500)
  );
}
function basicPrompt(c, q, nearby = cxPrefs.context === 'nearby') {
  const task = q || tr('Briefly explain this passage in context.', '请结合上下文简要解释它。');
  const what = tr('Question', '问题') + '\n' + task;
  const location = tr('Reading in Vertex', '在 Vertex 中阅读') + '\n' + c.title;
  const quote = tr('Selection', '选中内容') + '\n' + c.text;
  return [what, location, quote, c.kind === 'revision' ? c.evidence : nearby ? attachCode(c) : '']
    .filter(Boolean)
    .join('\n\n');
}
async function askAI(ctx, q, hist) {
  const options = cxRequestSettings(),
    nearby = cxPrefs.context === 'nearby',
    history = Number(cxPrefs.history);
  let evidence = '';
  if (ctx.kind === 'revision')
    evidence = tr(
      'Review the supplied diff only. State where more context is needed.',
      '仅依据所给差异检查，请说明哪些判断需要更多上下文。'
    );
  else if (!nearby) evidence = '';
  else if (ctx.kind === 'resource') evidence = String(ctx.excerpt || '').slice(0, 3000);
  else if (ctx.pdf) evidence = await pdfContext(ctx.pdf.id, ctx.pdf.p, ctx.text);
  else if (ctx.kind === 'run') evidence = JSON.stringify(runMap[ctx.run] || {});
  else if (!ctx.ref?.[0]?.startsWith('local') && (ctx.kind === 'study' || ctx.ref?.[0] === 'demo')) {
    evidence = tips[ctx.section] || '';
    if (ctx.focus)
      evidence += '\n' + tr('View settings', '界面选择') + '\n' + JSON.stringify(ctx.focus).slice(0, 900);
    if (ctx.section === 'error') evidence += '\n' + JSON.stringify(data.runs).slice(0, 5000);
  }
  const prev = (history ? hist.slice(-history) : [])
    .map((m) => (m.role === 'q' ? tr('User', '用户') : tr('Answer', '回答')) + '\n' + m.text)
    .join('\n')
    .slice(-4000);
  const parts = [
    basicPrompt(ctx, q, nearby),
    prev && tr('Recent conversation', '最近的对话') + '\n' + prev,
    evidence && tr('Source material', '摘录与证据') + '\n' + evidence,
  ];
  return apiCall('ask', { prompt: parts.filter(Boolean).join('\n\n').slice(0, 36500), options });
}
function openCodex(c = null, draft = '') {
  if (c) {
    const before = bridge.context;
    const changed =
      assetKey(before) !== assetKey(c) ||
      before?.loc !== c.loc ||
      before?.title !== c.title ||
      before?.text !== c.text ||
      before?.pdf?.id !== c.pdf?.id ||
      before?.evidence !== c.evidence;
    if (changed && bridge.busy) {
      toast(tr('Please wait for the current reply.', '请先等当前回答完成。'));
      return;
    }
    if (changed) bridge.messages = [];
    bridge.context = c;
    bridge.draft = draft;
  }
  if (!bridge.context) bridge.context = mainContext();
  if (st.side !== 'codex') st.prevSide = st.side;
  closePop();
  st.side = 'codex';
  renderSide();
}
function codexPanel() {
  const c = bridge.context || mainContext();
  const description = bridge.ready
    ? tr(
        'Send this material to Codex CLI for read-only analysis, suggestions, or a proposed patch.',
        '发送后由本机 Codex CLI 只读分析所选内容。可以要求修改建议或补丁，不直接改原文件。'
      )
    : bridge.active
      ? tr(
          'Codex CLI is unavailable. Copy your question, or sign in and refresh.',
          '本机 Codex CLI 暂不可用。可复制带出处的问题，登录后点刷新。'
        )
      : tr(
          'Offline mode. Copy your question with its source or use the launcher to connect to Codex CLI.',
          '当前为离线版。可复制带出处的问题，或用同目录启动器连接本机 Codex CLI。'
        );
  const suggestions = [
    tr('Explain this step by step', '逐步解释这段内容'),
    tr('Check assumptions and potential errors', '检查假设和潜在错误'),
    tr('Suggest changes and tests', '给出修改建议和测试'),
  ];
  const intro = `<div class="introduction">${ic('Sparkles', 23)}<h3>${tr('Ask about this selection', '围绕这段内容提问')}</h3><p>${description}</p>${suggestions.map((q) => btn('suggest:' + q, q + ic('ChevronRight', 15), '', 'linkrow')).join('')}</div>`;
  const log = bridge.messages
    .map(
      (m) =>
        `<div class="turn ${m.role === 'q' ? 'question' : ''}">${m.role === 'q' ? '' : '<small>' + esc(m.label || 'Codex') + '</small>'}${md(m.text)}</div>`
    )
    .join('');
  const copyDraft = bridge.ready
    ? ib('copydraft', tr('Copy question with source', '复制带出处的提问'), 'Copy')
    : '';
  const retry =
    bridge.active && !bridge.ready ? ib('reconnect', tr('Check connection', '重新检测'), 'RefreshCw') : '';
  const label = bridge.ready
    ? bridge.busy
      ? tr('Answering…', '回答中…')
      : tr('Send', '发送')
    : tr('Copy prompt', '复制提问');
  const send = btn(
    bridge.ready ? 'sendcx' : 'copydraft',
    label,
    bridge.ready ? 'ArrowUp' : 'Copy',
    'primary',
    '',
    bridge.busy ? 'disabled' : ''
  );
  return `<div class="codex"><div class="refpanel"><div class="row"><span class="truncate">${esc(c.title)}</span><span class="spacer"></span>${ib('usecurrent', tr('Use current reading position', '改用当前阅读位置'), 'RefreshCw')}</div><blockquote>${esc(c.text)}</blockquote></div>
 <div class="thread" aria-live="polite">${log || intro}</div>
 <div class="compose"><textarea id="draft" rows="4" placeholder="${tr('Ask a question or request a change…', '输入问题或修改要求…')}" aria-label="${tr('Codex draft', 'Codex 任务草稿')}">${esc(bridge.draft)}</textarea>${cxCompact()}<div class="row spread">${copyDraft}<span class="small muted truncate">${esc(cxBridgeText(bridge.info))}</span>${retry}${send}</div></div></div>`;
}
async function sendCodex() {
  const ask = bridge.draft.trim();
  if (!ask || bridge.busy || !bridge.ready) return;
  const ctx = bridge.context,
    hist = bridge.messages.slice(-6);
  bridge.busy = true;
  bridge.draft = '';
  bridge.messages.push({ role: 'q', text: ask });
  renderSide();
  try {
    const res = await askAI(ctx, ask, hist);
    bridge.messages.push({ role: 'a', text: res.text, label: cxResultLabel(res) });
  } catch (e) {
    bridge.messages.push({ role: 'a', label: tr('Could not complete', '未完成'), text: e.message });
    if (!bridge.draft) bridge.draft = ask;
  } finally {
    bridge.busy = false;
    if (st.side === 'codex') renderSide();
    else toast(tr('Codex request finished.', 'Codex 请求已结束。'));
  }
}
