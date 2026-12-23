'use strict';
// A source reference identifies the notebook, one-based cell and inclusive line range.
function makeRefs() {
  return {
    motion: {
      a: [
        tr('Amplitude', '振幅'),
        'demo',
        2,
        3,
        5,
        tr('The furthest displacement from the centre is 1 m.', '离平衡位置的最大距离为 1 米。'),
      ],
      w: [
        tr('Angular frequency', '角频率'),
        'demo',
        2,
        3,
        5,
        tr('The phase increases by 2 radians each second.', '每秒相位增加 2 弧度。'),
      ],
      x: [tr('Position', '位置'), 'demo', 2, 9, 10, tips.motion],
    },
    velocity: {
      v: [
        tr('Derivative', '导数'),
        'demo',
        4,
        1,
        2,
        tr('Differentiate the position with respect to time.', '速度是位置对时间的一阶导数。'),
      ],
      forward: [
        tr('Forward difference', '前向差分'),
        'demo',
        4,
        4,
        5,
        tr('Measure the change from t to t + h, then divide by h.', '用 t 到 t + h 的位移除以 h。'),
      ],
      central: [
        tr('Central difference', '中心差分'),
        'demo',
        4,
        7,
        8,
        tr('Measure from t − h to t + h. The interval is 2h.', '从 t − h 测到 t + h，间隔为 2h。'),
      ],
    },
    error: {
      res: [
        tr('Residual', '残差'),
        'demo',
        6,
        1,
        2,
        tr('Estimate minus exact velocity gives a signed error.', '估计速度减去真实速度，得到有符号误差。'),
      ],
      rmse: ['RMSE', 'demo', 6, 4, 6, tips.error],
      mae: [
        'MAE',
        'demo',
        6,
        7,
        7,
        tr(
          'The mean absolute error weights every unit of error equally.',
          '平均绝对误差对每一单位误差赋予相同权重。'
        ),
      ],
    },
  };
}
let refs = makeRefs();
const formulas = {
  motion: r`\htmlData{term=x}{x(t)}=\htmlData{term=a}{A}\cos(\htmlData{term=w}{\omega}t+\phi)`,
  velocity: r`\begin{aligned}
 \htmlData{term=v}{v(t)}&=-A\omega\sin(\omega t+\phi)\\[4pt]
 \htmlData{term=forward}{v_f}&=\frac{x(t+h)-x(t)}{h}\\[4pt]
 \htmlData{term=central}{v_c}&=\frac{x(t+h)-x(t-h)}{2h}
 \end{aligned}`,
  error: r`\begin{aligned}
 \htmlData{term=res}{e_i}&=\widehat{v}_i-v_i\\[4pt]
 \htmlData{term=rmse}{\mathrm{RMSE}}&=\sqrt{\tfrac1n\sum_{i=1}^{n} e_i^2}\\[4pt]
 \htmlData{term=mae}{\mathrm{MAE}}&=\tfrac1n\sum_{i=1}^{n}|e_i|
 \end{aligned}`,
};
function formula(sec = st.section, alight = st.term) {
  const a = refs[sec],
    desc = a[alight];
  return `<section class="equation" data-formula="${sec}">
 <div class="tex" aria-label="${tr('Choose a term to see its implementation', '选择公式中的一项查看对应代码')}">${maths(formulas[sec], true, true)}</div>
 <div class="termrow">${Object.entries(a)
   .map(([k, v]) => btn('term:' + k, v[0], '', k === alight ? 'term active' : 'term'))
   .join('')}</div>
 ${desc ? `<div class="termdesc">${esc(desc[5])}</div>` : ''}</section>`;
}
const pos = (t) => Math.cos(2 * t),
  vel = (t) => -2 * Math.sin(2 * t);
function estimate(t, h, method) {
  return method === 'central' ? (pos(t + h) - pos(t - h)) / (2 * h) : (pos(t + h) - pos(t)) / h;
}
function trace() {
  const s = st.section,
    t = st.time,
    { dt: h, method } = runMap[st.run].cfg;
  const est = (u) => estimate(u, h, method),
    err = (u) => est(u) - vel(u),
    motion = s === 'motion',
    res = s === 'error';
  const v = motion ? pos : res ? err : vel;
  const yMax = motion ? 1.15 : res ? (method === 'central' ? 1.5 * h * h : 2.2 * h) : 2.25;
  const y = (a) => 115 - (88 * a) / yMax,
    x = (u) => 62 + ((u - 0.1) * 578) / 5.9;
  const point = (u, fn) => f(x(u), 2) + ' ' + f(y(fn(u)), 2);
  const path = (fn, color, dash = '') =>
    `<path fill="none" stroke="${color}" stroke-width="2.6" stroke-dasharray="${dash}" d="M${Array.from({ length: 237 }, (_, i) => point(0.1 + i * 0.025, fn)).join(' L')}"/>`;
  const title = motion
    ? tr('Position', '位置')
    : res
      ? tr('Signed error', '有符号误差')
      : tr('Exact velocity', '真实速度');
  const ticks = [1, 0, -1].map((a) => a * yMax * 0.8);
  const fig = `<svg class="curve" role="img" aria-label="${title}" viewBox="0 0 680 240">
 <g fill="#64728a" font-size="12">
 ${ticks.map((a, i) => `<path d="M62 ${y(a)}H640" stroke="${i === 1 ? '#bdc6db' : '#e0e5f1'}"/><text x="54" y="${y(a) + 4}" text-anchor="end">${a === 0 ? '0' : +a.toPrecision(2)}</text>`).join('')}
 ${[1, 2, 3, 4, 5, 6].map((u) => `<path d="M${x(u)} 23V205" stroke="#e1e6f0" stroke-dasharray="3 4"/><text x="${x(u)}" y="223" text-anchor="middle">${u} s</text>`).join('')}
 <text x="62" y="14">${motion ? 'm' : 'm/s'}</text></g>
 ${path(v, '#5844ed')}${s === 'velocity' ? path(est, '#007e74', '6 5') : ''}
 <path d="M${x(t)} 19V205" stroke="#6555d8" stroke-dasharray="3 4"/>
 <circle cx="${x(t)}" cy="${y(v(t))}" r="6" fill="#5844ed" stroke="white" stroke-width="2"/>
 </svg>`;
  return `<div class="row spread flow"><span class="purple">● ${title}</span>${s === 'velocity' ? `<span class="good">┄ ${tr('Estimate', '估计速度')}</span>` : ''}<strong>t = ${f(t, 1)} s</strong></div>${fig}
 <div class="sampleRead">${motion ? stat('x(t)', f(pos(t), 4) + ' m', '', 'purple') + stat('v(t)', f(vel(t), 4) + ' m/s') : stat(tr('Exact', '真实值'), f(vel(t))) + stat(tr('Estimate', '估计值'), f(est(t))) + stat(tr('Residual', '残差'), f(err(t)), '', 'purple')}</div>`;
}
function studyPage() {
  const s = st.section,
    i = allSections.indexOf(s),
    [label, icon, , , , , , title] = chapter(),
    prev = allSections[i - 1],
    next = allSections[i + 1];
  return `<article class="sheet" data-scope="study">
 <div class="kicker">${ic(icon, 16)} ${tr('Harmonic motion', '简谐运动')} <span class="slash">/</span> 0${i + 1} · ${label}</div>
 <h1>${title}</h1><p class="lead">${tips[s]}</p>
 ${
   i
     ? `<div class="row spread flow"><label>${tr('Method and step size', '方法与步长')}</label>${sel(
         'runPick',
         tr('Experiment', '实验'),
         data.runs.map((r) => [r.id, runInfo(r)]),
         st.run
       )}</div>`
     : ''
 }
 <div class="plot oscillator"><div id="trace">${trace()}</div><label class="timeline">${tr('Time', '时间')}<input type="range" id="time" min="1" max="60" step="1" value="${Math.round(st.time * 10)}" aria-label="${tr('Time in tenths of a second', '时间，单位为十分之一秒')}"></label></div>
 ${s === 'error' ? `<div class="row spread flow"><b>RMSE = ${f(runMap[st.run].overall.rmse)} m/s</b>${btn('run:' + st.run, tr('Inspect run', '查看实验'), 'FlaskConical', 'inline')}</div>` : ''}
 ${subhead(tr('From equation to code', '从公式到代码'), btn('compare:code', tr('View code', '查看代码'), 'Code2', 'text'))}
 ${formula()}<p class="small muted">${tr('Select an underlined term to highlight the corresponding Python lines.', '点公式中带下划线的部分，查看对应的 Python 代码。')}</p>
 ${sourceRow()}${reviewButtons()}
 <div class="footnav">${prev ? btn('sec:' + prev, chapters[prev][0], 'ChevronLeft', 'text') : ''}<span class="spacer"></span>${next ? btn('sec:' + next, chapters[next][0] + ic('ChevronRight'), '', 'text') : ''}</div></article>`;
}
function decorate(root) {
  for (const el of $$('[data-term]', root)) {
    const key = el.dataset.term,
      group = el.closest('[data-formula]')?.dataset.formula;
    if (!group || !refs[group]?.[key]) continue;
    el.dataset.a = 'term:' + key;
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', refs[group][key][0]);
    el.tabIndex = 0;
    el.classList.toggle('marked', key === st.term);
  }
}
