'use strict';
function fail(e) {
  console.error(e);
  toast(tr('Unable to complete operation. ', '未能完成操作：') + e.message);
}
D.addEventListener('click', (e) => {
  if (e.target === dlg) {
    const r = dlg.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
  }
  const t =
    e.target.closest('[data-a]') || e.target.closest('.runtable tbody tr')?.querySelector('.runname');
  if (t && !t.disabled && !e.target.closest('select')) {
    if (!getSelection().isCollapsed && t.closest('.tex,.runtable')) return;
    act(t).catch(fail);
  }
});
$('#veil').onclick = () => {
  st.mobile = false;
  layout();
};
D.addEventListener('input', (e) => {
  const el = e.target;
  if (el.id === 'query') searchAll(el.value);
  if (el.id === 'time') {
    st.time = +el.value / 10;
    $('#trace').innerHTML = trace();
  }

  if (el.id === 'runQuery') {
    st.runQuery = el.value;
    replaceRuns();
  }
  if (el.id === 'draft') bridge.draft = el.value;
});
D.addEventListener('change', (e) => {
  const x = e.target;
  if (x.dataset.set) navigateSelect(x.dataset.set, x.value);
  if (x.id === 'pdfFile') {
    importPdf(x.files[0]);
    x.value = '';
  }
  if (x.id === 'openCode') {
    importFiles([...x.files]);
    x.value = '';
  }
  if (x.id === 'projectFiles' || x.id === 'projectFolder') {
    importFiles([...x.files], x.id === 'projectFiles');
    x.value = '';
  }
  if (x.id === 'reviewFile') {
    loadRevision(x.files[0]);
    x.value = '';
  }
  if (x.id === 'notesFile') {
    loadNotes(x.files[0]);
    x.value = '';
  }
});
D.addEventListener('keydown', (e) => {
  if (e.isComposing) return;
  const t = e.target,
    edit = t.closest('input,textarea,select,[contenteditable]');
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    finder();
    return;
  }
  if (e.key === 'Escape') {
    if (dlg.open) return;
    if (!pop.hidden) {
      closePop();
      getSelection().removeAllRanges();
    } else if (st.mobile) {
      st.mobile = false;
      layout();
    } else if (st.side) closeSide();
    return;
  }
  if (e.key === 'Enter' && !e.shiftKey) {
    if (t.id === 'askText') {
      e.preventDefault();
      askPop().catch(fail);
      return;
    }
    if (t.id === 'pdfSearch') {
      e.preventDefault();
      runPdfSearch().catch(fail);
      return;
    }
    if (t.id === 'url') {
      e.preventDefault();
      loadURL();
      return;
    }
    if (t.id === 'query') {
      e.preventDefault();
      $('#results button')?.click();
      return;
    }
    if (t.id === 'draft' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      if (bridge.ready) sendCodex();
      else copy(basicPrompt(bridge.context, bridge.draft));
      return;
    }
    if (t.id === 'memoText' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      saveNote();
      return;
    }
    if (t.type === 'number') t.blur();
  }
  if (edit || dlg.open) return;
  if (t.matches('[data-term]') && ['Enter', ' '].includes(e.key)) {
    e.preventDefault();
    t.click();
    return;
  }
  if (e.altKey && e.key === 'ArrowLeft') {
    e.preventDefault();
    goBack();
    return;
  }
  if (t === divider && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault();
    prefs.w = clamp(
      +divider.getAttribute('aria-valuenow') + (e.key === 'ArrowLeft' ? 18 : -18),
      330,
      Number(divider.getAttribute('aria-valuemax'))
    );
    layout();
    save();
    return;
  }
  if (
    st.view === 'pdf' &&
    pop.hidden &&
    (!st.side || !isSmall()) &&
    ['ArrowRight', 'ArrowLeft'].includes(e.key) &&
    !e.altKey
  ) {
    e.preventDefault();
    pdfFlip(pageNow() + (e.key === 'ArrowRight' ? 1 : -1));
  }
});
let startSel = null;
D.addEventListener('pointerdown', (e) => {
  if (e.target.closest('#pop')) {
    dragPop(e);
    return;
  }
  if (!pinned) closePop();
  if (dlg.open || e.target.closest('button,input,textarea,select,#split') || boxStart(e)) return;
  startSel = e.target;
});
D.addEventListener('pointerup', (e) => {
  if (!startSel) return;
  const el = startSel;
  startSel = null;
  if (e.target.closest('#pop') || dlg.open) return;
  setTimeout(() => {
    if (el.isConnected && pop.hidden) rememberSel(el);
  }, 15);
});
D.addEventListener('keyup', (e) => {
  if (e.shiftKey && e.key.startsWith('Arrow')) rememberSel(e.target);
});
D.addEventListener(
  'scroll',
  (e) => {
    if (
      !pinned &&
      !pop.hidden &&
      e.target instanceof Element &&
      !e.target.closest('#pop') &&
      !isLanguageScroll(e.target) &&
      e.target.matches('#main,.pdfstage,.sidecontent')
    )
      closePop();
  },
  true
);
divider.onpointerdown = (e) => {
  e.preventDefault();
  divider.setPointerCapture(e.pointerId);
  D.body.classList.add('sizing');
  divider.onpointermove = (v) => {
    prefs.w = clamp(innerWidth - v.clientX, 330, Number(divider.getAttribute('aria-valuemax')));
    layout();
  };
  divider.onpointerup = divider.onpointercancel = () => {
    divider.onpointermove = divider.onpointerup = divider.onpointercancel = null;
    D.body.classList.remove('sizing');
    save();
  };
};
divider.ondblclick = () => {
  prefs.w = 446;
  layout();
  save();
};
addEventListener('resize', () => {
  if (!isOverlay() && innerWidth >= 1360) st.mobile = false;
  onResize();
});
D.addEventListener('dragover', (e) => {
  if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
});
D.addEventListener('drop', (e) => {
  if (!e.dataTransfer?.files.length) return;
  e.preventDefault();
  const entries = [...e.dataTransfer.items]
    .filter((x) => x.kind === 'file')
    .map((x) => x.webkitGetAsEntry?.());
  droppedFiles(entries, [...e.dataTransfer.files])
    .then((files) => importFiles(files))
    .catch(fail);
});
$('#projectFiles').accept = [...assetExtensions, '.zip', '.vertex'].join(',');
render();
connect();
bootProject();
if (location.protocol === 'http:' && location.hostname === '127.0.0.1')
  setInterval(
    () =>
      fetch('/api/ping', { headers: { 'X-Vertex': 'client' } }).catch(() => {
        bridge.active = bridge.ready = false;
        bridge.info = tr('Disconnected', '本机连接已断开');
      }),
    120000
  );
