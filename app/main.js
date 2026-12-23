'use strict';
const trail = [];
function pushTrail() {
  const t = {
    view: st.view,
    resource: st.resource,
    resourceLoc: st.resourceLoc,
    section: st.section,
    source: st.source,
    term: st.term,
    book: st.book,
    cell: st.cell,
    side: st.side === 'codex' ? st.prevSide : st.side,
    compare: st.compare,
    run: st.run,
    scroll: main.scrollTop,
    id: paper.current,
    p: pageNow(),
    zoom: paper.zoom,
    flow: paper.flow,
    pdfScroll: $('.pdfstage', main)?.scrollTop,
    sidepage: paper.sidepage,
  };
  t.focus = saveFocus();
  trail.push(t);
  if (trail.length > 45) trail.shift();
}
function goBack() {
  const t = trail.pop();
  if (!t) return;
  closePop();
  Object.assign(st, t, { mobile: false, prevSide: '' });
  restoreFocus(t.focus);
  if (paper.info[t.id]) {
    paper.current = prefs.doc = t.id;
    prefs.docPages[t.id] = t.p;
  }
  paper.zoom = t.zoom;
  paper.flow = t.flow;
  paper.sidepage = t.sidepage;
  prefs.section = st.section;
  save();
  render();
  main.scrollTop = t.scroll;
  if ($('.pdfpane', main)) $('.pdfpane', main).dataset.scroll = t.pdfScroll || 0;
}
function goView(view) {
  if (view !== st.view) pushTrail();
  closePop();
  st.view = view;
  if (['study', 'map', 'runs'].includes(view) && st.source?.[0] !== 'demo') {
    st.source = null;
    st.term = '';
  }
  st.side = '';
  st.prevSide = '';
  st.mobile = false;
  render();
}
function openSection(s) {
  if (!allSections.includes(s)) return;
  pushTrail();
  closePop();
  Object.assign(st, {
    view: 'study',
    section: s,
    term: '',
    source: null,
    side: '',
    prevSide: '',
    mobile: false,
  });
  prefs.section = s;
  save();
  render();
}
function renderTop() {
  topBar.innerHTML = `<div class="brand">${ib('nav', tr('Navigation', '切换目录'), 'PanelLeft', 'navicon')}<button data-a="view:study" class="logo"><img src="assets/vertex.svg" alt="">Vertex</button><span class="project">${st.view === 'project' || shelfCurrent() ? esc(shelfName()) : tr('Oscillator', '振子')}</span></div>
 <div class="tabs">${Object.entries(views)
   .map(([v, [label, icon]]) =>
     btn(
       'view:' + v,
       '<span>' + label + '</span>',
       icon,
       (
         st.view === 'resource' || shelfCurrent()
           ? v === 'project'
           : st.view === v || (v === 'study' && st.view === 'book')
       )
         ? 'active'
         : '',
       label
     )
   )
   .join('')}</div>
 <div class="topend">${themeButton()}${ib('openSettings', tr('Codex settings', 'Codex 设置'), 'Settings2')}${btn('language', tr('中文', 'EN'), '', 'line language', tr('Switch to Chinese', '切换为英文'))}${ib('find', tr('Search · Ctrl + K', '搜索 · Ctrl + K'), 'Search')}${btn('codex', '<span>Codex</span>', 'PanelRight', 'cxbtn ' + (st.side === 'codex' ? 'on' : ''), tr('Toggle Codex', '展开或收起 Codex'))}</div>`;
}
function renderNav() {
  if (st.view === 'project' || shelfCurrent()) {
    nav.innerHTML = libraryNavigation();
    layout();
    return;
  }
  const count = Object.values(prefs.marks).filter((m) => m === 'yes').length;
  nav.innerHTML = `<div class="navtitle"><strong>${tr('Project', '项目目录')}</strong>${ib('nav', tr('Collapse', '收起目录'), 'PanelLeftClose')}</div>
 <div class="navscroll">${btn('libImport', tr('Import files', '导入资料'), 'FolderInput', 'navlink lib-quick')}<h4>${tr('HARMONIC MOTION', '简谐运动')}</h4>${allSections.map((k) => `<button data-a="sec:${k}" class="navlink ${k === st.section && ['study', 'map'].includes(st.view) ? 'current' : ''}">${ic(chapters[k][1], 16)}<span>${chapters[k][0]}</span>${prefs.marks[k] ? ic(markIcons[prefs.marks[k]], 14) : ''}</button>`).join('')}
 <h4>${tr('SOURCES', '资料')}</h4>
 ${btn('paper:1', tr('Guide · 3 pages', '讲义 · 3 页'), 'FileText', 'navlink ' + (st.view === 'pdf' && paper.current === 'brief' ? 'current' : ''))}
 ${btn('books', tr('Source files', '源文件'), 'FileCode2', 'navlink ' + (st.view === 'book' ? 'current' : ''))}
 ${btn('sources', tr('Project details', '项目信息'), 'Database', 'navlink')}
 <h4>${tr('LOCAL FILES', '本机文件')}</h4>
 ${btn('pickCode', tr('Open code', '打开代码'), 'FileUp', 'navlink')}
 ${btn('import', tr('Open PDF', '打开 PDF'), 'BookOpen', 'navlink')}
 </div><div class="navfoot"><div class="row spread"><span>${tr('Reviewed', '已审阅')}</span><strong>${count} / 3</strong></div><div class="track"><i style="width:${(count / 3) * 100}%"></i></div><small>Vertex 1.1 · ${tr('Example project', '示例项目')}</small></div>`;
  layout();
}
function layout() {
  document.body.classList.toggle('slim', !!prefs.narrow);
  document.body.classList.toggle('withSide', !!st.side);
  document.body.classList.toggle('withNav', st.mobile);
  const navWidth =
    nav.offsetWidth && !isOverlay() && (!st.side || innerWidth >= 1360) ? nav.offsetWidth : 0;
  const max = Math.max(340, Math.min(innerWidth * 0.65, innerWidth - navWidth - 450));
  const w = Math.round(clamp(prefs.w, 330, max));
  D.documentElement.style.setProperty('--sw', w + 'px');
  divider.setAttribute('aria-valuenow', w);
  divider.setAttribute('aria-valuemin', 330);
  divider.setAttribute('aria-valuemax', Math.round(max));
  $('#veil').hidden = !st.mobile;
  divider.hidden = !st.side || isSmall();
  side.hidden = !st.side;
  main.inert = !!st.side && isSmall();
  if (st.side && isSmall()) nav.inert = true;
  else nav.inert = false;
}
function paneBar() {
  const back = trail.length ? ib('back', tr('Back', '返回原位置'), 'ArrowLeft', 'back') : '',
    title =
      st.view === 'book'
        ? tr('Source files', '源文件')
        : st.view === 'study'
          ? chapter()[0]
          : st.view === 'resource'
            ? shelfCurrent()?.path
            : views[st.view][0];
  let actions = '';
  if (st.view === 'pdf')
    actions =
      btn('import', tr('Open PDF', '打开文献'), 'Plus', 'line') +
      btn('compare:code', tr('Compare', '对照'), 'Columns2', 'line');
  if (st.view === 'map')
    actions = btn('sec:' + st.section, tr('Back to study', '回到研究'), 'BookOpen', 'line');
  if (st.view === 'study' || st.view === 'book')
    actions =
      ib('memo', tr('Note', '记笔记'), 'Bookmark') +
      (st.view === 'book' && st.book !== 'demo'
        ? btn('pickCode', tr('Open code', '打开代码'), 'FileUp', 'line')
        : btn(
            'togglecompare',
            st.side === 'compare' ? tr('Close panel', '收起对照') : tr('Compare', '对照'),
            'Columns2',
            st.side === 'compare' ? 'on' : 'line'
          ));
  if (st.view === 'project') actions = libraryTools();
  else if (shelfCurrent()) actions = assetTools();
  return `<div class="panebar">${back}<div class="crumb"><span>Vertex</span>${ic('ChevronRight', 13)}<b>${esc(title)}</b></div><span class="spacer"></span>${actions}</div>`;
}
function renderMain(keep = false) {
  const h = keep ? main.scrollTop : 0;
  const prev = $('.pdfpane', main);
  prev?._observer?.disconnect();
  main.className = 'pane ' + (st.view === 'project' ? 'files' : st.view);
  main.innerHTML =
    paneBar() +
    {
      project: projectPage,
      resource: resourcePage,
      study: studyPage,
      map: mapPage,
      runs: runsPage,
      pdf: () => paperShell(false),
      notes: notesPage,
      book: bookPage,
    }[st.view]();
  decorate(main);
  markResource();
  main.scrollTop = h;
  if (st.view === 'pdf') watchPaper($('.pdfpane', main));
}
function compareContent() {
  switch (st.compare) {
    case 'paper':
      return paperShell(true);
    case 'note':
      return compareNote();
    case 'math':
      return `<div class="comparebody" data-scope="counter"><div class="kicker">${ic('Sigma')} ${tr('Math', '数学结构')}</div><h2>${chapter()[0]}</h2>${formula()}<p>${tips[st.section]}</p>${sourceRow()}</div>`;
    default:
      return compareCode();
  }
}
function renderSide() {
  $('.pdfpane', side)?._observer?.disconnect();
  renderTop();
  layout();
  if (!st.side) {
    side.innerHTML = '';
    return;
  }
  let title = '',
    content = '';
  if (st.side === 'compare') {
    const items = [
      ['code', tr('Code', '代码')],
      ['math', tr('Math', '数学结构')],
      ['paper', tr('Guide', '讲义')],
      ['note', tr('Reference', '参考笔记')],
    ].filter((v) => v[0] !== 'paper' || st.view !== 'pdf' || paper.current !== 'brief');
    if (!items.some((x) => x[0] === st.compare)) st.compare = 'code';
    title =
      ic('Columns2') +
      sel('compare', tr('Compare with', '对照内容'), items, st.compare) +
      '<small class="truncate">' +
      chapter()[0] +
      '</small>' +
      (st.view === 'pdf' && paper.current !== 'brief'
        ? ib('relink', tr('Relink page', '修改本页关联'), 'Link2')
        : '');
    content = compareContent();
  } else if (st.side === 'codex') {
    title = ic('Sparkles') + '<b>Codex</b>';
    content = codexPanel();
  } else {
    title = ic('FlaskConical') + '<b>' + tr('Run details', '实验详情') + '</b>';
    content = runDetail(st.run);
  }
  side.innerHTML = `<div class="sidehead">${title}<span class="spacer"></span>${st.side === 'compare' ? ib('memo', tr('Note', '记笔记'), 'Bookmark') : ''}${ib('closeSide', tr('Close sidebar', '收起侧栏'), 'X')}</div><div class="sidecontent">${content}</div>`;
  if (st.side === 'codex') $('.thread', side).scrollTop = $('.thread', side).scrollHeight;
  if ($('.pdfpane', side)) watchPaper($('.pdfpane', side));
  decorate(side);
  const bar = $('.panebar', main);
  if (bar) bar.outerHTML = paneBar();
}
function render() {
  renderTop();
  renderNav();
  renderMain();
  renderSide();
  D.title =
    'Vertex · ' +
    (st.view === 'study'
      ? chapter()[0]
      : st.view === 'book'
        ? data.nb[st.book].name
        : st.view === 'resource'
          ? shelfCurrent()?.path
          : views[st.view][0]);
}
function closeSide() {
  st.side = st.side === 'codex' ? st.prevSide : '';
  st.prevSide = '';
  closePop();
  renderSide();
  const b = $('.panebar', main);
  if (b) b.outerHTML = paneBar();
}
function compare(kind = 'code', preserve = false) {
  if (st.view === 'pdf') {
    const assigned = prefs.links?.[paper.current + ':' + pageNow()];
    if (paper.current !== 'brief' && !assigned) {
      linkTopic();
      return;
    }
    if (!preserve) {
      st.section = paper.current === 'brief' ? byPage(pageNow()) : assigned;
      st.source = null;
      st.term = '';
    }
  }
  st.side = 'compare';
  st.prevSide = '';
  st.compare = kind;
  st.mobile = false;
  if (kind === 'paper') paper.sidepage = chapter()[2];
  closePop();
  renderSide();
}
function showBook(b, i = 1, a = 0, last = a) {
  if (!data.nb[b]?.cells[i - 1]) return;
  pushTrail();
  closePop();
  Object.assign(st, {
    view: 'book',
    section: topicFor(b, i),
    book: b,
    cell: +i,
    source: [b, +i, +a, +last],
    term: '',
    side: '',
    mobile: false,
  });
  render();
  scrollToCell();
}
function scrollToCell() {
  const anchor = $('#cell' + st.cell, main);
  if (anchor) {
    const el = $('.codeLine.selected', anchor) || anchor;
    main.scrollTop += el.getBoundingClientRect().top - main.getBoundingClientRect().top - 98;
  }
}
function showRun(n, newView = false) {
  if (!Object.hasOwn(runMap, n)) return;
  if (newView) {
    pushTrail();
    st.view = 'runs';
    st.runQuery = n;
    st.mobile = false;
    renderMain();
    renderNav();
  }
  closePop();
  st.run = prefs.run = n;
  st.side = 'run';
  st.prevSide = '';
  save();
  renderSide();
  replaceRuns();
}
function chooseTerm(k) {
  const a = refs[st.section][k];
  if (!a) return;
  st.term = k;
  st.source = a.slice(1, 5);
  if (st.view === 'study') renderMain(true);
  if (st.view === 'book' && st.compare === 'math') {
    st.book = a[1];
    st.cell = a[2];
    renderMain(true);
    scrollToCell();
    renderSide();
  } else compare('code', true);
}
function onResize() {
  layout();
  if (!pop.hidden) placePop(true);
}
function linkTopic() {
  modal(
    tr('Link this page to a topic', '为当前 PDF 页关联一项研究'),
    allSections.map((k) => btn('selectTopic:' + k, chapters[k][0], chapters[k][1], 'linkrow')).join('')
  );
}
function literatureIndex() {
  modal(
    tr('Source files', '源文件'),
    Object.entries(data.nb)
      .map(([k, v]) =>
        btn(
          'book:' + k + ':1',
          ic('FileCode2') +
            `<span><b>${esc(v.name)}</b><small>${v.cells.length} ${tr('cells', '个单元')}</small></span>`,
          '',
          'searchhit'
        )
      )
      .join('') +
      `<p class="muted small">${tr('The workspace keeps original files locally. The preview omits notebook outputs.', '资料库在本机保存原文件，预览会略过笔记本运行输出。')}</p>${btn('pickCode', tr('Open .ipynb or .py', '打开 .ipynb 或 .py'), 'FileUp', 'line')}`
  );
}
function provenance() {
  modal(
    tr('Project details', '项目信息'),
    `<p>${tr('A reproducible example of finite differences. The included notebook generates velocities and error estimates for 60 timestamps with two methods and four step sizes.', '这个示例可以复现。笔记本使用两种差分方法和四种步长，计算 60 个时刻的速度与误差。')}</p>
 ${btn('books', tr('Notebook', '笔记本'), 'FileCode2', 'line') + btn('downloadData', tr('Export runs', '导出实验'), 'Download', 'line')}
 <details><summary>SHA-256</summary>${Object.entries(data.sources)
   .map(([k, v]) => `<p class="small wrap">${esc(k)}<br><code>${esc(v)}</code></p>`)
   .join('')}</details>
 <p class="small muted">${esc(bridge.info)} · <a href="assets/NOTICE.txt" target="_blank" rel="noopener">${tr('Third-party notices', '第三方许可')}</a></p>`
  );
}
function navigateSelect(a, v) {
  switch (a) {
    case 'compare':
      compare(v);
      break;
    case 'sheetPick':
      if (shelfCurrent()?.parsed.tables?.[Number(v)]) {
        closePop();
        st.resourceLoc = 's' + (Number(v) + 1);
        renderMain();
      }
      break;
    case 'runPick':
      if (Object.hasOwn(runMap, v)) {
        st.run = prefs.run = v;
        save();
        renderMain(true);
        if (st.side === 'run') renderSide();
      }
      break;
    case 'revision':
      viewRevision(+v);
      break;
    case 'diffBase':
      setRevision(revision, +v);
      break;
    case 'book':
      showBook(v, 1);
      break;
    case 'cell':
      showBook(st.book, +v);
      break;
    case 'pdfdoc':
      goPaper(v, prefs.docPages[v] || 1);
      break;
    case 'pdfPage':
      pdfFlip(+v);
      break;
    case 'sidePage':
      pdfFlip(+v, true);
      break;
  }
}
async function act(button) {
  const [a, v, b, x, y] = button.dataset.a.split(':');
  if (a.startsWith('lib')) return libraryAction(a, v, b, button);
  if (a === 'openSettings') return openCodexSettings();
  if (
    button.closest('dialog') &&
    ![
      'ex',
      'loadURL',
      'saveNote',
      'delnote',
      'removePDFConfirm',
      'selectTopic',
      'pickChange',
      'moveDiff',
      'dismiss',
    ].includes(a)
  )
    dlg.close();
  switch (a) {
    case 'nav':
      if (isOverlay() || (innerWidth < 1360 && st.side)) st.mobile = !st.mobile;
      else {
        prefs.narrow = !prefs.narrow;
        save();
      }
      layout();
      break;
    case 'view':
      goView(v);
      break;
    case 'back':
      goBack();
      break;
    case 'find':
      finder();
      break;
    case 'sources':
      provenance();
      break;
    case 'books':
      literatureIndex();
      break;
    case 'sec':
      openSection(v);
      break;
    case 'language':
      switchLanguage();
      break;
    case 'jump':
      openSection('velocity');
      chooseTerm(v);
      break;
    case 'pickCode':
      $('#openCode').click();
      break;
    case 'paper':
      goPaper('brief', +v);
      break;
    case 'diff':
      if (revision && revision.key === st.book) viewRevision(revision.page);
      else $('#reviewFile').click();
      break;
    case 'pickChange':
      $('#reviewFile').click();
      break;
    case 'inspectChange':
      inspectChange();
      break;
    case 'diffTarget':
      locateChange();
      break;
    case 'moveDiff':
      viewRevision(revision.page + Number(v));
      break;
    case 'downloadData':
      download(
        new Blob([JSON.stringify({ files: data.sources, experiments: data.runs }, null, 2)], {
          type: 'application/json',
        }),
        'Vertex-experiments.json'
      );
      break;
    case 'downloadNB': {
      if (shelfCurrent()) return download(shelfCurrent().file, fileLabel(shelfCurrent()));
      const notebook = data.nb[st.book];
      if (notebook.isPy) {
        download(new Blob([notebook.cells[0].source], { type: 'text/plain' }), notebook.name);
        break;
      }
      download(
        new Blob(
          [
            JSON.stringify(
              {
                cells: notebook.cells.map((c) => ({
                  cell_type: c.kind,
                  source: c.source,
                  metadata: {},
                  ...(c.kind === 'code' ? { execution_count: null, outputs: [] } : {}),
                })),
                metadata: {},
                nbformat: 4,
                nbformat_minor: 4,
              },
              null,
              1
            ),
          ],
          { type: 'application/json' }
        ),
        notebook.name
      );
      break;
    }
    case 'book':
      showBook(
        v,
        +b,
        ...(st.source && st.source[0] === v && st.source[1] === +b
          ? st.source.slice(2)
          : v === chapter()[3] && +b === chapter()[4]
            ? chapter().slice(5, 7)
            : [0, 0])
      );
      break;
    case 'goto':
      showBook(v, +b, +x, +x);
      break;
    case 'ref':
      st.term = '';
      st.source = [v, +b, +x, +y];
      compare('code', true);
      break;
    case 'line': {
      const t = data.nb[v].cells[b - 1].source.split('\n')[x - 1];
      const rect = button.closest('.codeLine').getBoundingClientRect();
      const c = contextFor(button, t);
      c.ref = [v, +b, +x, +x];
      showSelection(c, rect);
      break;
    }
    case 'copycell':
      await copy(data.nb[v].cells[b - 1].source);
      break;
    case 'term':
      chooseTerm(v);
      break;
    case 'compare':
      compare(v);
      break;
    case 'togglecompare':
      if (st.side === 'compare') closeSide();
      else compare(st.view === 'book' ? 'math' : 'code');
      break;
    case 'closeSide':
      closeSide();
      break;
    case 'mark':
      if (prefs.marks[st.section] === v) delete prefs.marks[st.section];
      else prefs.marks[st.section] = v;
      save();
      renderNav();
      renderMain(true);
      break;
    case 'memo':
      editNote();
      break;
    case 'memoSel':
      if (selection)
        editNote(selection, convo.filter((m) => m.role === 'a' && !m.pending).at(-1)?.text || '');
      break;
    case 'edit': {
      const n = prefs.notes.find((o) => o.id === v);
      if (n) editNote(n.ctx, n.text, v);
      break;
    }
    case 'saveNote':
      saveNote();
      break;
    case 'delnote':
      if (confirm(tr('Delete this note?', '删除此条笔记？'))) {
        prefs.notes = prefs.notes.filter((n) => n.id !== v);
        save();
        dlg.close();
        renderMain(true);
        renderSide();
      }
      break;
    case 'restore': {
      const n = prefs.notes.find((o) => o.id === v);
      if (n) restoreNote(n);
      break;
    }
    case 'exportNotes':
      exportNotes();
      break;
    case 'exportMD':
      exportNotes(true);
      break;
    case 'restoreNotes':
      $('#notesFile').click();
      break;
    case 'dismiss':
      dlg.close();
      break;
    case 'closepop':
      closePop();
      getSelection().removeAllRanges();
      break;
    case 'pin':
      pinned = !pinned;
      popDetail();
      break;
    case 'ask':
      popDetail();
      $('#askText').focus();
      break;
    case 'explain':
      await askPop(
        tr(
          'Briefly explain what the selection means and how it works.',
          '请解释选中内容的含义和作用，回答简短。'
        )
      );
      break;
    case 'sendask':
      await askPop();
      break;
    case 'relate': {
      const c = selection;
      if (!c) return;
      if (shelfItem(assetKey(c))) return followLink(contextAnchor(c));
      if (c.pdf && c.pdf.id !== 'brief' && !prefs.links?.[c.pdf.id + ':' + c.pdf.p]) {
        linkTopic();
        return;
      }
      st.section = c.section;
      st.source = c.ref || null;
      st.term = '';
      compare(c.kind === 'code' ? 'math' : c.kind === 'pdf' ? 'code' : 'note');
      break;
    }
    case 'selectTopic':
      dlg.close();
      (prefs.links ||= {})[paper.current + ':' + pageNow()] = v;
      save();
      st.section = v;
      st.source = null;
      st.term = '';
      compare('note');
      break;
    case 'relink':
      linkTopic();
      break;
    case 'digest':
      showDigest();
      break;
    case 'readNow':
      await liveRead();
      break;
    case 'copyq':
      await copy(
        basicPrompt(selection, $('#askText')?.value || convo.filter((x) => x.role === 'q').at(-1)?.text)
      );
      break;
    case 'handoff':
      openCodex(selection, $('#askText')?.value || convo.filter((x) => x.role === 'q').at(-1)?.text || '');
      break;
    case 'codex':
      if (st.side === 'codex') closeSide();
      else openCodex(bridge.draft || bridge.busy ? null : mainContext(), bridge.draft);
      break;
    case 'usecurrent':
      if (!bridge.busy) openCodex(mainContext(), bridge.draft);
      break;
    case 'suggest':
      bridge.draft = v;
      $('#draft').value = v;
      $('#draft').focus();
      break;
    case 'copydraft':
      await copy(basicPrompt(bridge.context, bridge.draft));
      break;
    case 'sendcx':
      await sendCodex();
      break;
    case 'reconnect':
      await connect();
      toast(bridge.info);
      break;
    case 'run':
    case 'showrun':
      showRun(v, a === 'showrun');
      break;
    case 'copycfg':
      await copy(JSON.stringify(runMap[st.run].cfg, null, 2));
      break;
    case 'sort':
      st.reverse = st.sort === v ? !st.reverse : false;
      st.sort = v;
      replaceRuns();
      break;
    case 'import':
      importBox();
      break;
    case 'page':
      pdfFlip(pageNow() + +v);
      break;
    case 'sidepage':
      pdfFlip(paper.sidepage + +v, true);
      break;
    case 'pageTo':
      pdfFlip(+v);
      break;
    case 'expandpaper':
      goPaper('brief', paper.sidepage);
      break;
    case 'flow':
      paper.flow = !paper.flow;
      paper.box = false;
      renderMain();
      break;
    case 'box':
      paper.box = !paper.box;
      paper.flow = false;
      renderMain();
      break;
    case 'zoom':
    case 'fit':
      paper.zoom = v ? clamp(paper.zoom + +v * 0.2, 0.6, 2.4) : 1;
      renderMain();
      break;
    case 'findpdf':
      findPaper();
      break;
    case 'loadURL':
      await loadURL();
      break;
    case 'downloadPDF':
      download(
        new Blob([await getBytes(paper.current)], { type: 'application/pdf' }),
        paper.info[paper.current].name.replace(/\.pdf$/i, '') + '.pdf'
      );
      break;
    case 'removePDF':
      if (
        paper.current !== 'brief' &&
        confirm(
          tr(
            'Remove this PDF from the reader? The original file stays on disk.',
            '从本机阅读器移除这份 PDF？不会更改原文件。'
          )
        )
      ) {
        const id = paper.current;
        if (shelfCurrent()) {
          forgetItem(shelfCurrent());
          await rememberLibrary();
        }
        delete prefs.documents?.[id];
        delete paper.info[id];
        delete prefs.docPages[id];
        paper.files.delete(id);
        paper.docs.delete(id);
        dbAccess('delete', id).catch(() => {});
        goPaper('brief', 1, null, false);
      }
      break;
  }
}
