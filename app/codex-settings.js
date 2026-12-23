'use strict';

// Device preferences stay outside the research notebook and its exported packages.
const cxKey = 'vertex.codex.settings.v1';
const cxDefaults = {
  model: '',
  effort: '',
  tier: '',
  verbosity: '',
  summary: '',
  search: 'disabled',
  context: 'nearby',
  history: '6',
};
const cxPrefs = { ...cxDefaults };
let cxMeta = null,
  cxLoading = false,
  cxError = '',
  cxLast = null,
  cxLoaded = 0;
try {
  const values = JSON.parse(localStorage.getItem(cxKey) || '{}');
  for (const key of Object.keys(cxDefaults)) {
    const value = values?.[key];
    if (typeof value !== 'string') continue;
    if (
      key === 'history'
        ? ['0', '2', '6'].includes(value)
        : key === 'context'
          ? ['selection', 'nearby'].includes(value)
          : key === 'search'
            ? ['disabled', 'cached', 'indexed', 'live'].includes(value)
            : /^(?:@default|[a-zA-Z0-9][a-zA-Z0-9._-]{0,95})?$/.test(value)
    )
      cxPrefs[key] = value;
  }
} catch {
  // A local file may not have browser storage.
}

function cxBridgeText(text) {
  const [en, zh] = String(text || '').split(' / ');
  return zh ? tr(en, zh) : en;
}
function cxRequestSettings() {
  const { model, effort, tier, verbosity, summary, search } = cxPrefs;
  return { model, effort, tier, verbosity, summary, search };
}
function cxSave() {
  try {
    localStorage.setItem(cxKey, JSON.stringify(cxPrefs));
  } catch {
    toast(tr('Settings apply to this tab only.', '设置仅在当前标签页内生效。'));
  }
  cxRender();
}
function cxRemember(response) {
  cxLast = { reported: response.reported || {}, requested: response.requested || {} };
  if ($('#codexOptions')?.open) cxRender();
}
function cxResultLabel(response) {
  const reported = response.reported || {};
  const name =
    reported.model || (response.requested?.model && tr('Requested ', '请求 ') + response.requested.model);
  return ['Codex', name, reported.effort && cxName(reported.effort)].filter(Boolean).join(' · ');
}
function cxName(key) {
  const names = {
    low: tr('Low', '低'),
    medium: tr('Medium', '中'),
    high: tr('High', '高'),
    xhigh: tr('Extra high', '极高'),
    max: tr('Max', '最高'),
    ultra: tr('Ultra', '超高'),
    persistent: tr('Persistent', '持续'),
    minimal: tr('Minimal', '最低'),
    fast: tr('Fast', '快速'),
    priority: tr('Priority', '优先'),
    standard: tr('Standard', '标准'),
    auto: tr('Auto', '自动'),
    concise: tr('Concise', '简短'),
    detailed: tr('Detailed', '详细'),
    none: tr('None', '无'),
    disabled: tr('Off', '关闭'),
    cached: tr('Cached', '缓存'),
    indexed: tr('Indexed', '索引'),
    live: tr('Live', '实时'),
    selection: tr('Selection only', '仅选中内容'),
    nearby: tr('Include nearby text', '带上附近内容'),
    0: tr('No history', '不附带历史'),
    2: tr('Last 2 messages', '最近 2 条消息'),
    6: tr('Last 6 messages', '最近 6 条消息'),
  };
  return Object.hasOwn(names, key) ? names[key] : key;
}
function cxTitle(field) {
  return {
    model: tr('Model', '模型'),
    effort: tr('Reasoning effort', '推理强度'),
    tier: tr('Service tier', '速度与服务档位'),
    verbosity: tr('Answer detail', '回答详略'),
    summary: tr('Reasoning summary', '推理摘要'),
    search: tr('Web search', '联网搜索'),
    context: tr('Source context', '资料范围'),
    history: tr('Conversation', '对话历史'),
  }[field];
}
function cxModel() {
  const id = cxPrefs.model || cxMeta?.user.model;
  return cxMeta?.models.find((m) => (id ? m.id === id : m.default));
}
function cxField(key, compact = false) {
  const model = cxModel(),
    user = cxMeta?.user || {};
  const follow = tr('Follow Codex', '跟随 Codex');
  const standard = tr('Model default', '模型默认');
  const chosen = cxPrefs[key];
  const local = key === 'context' || key === 'history';
  const unavailable = tr('Unavailable', '不可用');
  let values = [],
    disabled = !local && (!bridge.ready || !cxMeta?.flags.includes(key)),
    reason = '';
  if (local)
    values = (key === 'context' ? ['selection', 'nearby'] : ['0', '2', '6']).map((k) => [k, cxName(k)]);
  else if (key === 'model') {
    const base = cxMeta?.models.find((m) => (user.model ? m.id === user.model : m.default));
    const auto = cxMeta?.known && base ? base.name : tr('Unknown', '未核验');
    values = [
      ['', (compact ? tr('Auto', '自动') : follow) + ' · ' + auto],
      ...(cxMeta?.models || []).map((m) => [m.id, m.name]),
    ];
    if (cxMeta && !cxMeta.known && !chosen) reason = tr('Choose a model to continue.', '请明确选择模型。');
  } else {
    const supported =
      key === 'effort' ? model?.efforts : key === 'tier' ? model?.tiers : cxMeta?.choices[key];
    if (key !== 'search') {
      const modelBased = key === 'effort' || key === 'tier';
      const inherit = !modelBased || !user.model || user.model === model?.id;
      const fallback = key === 'effort' ? model?.defaultEffort : key === 'tier' ? model?.defaultTier : '';
      const inherited = (inherit && user[key]) || fallback;
      const caption = inherit && cxMeta?.known ? follow : standard;
      values.push([
        '',
        inherited ? (compact ? tr('Auto', '自动') : caption) + ' · ' + cxName(inherited) : caption,
      ]);
      if (inherit && user[key])
        values.push(['@default', standard + (fallback ? ' · ' + cxName(fallback) : '')]);
      else if (chosen === '@default') values.push(['@default', standard]);
    }
    for (const k of supported || []) values.push([k, cxName(k)]);
    if (!supported?.length && cxMeta) {
      if (!chosen || key === 'search') disabled = true;
      reason = tr('No choices for this model or CLI.', '当前模型或 CLI 无可选项。');
    }
  }
  if (!values.some(([id]) => id === chosen)) {
    values.push([chosen, cxName(chosen) + ' · ' + unavailable]);
    if (cxMeta) reason = tr('Select a supported option or reset.', '请选择受支持的值或恢复默认。');
  }
  if (disabled && cxMeta && !cxMeta.flags.includes(key))
    reason = tr('CLI update required.', '需要更新 CLI。');
  const label = cxTitle(key);
  return `<label class="cx-field" title="${esc(label + ' · ' + (chosen ? values.find(([k]) => k === chosen)?.[1] : follow))}">
    ${compact ? '' : '<span>' + label + '</span>'}
    <select aria-label="${label}" data-cx-field="${key}" ${disabled ? 'disabled' : ''}>
      ${values.map(([id, text]) => `<option value="${esc(id)}" ${id === chosen ? 'selected' : ''}>${esc(text)}</option>`).join('')}
    </select>
    ${reason && !compact ? '<small class="cx-warning">' + esc(reason) + '</small>' : ''}
  </label>`;
}
function cxButton() {
  const label = tr('Codex settings', 'Codex 设置');
  return `<button type="button" class="square" data-cx-action="settings" title="${label}" aria-label="${label}">${ic('SlidersHorizontal')}</button>`;
}
function cxHint() {
  const context =
    cxPrefs.context === 'selection'
      ? tr('Send selection', '发送选区')
      : tr('Send selection and context', '发送选区与附近内容');
  return context + (cxPrefs.search === 'disabled' ? '' : tr(' · Web on', ' · 联网已开'));
}
function cxCompact() {
  if (bridge.ready && !cxLoading && !cxError && (!cxMeta || Date.now() - cxLoaded > 180000))
    queueMicrotask(() => cxLoad());
  return '<div class="cx-compact">' + cxQuickFields() + '</div>';
}
function cxQuickFields() {
  if (!bridge.ready || !cxMeta) {
    const status = !bridge.ready
      ? tr('Codex settings', 'Codex 设置')
      : cxLoading || !cxError
        ? tr('Checking Codex…', '正在检测 Codex…')
        : tr('Check settings', '请检查配置');
    return '<span class="cx-state">' + status + '</span>' + cxButton();
  }
  return (
    cxField('model', true) +
    cxField('effort', true) +
    cxButton() +
    (cxPrefs.search === 'disabled'
      ? ''
      : '<small class="cx-warning">' + tr('Web search on', '联网搜索已开启') + '</small>')
  );
}
function cxLastDetails() {
  if (!cxLast) return '';
  const row = (key) =>
    Object.entries(cxLast[key])
      .filter(([k]) => Object.hasOwn(cxDefaults, k))
      .map(([k, v]) => cxTitle(k) + ' · ' + (k === 'model' ? v : cxName(v)))
      .join(' / ');
  const unavailable = tr('Not reported', '未核验');
  return `<details class="cx-last"><summary>${tr('Last completed request', '上次已完成的请求')}</summary>
    <p><b>${tr('Requested', '已请求')}</b> · ${esc(row('requested') || unavailable)}</p>
    <p><b>${tr('Reported by CLI', 'CLI 已报告')}</b> · ${esc(row('reported') || unavailable)}</p>
    <p>${tr('Other values were not verified.', '其余设置未能核验。')}</p></details>`;
}
function cxBody() {
  const offline = bridge.active
    ? tr('Sign in to Codex CLI, then refresh.', '请先登录 Codex CLI，再刷新。')
    : tr(
        'Use the Vertex launcher to load your Codex CLI options.',
        '请通过 Vertex 启动器打开以读取 Codex CLI 选项。'
      );
  const notice = !bridge.ready
    ? offline
    : cxLoading
      ? tr('Checking Codex CLI…', '正在检测 Codex CLI…')
      : cxError;
  const fields = (keys) => '<div class="cx-grid">' + keys.map((k) => cxField(k)).join('') + '</div>';
  return `<div class="row spread head"><h2 id="cx-title">${tr('Codex settings', 'Codex 设置')}</h2>
  <button type="button" class="square" data-cx-action="close" aria-label="${tr('Close', '关闭')}">${ic('X')}</button></div>
  <div class="modalbody">
    <p>${tr('Saved on this device for questions, follow-ups and PDF summaries.', '自动保存在本机，供侧栏、浮窗追问和 PDF 摘要共用。')}</p>
    ${notice ? '<p class="cx-notice" role="status">' + esc(notice) + '</p>' : ''}
    ${fields(['model', 'effort', 'tier', 'verbosity', 'summary', 'search'])}
    ${cxPrefs.search === 'disabled' ? '' : '<p class="cx-warning">' + tr('Search queries may leave Codex. Avoid confidential material.', '搜索词可能发送给外部服务，请勿使用保密资料。') + '</p>'}
    <p>${tr('Options come from the local CLI. Service tiers may change usage costs. Summary support depends on the model.', '选项来自本机 CLI。服务档位可能影响用量，推理摘要取决于模型支持。')}</p>
    <h3>${tr('Questions and follow-ups', '提问与追问')}</h3>
    ${fields(['context', 'history'])}
    <p>${tr('Each question includes a source label. A code review includes its diff. PDF summaries use their own document excerpts.', '每次提问附带来源名称，审阅时附带差异。PDF 摘要单独使用文档摘录。')}</p>
    <div class="cx-policy"><b>${tr('Read-only', '只读')}</b> · ${tr('Shell, writes, apps, plugins, memory and subagents are disabled. Vertex cannot request permission to edit your files.', '禁用命令、写入、应用、插件、记忆与子代理。Vertex 不会申请修改文件的权限。')}</div>
    ${cxLastDetails()}
    <div class="row spread cx-actions">
      <button type="button" class="text" data-cx-action="reset">${tr('Reset', '恢复默认')}</button>
      <button type="button" data-cx-action="refresh" ${cxLoading || !bridge.active ? 'disabled' : ''}>${ic('RefreshCw', 15)}${tr('Refresh', '刷新')}</button>
      <button type="button" class="primary" data-cx-action="close">${tr('Done', '完成')}</button>
    </div>
  </div>`;
}
function cxRender() {
  const modal = $('#codexOptions');
  const focus = D.activeElement?.dataset.cxField;
  const wasModal = modal?.contains(D.activeElement);
  for (const node of $$('.cx-compact')) node.innerHTML = cxQuickFields();
  for (const hint of $$('[data-cx-hint]')) hint.textContent = cxHint();
  if (modal?.open) {
    const wasOpen = $('.cx-last', modal)?.open;
    const top = modal.scrollTop;
    modal.innerHTML = cxBody();
    if (wasOpen && $('.cx-last', modal)) $('.cx-last', modal).open = true;
    modal.scrollTop = top;
  }
  if (focus && Object.hasOwn(cxDefaults, focus))
    $('select[data-cx-field="' + focus + '"]', wasModal ? modal : side)?.focus({ preventScroll: true });
}
async function cxLoad(refresh = false) {
  if (cxLoading || !bridge.ready || (!refresh && cxMeta && Date.now() - cxLoaded < 180000)) return;
  cxLoading = true;
  cxError = '';
  cxRender();
  try {
    const options = await apiCall('options', { refresh });
    if (
      !Array.isArray(options.models) ||
      !options.models.length ||
      !options.flags ||
      !options.user ||
      !options.choices
    )
      throw Error(tr('Update the Vertex launcher.', '请更新 Vertex 启动器。'));
    cxMeta = options;
    cxLoaded = Date.now();
  } catch (e) {
    cxMeta = null;
    cxError = e.message;
  } finally {
    cxLoading = false;
    cxRender();
  }
}
function openCodexSettings() {
  let modal = $('#codexOptions');
  if (!modal) {
    modal = D.createElement('dialog');
    modal.id = 'codexOptions';
    modal.setAttribute('aria-labelledby', 'cx-title');
    for (const event of ['pointerdown', 'pointerup', 'keydown', 'keyup'])
      modal.addEventListener(event, (e) => e.stopPropagation());
    D.body.append(modal);
  }
  modal.innerHTML = cxBody();
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
  cxLoad();
}
topBar.addEventListener('pointerdown', (e) => {
  if (e.target.closest('[data-a="openSettings"]')) e.stopPropagation();
});
// A refreshed select can temporarily leave focus on body. Keep Escape from
// closing the reading popup or a different dialog underneath these settings.
D.addEventListener(
  'keydown',
  (e) => {
    const modal = $('#codexOptions');
    if (modal?.open && !modal.contains(e.target)) e.stopImmediatePropagation();
  },
  true
);
D.addEventListener('change', (e) => {
  const field = e.target.closest('select[data-cx-field]');
  if (!field?.closest('#codexOptions,.cx-compact')) return;
  const key = field.dataset.cxField;
  field.focus({ preventScroll: true });
  if (!Object.hasOwn(cxDefaults, key)) return;
  cxPrefs[key] = field.value;
  // Preserve explicit overrides across model changes. Invalid combinations stay
  // visible and are rejected by the bridge instead of being silently replaced.
  cxSave();
});
D.addEventListener('click', async (e) => {
  const button = e.target.closest('button[data-cx-action]');
  if (!button || !button.closest('#codexOptions,.cx-compact,#pop')) return;
  switch (button.dataset.cxAction) {
    case 'settings':
      openCodexSettings();
      break;
    case 'close':
      $('#codexOptions')?.close();
      break;
    case 'refresh':
      await connect();
      await cxLoad(true);
      break;
    case 'reset':
      Object.assign(cxPrefs, cxDefaults);
      cxSave();
      break;
  }
});
