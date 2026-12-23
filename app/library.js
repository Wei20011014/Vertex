'use strict';
function contextAnchor(c) {
  const a = { id: assetKey(c), loc: c.loc || '' };
  if (c.pdf) Object.assign(a, { page: c.pdf.p, rects: c.pdf.rects || null });
  if (c.ref) Object.assign(a, { cell: c.ref[1], line: c.ref[2] });
  return a;
}
function anchorTitle(a, items = library.items) {
  const item = items.find((r) => r.id === a.id);
  if (!item) return '';
  let label = '';
  if (a.page) label = tr('p. ' + a.page, '第 ' + a.page + ' 页');
  if (a.cell)
    label =
      (item.parsed.format === 'ipynb' ? tr('Cell ', '单元 ') + a.cell + ' · ' : '') +
      tr('L', '行 ') +
      a.line;
  if (a.loc) {
    const m = /^s(\d+)-r(\d+)$/.exec(a.loc);
    const table = /^s(\d+)$/.exec(a.loc);
    label = table
      ? item.parsed.tables?.[+table[1] - 1]?.name
      : m
        ? (item.parsed.tables?.[+m[1] - 1]?.name || tr('Sheet ', '工作表 ') + m[1]) +
          tr(' · Row ', ' · 行 ') +
          m[2]
        : a.loc.replace(/^p(?=\d)/, '¶ ');
  }
  return fileLabel(item) + (label ? ' · ' + label : '');
}
function resourceContext(el, text) {
  const item = shelfCurrent(),
    block = el?.closest('[data-loc]') || $('.lib-mark', main);
  const loc = block?.dataset.loc || st.resourceLoc || '';
  const activeTable = item.parsed.tables?.[Number(/^s(\d+)/.exec(loc)?.[1] || 1) - 1];
  const preview = activeTable
    ? [activeTable.name, ...activeTable.rows.slice(0, 12).map((row) => row.values.join('\t'))].join('\n')
    : item.parsed.text;
  const nearby = [block, block?.previousElementSibling, block?.nextElementSibling]
    .map((n) => n?.innerText?.slice(0, 1200) || '')
    .join('\n')
    .trim();
  return {
    kind: 'resource',
    asset: item.id,
    loc,
    section: st.section,
    title: anchorTitle({ id: item.id, loc }).slice(0, 1024),
    text: (
      el?.closest('.katex')?.querySelector('annotation')?.textContent ||
      text ||
      block?.innerText ||
      preview ||
      fileLabel(item)
    ).slice(0, 3500),
    excerpt: (nearby || preview || '').slice(0, 3000),
  };
}
function openAsset(a) {
  const item = shelfItem(a.id);
  if (!item) return toast(tr('Please reopen the source file.', '请重新打开源文件。'));
  if (dlg.open) dlg.close();
  if (item.kind === 'pdf') {
    const id = 'doc' + item.id,
      p = a.page || prefs.docPages[id] || 1;
    return goPaper(id, p, a.rects ? { id, p, rects: a.rects } : null);
  }
  if (item.kind === 'code') return showBook('local' + item.id, a.cell || 1, a.line || 0);
  pushTrail();
  closePop();
  Object.assign(st, {
    view: 'resource',
    resource: a.id,
    resourceLoc: a.loc || '',
    side: '',
    prevSide: '',
    mobile: false,
  });
  render();
  const block = $('.lib-mark', main);
  if (block) block.scrollIntoView({ block: 'center' });
  else if (a.loc) toast(tr('The linked position is outside this preview.', '关联位置超出当前预览范围。'));
}
function linkedRow(link, index) {
  const end = (k) =>
    btn(
      'libGo:' + index + ':' + k,
      esc(anchorTitle(link[k])),
      libraryIcon(shelfItem(link[k].id)),
      'lib-end',
      shelfItem(link[k].id).path
    );
  return `<div class="lib-pair">${end('a')}${ic('Link2', 15)}${end('b')}${ib('libUnlink:' + index, tr('Remove link', '取消关联'), 'Unlink', 'lib-unlink')}</div>`;
}
function linkList(id) {
  return library.links
    .map((l, i) => (!id || l.a.id === id || l.b.id === id ? linkedRow(l, i) : ''))
    .join('');
}
function explicitLinks(item) {
  const related = new Set();
  for (const path of item.parsed.references || []) {
    const target = relatedItem(item, path);
    if (target) related.add(target);
  }
  for (const source of library.items)
    if (source.parsed.references?.some((path) => relatedItem(source, path) === item)) related.add(source);
  related.delete(item);
  return [...related];
}
function linkTools() {
  const item = shelfCurrent();
  const outgoing = explicitLinks(item),
    rows = linkList(item.id);
  modal(
    tr('Linked sources', '关联出处'),
    `${rows || '<p>' + tr('Select a formula, a line of code, or a table row and choose Link. Then select its destination.', '选中公式、代码行或表格行，点「关联」，再选另一处作为目标。') + '</p>'}
 ${outgoing.length ? '<h4>' + tr('File references', '文件引用') + '</h4>' + outgoing.map((i) => btn('libOpen:' + i.id, esc(i.path), libraryIcon(i), 'lib-end')).join('') : ''}
 <div class="row flow lib-bottom">${btn('libStart', tr('Link current position', '从当前位置关联'), 'Link2', 'primary')}${btn('libOpenList', tr('View all files', '查看全部资料'), 'FolderOpen', 'line')}</div>`,
    'lib-modal'
  );
}
async function followLink(a) {
  closePop();
  getSelection().removeAllRanges();
  const current = safeAnchor(library.items, a);
  if (!linkStart) {
    linkStart = current;
    goView('project');
    return;
  }
  const from = linkStart;
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  if (same(from, current)) return toast(tr('Choose another position.', '请选择另一处位置。'));
  if (
    !library.links.some(
      (l) => (same(l.a, from) && same(l.b, current)) || (same(l.b, from) && same(l.a, current))
    )
  )
    library.links.push({ a: from, b: current });
  linkStart = null;
  renderTop();
  renderNav();
  refreshShelfBar();
  if (await rememberLibrary()) toast(tr('Linked both ways.', '已建立双向关联。'));
}
function refreshShelfBar() {
  const bar = $('.panebar', main);
  if (bar) bar.outerHTML = paneBar();
}
function libraryTools() {
  return (
    ib('libManage', tr('Workspaces', '切换资料库'), 'Layers') +
    btn('libImport', tr('Import', '导入'), 'Plus', 'line') +
    (library.items.length ? btn('libShare', tr('Share package', '导出分享包'), 'Download', 'primary') : '')
  );
}
function assetTools() {
  const item = shelfCurrent(),
    count =
      library.links.filter((l) => l.a.id === item.id || l.b.id === item.id).length +
      explicitLinks(item).length;
  return (
    ib('libOpenList', tr('Files', '资料库'), 'FolderOpen') +
    ib('memo', tr('Note', '记笔记'), 'Bookmark') +
    (item.kind === 'pdf'
      ? ib('import', tr('Open PDF', '打开文献'), 'Plus')
      : item.kind === 'code'
        ? ''
        : ib('libOriginal', tr('Save original', '保存原件'), 'Download')) +
    (linkStart
      ? btn('libStart', tr('Link here', '关联到这里'), 'Link2', 'primary', anchorTitle(linkStart)) +
        ib('libCancel', tr('Cancel linking', '取消关联'), 'X')
      : btn('libLinks', tr('Links', '关联') + (count ? ' · ' + count : ''), 'Link2', 'line'))
  );
}
function groupedItems(renderItem) {
  const groups = libraryGroups();
  return Object.entries(groups)
    .map(([kind, [label]]) => {
      const items = library.items.filter((i) => i.kind === kind);
      return items.length
        ? `<section class="lib-group"><h4>${label} <small>${items.length}</small></h4>${items.map(renderItem).join('')}</section>`
        : '';
    })
    .join('');
}
function libraryNavigation() {
  const selected = shelfCurrent();
  return `<div class="navtitle"><strong>${tr('Workspace', '资料库')}</strong>${ib('nav', tr('Collapse', '收起目录'), 'PanelLeftClose')}</div>
 <div class="navscroll">${btn('libOpenList', '<span>' + esc(shelfName()) + '</span>', 'FolderOpen', 'navlink lib-quick ' + (!selected ? 'current' : ''), shelfName())}
 ${groupedItems((item) => btn('libOpen:' + item.id, '<span>' + esc(fileLabel(item)) + '</span>', libraryIcon(item), 'navlink ' + (item === selected ? 'current' : ''), item.path))}
 </div><div class="navfoot">${btn('libManage', tr('Workspaces', '切换资料库'), 'Layers', 'navlink')}${btn('sec:motion', tr('Oscillator example', '振子示例'), 'Waves', 'navlink')}</div>`;
}
function sizeLabel(size) {
  return size < 1024
    ? size + ' B'
    : size < MiB
      ? Math.ceil(size / 1024) + ' KB'
      : (size / MiB).toFixed(1) + ' MB';
}
function fileRow(item) {
  const subtitle =
    item.kind === 'pdf'
      ? item.pages + tr(' pages', ' 页')
      : item.parsed.format === 'ipynb'
        ? item.parsed.cells.length + tr(' cells', ' 个单元')
        : item.parsed.format.toUpperCase();
  const folders = item.path.split('/').slice(0, -1).join(' / ');
  return `<div class="lib-file">${btn(
    'libOpen:' + item.id,
    '<span><b>' +
      esc(fileLabel(item)) +
      '</b>' +
      (folders ? '<small>' + esc(folders) + '</small>' : '') +
      '</span><small>' +
      esc(subtitle) +
      ' · ' +
      sizeLabel(item.file.size) +
      '</small>',
    libraryIcon(item),
    'lib-file-name',
    item.path
  )}
 ${ib('libRemove:' + item.id, tr('Remove from workspace', '移出资料库'), 'Trash2', 'lib-unlink')}</div>`;
}
function importChoices() {
  return `<div class="lib-choices">${btn('libPick', tr('Choose files', '选择文件'), 'FileUp', 'primary')}${btn('libFolder', tr('Choose folder', '选择文件夹'), 'Folder', 'line')}${btn('libURL', tr('PDF link', 'PDF 网址'), 'Globe', 'line')}</div>
 <p class="muted small">PDF · DOCX · Markdown · LaTeX · Jupyter · ${tr('Code · Images', '代码 · 图片')} · CSV · XLSX · JSON · ZIP · .vertex</p>`;
}
function linkOverview() {
  if (library.links.length <= 4) return linkList();
  return (
    library.links.slice(0, 3).map(linkedRow).join('') +
    '<details><summary>' +
    tr('More links', '其余关联') +
    ' · ' +
    (library.links.length - 3) +
    '</summary>' +
    library.links
      .slice(3)
      .map((l, i) => linkedRow(l, i + 3))
      .join('') +
    '</details>'
  );
}
function projectPage() {
  const notes = prefs.notes.filter((n) => shelfItem(assetKey(n.ctx)));
  const empty = !library.items.length;
  return `<article class="sheet lib-home">
 <div class="kicker">${ic('FolderOpen')} ${tr('Local workspace', '本机资料库')}</div>
 <h1>${esc(shelfName())} ${ib('libRename', tr('Rename', '重命名'), 'Pencil')}</h1>
 ${
   empty
     ? `<div class="lib-drop">${ic('FolderInput', 36)}<h2>${tr('Drop files or a Vertex package here', '拖入资料或 Vertex 分享包')}</h2><p>${tr('Files are organized on this device. Imported code is never run.', '自动在本机整理文件，不运行导入的代码。')}</p>${importChoices()}</div>`
     : `<p class="lib-meta">${library.items.length} ${tr('files', '份资料')}　·　${sizeLabel(library.items.reduce((s, i) => s + i.file.size, 0))}　·　${library.links.length} ${tr('links', '条关联')}${notes.length ? '　·　' + btn('libNotes', notes.length + tr(' notes', ' 条笔记'), '', 'inline') : ''}</p>
 ${linkStart ? `<div class="lib-progress"><div><b>${esc(anchorTitle(linkStart))}</b><br>${tr('Open a file, select the destination and choose Link here.', '打开文件，选中目标，再点「关联到这里」。')}</div>${ib('libCancel', tr('Cancel', '取消'), 'X')}</div>` : ''}
 ${library.links.length ? '<section class="lib-group"><h4>' + tr('Linked sources', '关联出处') + '</h4>' + linkOverview() + '</section>' : ''}
 ${groupedItems(fileRow)}
 <p class="small muted">${tr('Drop more files anywhere. To link two passages, select the first and choose Link.', '可随时拖入更多资料。选中正文或代码，点「关联」即可连接两处内容。')}</p>`
 }</article>`;
}
function resourcePage() {
  const item = shelfCurrent();
  const sheets = item.parsed.tables || [];
  const sheetIndex = Number(/^s(\d+)/.exec(st.resourceLoc)?.[1] || 1) - 1;
  const picker =
    sheets.length > 1
      ? '<div class="row lib-sheets"><span>' +
        tr('Worksheet', '工作表') +
        '</span>' +
        sel(
          'sheetPick',
          tr('Worksheet', '切换工作表'),
          sheets.map((t, i) => [i, i + 1 + ' · ' + t.name]),
          sheetIndex
        ) +
        '</div>'
      : '';
  return `<article class="sheet lib-reader"><div class="kicker">${ic(libraryIcon(item))} ${esc(item.path.includes('/') ? item.path.split('/').slice(0, -1).join(' / ') : libraryGroups()[item.kind][0])}</div><h1>${esc(fileLabel(item))}</h1>
 ${picker}<div data-scope="resource">${renderAsset(item.parsed, { sheetIndex, resolve: (relative) => resolveAssetImage(item, relative) })}</div></article>`;
}
function markResource() {
  if (st.view !== 'resource') return;
  for (const el of $$('.lib-mark', main)) el.classList.remove('lib-mark');
  if (st.resourceLoc && !/^s\d+$/.test(st.resourceLoc) && /^[a-zA-Z0-9_.-]+$/.test(st.resourceLoc))
    $('[data-loc="' + st.resourceLoc + '"]', main)?.classList.add('lib-mark');
}
main.addEventListener('click', (e) => {
  if (st.view !== 'resource' || !getSelection().isCollapsed || e.target.closest('button,input,select'))
    return;
  const el = e.target.closest('[data-loc]');
  if (!el) return;
  st.resourceLoc = el.dataset.loc;
  markResource();
  if (e.target.closest('.katex')) {
    const math = e.target.closest('.katex');
    showSelection(resourceContext(math, math.innerText), math.getBoundingClientRect());
    return;
  }
  if (el.matches('tr')) showSelection(resourceContext(el, el.innerText), e.target.getBoundingClientRect());
});
function manageLibrary() {
  const saved = Object.entries(prefs.libraries || {});
  modal(
    tr('Workspaces', '切换资料库'),
    `<div class="lib-list">${saved.map(([id, m]) => btn('libSwitch:' + id, esc(m.title || tr('My files', '我的资料')) + ' · ' + m.count, id === library.id ? 'Check' : 'Folder', 'lib-end')).join('')}</div>
 <div class="lib-bottom row flow">${btn('libNew', tr('New workspace', '新建资料库'), 'Plus', 'primary')}${btn('libRename', tr('Rename', '重命名'), 'Pencil', 'line')}</div>`
  );
}
function shareDialog() {
  const notes = prefs.notes.filter((n) => shelfItem(assetKey(n.ctx)));
  modal(
    tr('Export a Vertex package', '导出 Vertex 分享包'),
    `<p>${tr('Original files, including hidden contents, will travel with their links. Review the files for private information.', '将打包原件和关联，原件可能含隐藏内容。请核对是否含私密信息。')}</p>
 <div class="lib-share">${library.items.map((i) => `<label><input type="checkbox" class="lib-check" value="${i.id}" ${i.sensitive ? 'disabled' : 'checked'}><span>${esc(i.path)}${i.sensitive ? ' · ' + tr('Possible credentials', '疑似包含密钥') : ''}</span><small>${sizeLabel(i.file.size)}</small></label>`).join('')}</div>
 ${notes.length ? `<h4>${tr('Include selected notes', '附带选中的笔记')}</h4><div class="lib-share">${notes.map((n) => `<label><input class="lib-note" type="checkbox" value="${esc(n.id)}"><span>${esc(n.ctx.title)}<small>${esc(plain(n.text || n.ctx.text, 110))}</small></span></label>`).join('')}</div>` : ''}
 <p class="small muted">${tr('Chat history, settings and unchecked notes stay on this device.', '聊天记录、个人设置与未选笔记留在本机。')}</p>
 <div id="libReport" role="status"></div><div class="lib-bottom row">${btn('libExport', tr('Save .vertex', '保存 .vertex'), 'Download', 'primary')}</div>`,
    'lib-modal'
  );
  updateShare();
}
function updateShare() {
  const selected = new Set($$('.lib-check:checked', dlg).map((el) => el.value));
  const items = library.items.filter((i) => selected.has(i.id));
  const links = library.links.filter((l) => selected.has(l.a.id) && selected.has(l.b.id));
  const notes = [];
  for (const box of $$('.lib-note', dlg)) {
    const note = prefs.notes.find((n) => n.id === box.value);
    box.disabled = !selected.has(assetKey(note.ctx));
    if (box.disabled) box.checked = false;
    if (box.checked) notes.push(note);
  }
  const missing = new Set();
  for (const i of items)
    for (const path of i.parsed.references || []) {
      if (!selected.has(relatedItem(i, path)?.id)) missing.add(path);
    }
  const message =
    items.length +
    tr(' files · ', ' 份资料 · ') +
    links.length +
    tr(' links · ', ' 条关联 · ') +
    notes.length +
    tr(' notes · ', ' 条笔记 · ') +
    sizeLabel(items.reduce((s, i) => s + i.file.size, 0));
  $('#libReport').textContent =
    message +
    (missing.size
      ? tr(
          ' · Missing attachments, include them or omit the referring file: ',
          ' · 缺少附件，请补充附件或取消勾选引用文件：'
        ) + [...missing].slice(0, 8).join(', ')
      : '');
  $('[data-a="libExport"]', dlg).disabled = !items.length || !!missing.size;
  return { items, links, notes };
}
dlg.addEventListener('change', (e) => {
  if (e.target.matches('.lib-check,.lib-note')) updateShare();
});
function forgetItem(item) {
  library.items = library.items.filter((i) => i !== item);
  library.links = library.links.filter((l) => l.a.id !== item.id && l.b.id !== item.id);
  if (linkStart?.id === item.id) linkStart = null;
  if (item.kind === 'code') delete data.nb['local' + item.id];
  if (item.kind === 'pdf') {
    const k = 'doc' + item.id;
    if (!prefs.documents?.[k]) {
      delete paper.info[k];
      paper.files.delete(k);
      if (paper.current === k) paper.current = 'brief';
      paper.docs
        .get(k)
        ?.then((doc) => doc.destroy())
        .catch(() => {});
      paper.docs.delete(k);
    }
  }
  if (cachedImages.has(item.id)) {
    URL.revokeObjectURL(cachedImages.get(item.id));
    cachedImages.delete(item.id);
  }
  trail.length = 0;
  st.source = null;
  if (st.book === 'local' + item.id) {
    st.book = 'demo';
    st.cell = 1;
  }
}
async function libraryAction(a, v, b, button) {
  if (loadingLibrary) return toast(tr('Please wait for the import.', '请等待导入完成。'));
  if (a === 'libExport') {
    const { items, links, notes } = updateShare();
    if (button.disabled) return;
    button.disabled = true;
    try {
      const blob = await createBundle(shelfName(), items, links, notes);
      if (button.isConnected && dlg.open) {
        download(blob, shelfName().replace(/[\\/:*?"<>|]/g, '_') + '.vertex');
        dlg.close();
      }
    } catch (e) {
      button.disabled = false;
      if ($('#libReport', dlg)) $('#libReport', dlg).textContent = e.message;
    }
    return;
  }
  if (dlg.open) dlg.close();
  switch (a) {
    case 'libImport':
      return modal(
        tr('Import files', '导入资料'),
        '<p>' +
          tr(
            'Drop files here or choose a source. Open a .vertex package on its own.',
            '拖入资料或选择来源。请单独打开 .vertex 分享包。'
          ) +
          '</p>' +
          importChoices()
      );
    case 'libPick':
      return $('#projectFiles').click();
    case 'libFolder':
      return $('#projectFolder').click();
    case 'libURL':
      return importBox();
    case 'libOpenList':
      return goView('project');
    case 'libOpen':
      return openAsset({ id: v });
    case 'libNotes':
      return modal(
        tr('Workspace notes', '资料库笔记'),
        noteList(prefs.notes.filter((n) => shelfItem(assetKey(n.ctx))))
      );
    case 'libOriginal':
      return download(shelfCurrent().file, fileLabel(shelfCurrent()));
    case 'libStart': {
      const anchor = contextAnchor(mainContext());
      if (st.view === 'book' && st.source?.[0] === st.book && st.source[2]) anchor.line = st.source[2];
      if (st.view === 'pdf' && paper.sel?.id === paper.current && paper.sel.p === pageNow())
        anchor.rects = paper.sel.rects || null;
      return followLink(anchor);
    }
    case 'libLinks':
      return linkTools();
    case 'libGo':
      return openAsset(library.links[+v][b]);
    case 'libCancel':
      linkStart = null;
      renderMain(true);
      return;
    case 'libUnlink': {
      if (confirm(tr('Remove this link?', '移除此关联？'))) {
        library.links.splice(+v, 1);
        if (st.view === 'project') renderMain(true);
        else refreshShelfBar();
        await rememberLibrary();
      }
      return;
    }
    case 'libShare':
      return shareDialog();
    case 'libManage':
      return manageLibrary();
    case 'libSwitch':
      return bootProject(v);
    case 'libNew':
    case 'libRename': {
      const title = plain(
        prompt(tr('Workspace name', '资料库名称'), a === 'libNew' ? '' : shelfName()),
        100
      );
      if (!title) return;
      if (a === 'libNew') switchLibrary(blankLibrary(title));
      else {
        library.title = title;
        render();
      }
      return rememberLibrary();
    }
    case 'libRemove': {
      const item = shelfItem(v);
      if (
        confirm(
          tr(
            'Remove the file and its links from this workspace? The original stays on disk.',
            '移出这份资料和相关链接？磁盘上的原件将保留。'
          ) +
            '\n' +
            item.path
        )
      ) {
        forgetItem(item);
        render();
        await rememberLibrary();
      }
    }
  }
}
