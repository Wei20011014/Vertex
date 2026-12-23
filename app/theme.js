'use strict';

// Appearance belongs to this device. A shared project never changes it.
const themeKey = 'vertex.appearance.v1';
function applyTheme(mode) {
  D.documentElement.dataset.theme = mode;
  const button = $('[data-theme-switch]');
  if (!button) return;
  button.title = themeLabel();
  button.setAttribute('aria-label', button.title);
}
function initialTheme() {
  try {
    const saved = localStorage.getItem(themeKey);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Storage can be disabled for local files.
  }
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
function themeLabel() {
  return D.documentElement.dataset.theme === 'dark'
    ? tr('Switch to light mode', '切换到浅色主题')
    : tr('Switch to dark mode', '切换到深色主题');
}
function themeButton() {
  const title = themeLabel();
  return `<button type="button" class="square" data-theme-switch title="${title}" aria-label="${title}">
  <svg class="ico" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
       stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <g class="sun"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></g>
    <path class="moon" d="M20.7 14A9 9 0 0 1 10 3.3 9 9 0 1 0 20.7 14Z"/>
  </svg></button>`;
}
applyTheme(initialTheme());
topBar.addEventListener('click', (e) => {
  if (!e.target.closest('[data-theme-switch]')) return;
  const next = D.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  try {
    localStorage.setItem(themeKey, next);
  } catch {
    // Continue with the new appearance for this session.
  }
});
// Don't treat an appearance change as clicking away from a selection or draft.
topBar.addEventListener('pointerdown', (e) => {
  if (e.target.closest('[data-theme-switch],[data-a="language"]')) {
    e.stopPropagation();
    e.preventDefault();
  }
});

// Only exempt the scroll events caused by restoring a view from dismissing the popup.
const languageScrolls = new WeakMap();
function isLanguageScroll(node) {
  const position = languageScrolls.get(node);
  return !!position && node.scrollTop === position.top && node.scrollLeft === position.left;
}
function restoreLanguageScroll(node, top, left) {
  if (!node) return;
  node.scrollTop = top;
  node.scrollLeft = left;
  const position = { top: node.scrollTop, left: node.scrollLeft };
  languageScrolls.set(node, position);
  requestAnimationFrame(() => {
    if (languageScrolls.get(node) === position) languageScrolls.delete(node);
  });
}

// Keep the rendered page, text layer and region highlights while replacing translated controls.
function keepPaper(host) {
  const width = host.clientWidth;
  return () => {
    const area = host.classList.contains('compact') ? side : main;
    const fresh = $('.pdfpane', area);
    if (!fresh || fresh.dataset.pdf !== host.dataset.pdf || fresh.dataset.p !== host.dataset.p) return;
    if (fresh.clientWidth !== width || !$('.pageMount', host)) return;
    fresh._observer?.disconnect();
    for (const selector of ['.paperbar', '.paperfoot']) {
      $(selector, host).replaceWith($(selector, fresh));
    }
    fresh.replaceWith(host);
    host._observer?.observe(host);
    const id = host.dataset.pdf,
      page = +host.dataset.p;
    indexRange(id, page)
      .then((result) => {
        if (host.isConnected) $('.pdfready', host).innerHTML = paperFooter(id, page, result);
      })
      .catch(fail);
  };
}

// A source file normally has identical text in both languages. Only restore
// a native selection when its content still matches the original quotation.
function rememberLanguageRange() {
  const sel = getSelection();
  if (!sel.rangeCount || sel.isCollapsed) return;
  const range = sel.getRangeAt(0);
  const scope = [main, side, pop].find((el) => el.contains(range.commonAncestorContainer));
  if (!scope) return;
  const text = range.toString();
  if (!text) return;
  function path(node) {
    const indices = [];
    while (node !== scope) {
      indices.unshift(Array.prototype.indexOf.call(node.parentNode.childNodes, node));
      node = node.parentNode;
    }
    return () => indices.reduce((parent, i) => parent?.childNodes[i], scope);
  }
  const start = path(range.startContainer),
    end = path(range.endContainer);
  const { startOffset, endOffset } = range;
  return () => {
    if (!start() || !end()) return;
    const restored = D.createRange();
    try {
      restored.setStart(start(), startOffset);
      restored.setEnd(end(), endOffset);
    } catch {
      return; // A translated label may now be shorter.
    }
    if (restored.toString() !== text) return;
    sel.removeAllRanges();
    sel.addRange(restored);
    if (selection && !pinned && text.trim() === selection.text) {
      popRect = restored.getBoundingClientRect();
      placePop();
    }
  };
}
function switchLanguage() {
  const restoreRange = rememberLanguageRange();
  const papers = $$('.pdfpane').map(keepPaper);
  const scrollTargets = [
    '#main',
    '.navscroll',
    '.sidecontent',
    '.thread',
    '.pdfstage',
    '.codearea',
    '.json',
    '.tablewrap',
    '.asset-scroll',
    '.tex',
    '.katex-display',
    '.graph',
    '.tabs',
    '#chatlog',
    '#pop',
    '#pop blockquote',
    '.refpanel blockquote',
    '#draft',
    '#askText',
  ];
  const scrolls = scrollTargets.map((selector) => $$(selector).map((el) => [el.scrollTop, el.scrollLeft]));
  const expanded = $$('details').map((el) => el.open);
  const active = D.activeElement;
  const focus = active.matches('[data-a="language"]')
    ? '[data-a="language"]'
    : active.matches('#draft,#askText,#runQuery')
      ? '#' + active.id
      : null;
  const drafts = $$('#draft,#askText,#runQuery').map((el) => ({
    id: el.id,
    text: el.value,
    start: el.selectionStart,
    end: el.selectionEnd,
  }));
  prefs.lang = lang = lang === 'en' ? 'zh' : 'en';
  save();
  refreshLabels();
  refs = makeRefs();
  if (!bridge.active) bridge.info = tr('Offline', '离线阅读');
  render();
  papers.forEach((restore) => restore());
  if (!pop.hidden && selection) {
    if (pop.classList.contains('quick')) showSelection(selection, popRect);
    else popDetail();
  }
  $$('details').forEach((el, i) => {
    if (i < expanded.length) el.open = expanded[i];
  });
  for (const { id, text, start, end } of drafts) {
    const el = D.getElementById(id);
    if (!el) continue;
    el.value = text;
    if (start != null) el.setSelectionRange(start, end);
  }
  scrollTargets.forEach((selector, i) => {
    $$(selector).forEach((el, j) => {
      const position = scrolls[i][j];
      if (position) restoreLanguageScroll(el, ...position);
    });
  });
  if (restoreRange) restoreRange();
  else if (focus) $(focus)?.focus({ preventScroll: true });
}
