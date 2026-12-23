'use strict';
function saveFocus() {
  return { time: st.time, run: st.run, term: st.term, top: main.scrollTop };
}
function restoreFocus(o) {
  if (!o) return;
  if (Number.isFinite(o.time)) st.time = clamp(Math.round(o.time * 10) / 10, 0.1, 6);
  if (typeof o.run === 'string' && Object.hasOwn(runMap, o.run)) st.run = o.run;
  if (typeof o.term === 'string' && Object.hasOwn(refs[st.section], o.term)) {
    st.term = o.term;
    st.source = refs[st.section][o.term].slice(1, 5);
  }
}
function sourceStamp(c) {
  if (c.kind === 'resource') return c.asset;
  if (c.pdf) return c.pdf.id === 'brief' ? data.sources['Oscillator.pdf'] : c.pdf.id.slice(3);
  if (c.kind === 'run') return runMap[c.run]?.hash;
  const key = c.ref?.[0] || 'demo';
  return key.startsWith('local') ? key.slice(5) : data.sources[data.nb[key]?.path];
}

// Keep only known fields. Reopening files requires a matching content hash.
// 只保留已知字段。重新打开外部文件时，通过内容哈希核对来源。
function cleanNote(n) {
  const check = (ok) => {
    if (!ok) throw Error('Invalid note / 笔记格式有误');
  };
  const string = (v, max) => typeof v === 'string' && v.length <= max;
  const positive = (v) => Number.isSafeInteger(v) && v > 0;
  const c = n.ctx;
  check(string(n.id, 60) && /^[A-Za-z0-9-]+$/.test(n.id));
  check(string(n.text, 32000) && string(n.saved, 32) && Number.isFinite(Date.parse(n.saved)));
  check(
    allSections.includes(n.section) &&
      c.section === n.section &&
      string(c.title, 1024) &&
      string(c.text, 3500)
  );
  check(['pdf', 'run', 'code', 'study', 'resource'].includes(c.kind));
  const ctx = { kind: c.kind, title: c.title, text: c.text, section: c.section };
  if (c.kind === 'resource') {
    check(
      string(c.asset, 64) && idPattern.test(c.asset) && string(c.loc, 80) && /^[a-zA-Z0-9_.-]*$/.test(c.loc)
    );
    ctx.asset = c.asset;
    ctx.loc = c.loc;
  } else if (c.kind === 'pdf') {
    const p = c.pdf;
    check(string(p.id, 67) && /^(brief|doc[0-9a-f]{64})$/.test(p.id) && positive(p.p));
    if (p.text != null) check(string(p.text, 3500));
    const rects = p.rects ?? null;
    if (rects !== null)
      check(
        Array.isArray(rects) &&
          rects.length <= 65 &&
          rects.every(
            (r) =>
              Array.isArray(r) && r.length === 4 && r.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)
          )
      );
    ctx.pdf = { id: p.id, p: p.p, rects, text: p.text ?? c.text };
  } else if (c.kind === 'run') {
    check(typeof c.run === 'string' && Object.hasOwn(runMap, c.run));
    ctx.run = c.run;
  } else {
    if (c.kind === 'code' || c.ref != null) {
      check(Array.isArray(c.ref) && c.ref.length === 4);
      const [key, cell, start, end] = c.ref;
      check(string(key, 69) && /^(demo|local[0-9a-f]{64})$/.test(key));
      check(positive(cell) && positive(start) && positive(end) && end >= start);
      ctx.ref = [key, cell, start, end];
    }
    if (c.kind === 'study' && c.focus) {
      const { time, run, term, top } = c.focus;
      ctx.focus = {
        time: Number.isFinite(time) ? clamp(time, 0.1, 6) : undefined,
        run: typeof run === 'string' && Object.hasOwn(runMap, run) ? run : undefined,
        term: typeof term === 'string' && Object.hasOwn(refs[c.section], term) ? term : '',
        top: Number.isFinite(top) ? Math.max(0, top) : 0,
      };
    }
  }
  if (n.stamp != null) check(typeof n.stamp === 'string' && /^[0-9a-f]{64}$/.test(n.stamp));
  return {
    id: n.id,
    text: n.text,
    section: c.section,
    ctx,
    saved: new Date(n.saved).toISOString(),
    stamp: n.stamp,
  };
}
function cleanMarks(marks) {
  return Object.fromEntries(
    allSections.filter((k) => ['yes', 'flag'].includes(marks?.[k])).map((k) => [k, marks[k]])
  );
}
prefs.marks = cleanMarks(prefs.marks);
if (!Array.isArray(prefs.notes)) prefs.notes = [];
prefs.notes = prefs.notes.flatMap((n) => {
  try {
    return [cleanNote(n)];
  } catch {
    return [];
  }
});

function editNote(context = mainContext(), text = '', id = null) {
  editContext = context;
  editId = id;
  modal(
    id ? tr('Edit note', '编辑笔记') : tr('New note', '记笔记'),
    `<p class="kicker">${esc(context.title)}</p><blockquote>${esc(context.text)}</blockquote>
 <textarea id="memoText" rows="6" placeholder="${tr('Add a thought or a question…', '写下判断、疑问或待验证的假设…')}" aria-label="${tr('Note', '笔记内容')}" maxlength="32000">${esc(text)}</textarea>
 <div class="dialogfoot">${id ? btn('delnote:' + id, tr('Delete', '删除'), 'Trash2', 'danger') : ''}<span class="spacer"></span>${btn('dismiss', tr('Cancel', '取消'), '', 'line') + btn('saveNote', tr('Save note', '保存笔记'), 'Check', 'primary')}</div>`
  );
  $('#memoText').focus();
}
function saveNote() {
  const value = $('#memoText').value.trim(),
    c = editContext;
  const id = editId || crypto.randomUUID(),
    prev = prefs.notes.find((x) => x.id === id);
  const note = cleanNote({
    id,
    text: value,
    section: c.section,
    ctx: c,
    saved: new Date().toISOString(),
    stamp: prev?.stamp || sourceStamp(c),
  });
  prefs.notes = [note, ...prefs.notes.filter((x) => x.id !== id)];
  save();
  dlg.close();
  editId = null;
  if (st.view === 'notes') renderMain(true);
  if (st.side === 'compare' && st.compare === 'note') renderSide();
  renderNav();
  if (!memoryOnly) toast(tr('Note and source saved.', '已保存笔记和原始位置。'));
}
function sourceWarning(n) {
  const c = n.ctx;
  if (c.kind === 'resource' && !shelfItem(c.asset))
    return tr('Open the original workspace to follow this link.', '请打开原资料库，再返回出处。');
  if (c.kind === 'code' && !Object.hasOwn(data.nb, c.ref[0]))
    return tr('Reopen the original code file to follow this link.', '请先重新打开原代码文件，再返回出处。');
  if (c.pdf && !Object.hasOwn(paper.info, c.pdf.id))
    return tr('Import the same PDF again to follow this link.', '请重新导入同一份 PDF，再返回出处。');
  if (n.stamp && sourceStamp(c) !== n.stamp)
    return tr('Source changed. Check this excerpt.', '来源版本已变，请核对摘录。');
  return '';
}
function noteList(list) {
  if (!list.length)
    return `<p class="empty">${tr('No notes yet. Select text and use the bookmark to save an excerpt.', '暂无笔记。选中原文后点书签即可摘录。')}</p>`;
  return list
    .map((n) => {
      const warning = sourceWarning(n);
      return `<article class="note"><div class="row"><button class="notelink" data-a="restore:${esc(n.id)}">${ic('Link2', 14)} ${esc(n.ctx.title)}</button><span class="spacer"></span>${ib('edit:' + n.id, tr('Edit note', '编辑笔记'), 'Pencil')}</div>
  ${warning ? `<small class="risk">${esc(warning)}</small>` : ''}
  <blockquote>${esc(n.ctx.text)}</blockquote>${n.text ? `<div class="notetext">${md(n.text)}</div>` : ''}
  <small>${esc(n.saved.slice(0, 10))}　${btn('restore:' + n.id, tr('Go to source', '返回出处'), 'ArrowUpRight', 'inline')}</small></article>`;
    })
    .join('');
}
function notesPage() {
  const flag = allSections.filter((k) => prefs.marks[k] === 'flag');
  return `<article class="sheet"><div class="row spread flow"><div class="kicker">${ic('NotebookPen')} ${tr('On this device', '本机保存')}</div>
 <div class="row flow">${btn('restoreNotes', tr('Import', '导入'), 'Upload', 'text') + btn('exportNotes', tr('Backup', '备份'), 'Download', 'line') + btn('exportMD', 'Markdown', 'FileText', 'line')}</div></div>
 <h1>${tr('My notes', '我的笔记')}</h1><p class="lead">${tr('Open a title to revisit its source. JSON backups include excerpts, notes and review marks. Keep the original PDFs and code files separately.', '点击标题可以返回原文。JSON 备份包含选区、笔记和审阅标记。请另行保存 PDF 和代码原件。')}</p>
 ${flag.length ? subhead(tr('Flagged', '待复核')) + `<div class="row flow">${flag.map((k) => keybutton(k)).join('')}</div>` : ''}
 ${subhead(tr('Excerpts and notes · ', '摘录与批注 · ') + prefs.notes.length)}${noteList(prefs.notes)}
 <p class="small muted">${tr('Notes are local to this browser and launch mode. Export a backup before switching. Review any private excerpts before sharing.', '笔记保存在当前浏览器和打开方式下。切换前请先备份。分享前请检查是否含有私密摘录。')}</p></article>`;
}
function exportNotes(asMarkdown = false) {
  // Escape arbitrary excerpts before opening them in external Markdown viewers.
  // 对摘录中的标记进行转义，以便在外部 Markdown 阅读器中查看。
  const quote = (s) => s.replace(/\r\n?/g, '\n').replace(/([\\`*_{}\[\]()#+.!|>~<\-])/g, '\\$1');
  const body = asMarkdown
    ? '# Vertex · ' +
      tr('Notes', '笔记') +
      '\n\n' +
      prefs.notes
        .map(
          (n) =>
            '## ' +
            quote(n.ctx.title).replace(/\n/g, ' ') +
            '\n\n> ' +
            quote(n.ctx.text).replace(/\n/g, '\n> ') +
            '\n\n' +
            quote(n.text) +
            '\n\n' +
            n.saved.slice(0, 10)
        )
        .join('\n\n') +
      '\n\n## ' +
      tr('Review marks', '审阅状态') +
      '\n' +
      allSections
        .filter((k) => prefs.marks[k])
        .map(
          (k) =>
            '- ' +
            chapters[k][0] +
            ' · ' +
            (prefs.marks[k] === 'yes' ? tr('Reviewed', '已审阅') : tr('Flagged', '存疑'))
        )
        .join('\n')
    : JSON.stringify({ version: 1, notes: prefs.notes, marks: prefs.marks });
  download(
    new Blob([body], { type: asMarkdown ? 'text/markdown;charset=utf-8' : 'application/json' }),
    'Vertex-Notes.' + (asMarkdown ? 'md' : 'json')
  );
}
async function loadNotes(file) {
  if (!file) return;
  try {
    if (file.size > 12 * 1024 * 1024) throw Error();
    const a = JSON.parse(await file.text());
    if (a.version !== 1 || !Array.isArray(a.notes) || a.notes.length > 2000) throw Error();
    const found = new Map(prefs.notes.map((n) => [n.id, n]));
    for (const record of a.notes) {
      const n = cleanNote(record);
      if (!found.has(n.id)) found.set(n.id, n);
    }
    if (found.size > 2000) throw Error();
    prefs.marks = { ...cleanMarks(a.marks), ...prefs.marks };
    prefs.notes = [...found.values()];
    save();
    render();
    if (!memoryOnly) toast(tr('Notes merged. Existing entries were kept.', '笔记已合并，原有条目已保留。'));
  } catch {
    toast(
      tr(
        'Choose a Vertex JSON backup with up to 2,000 notes and 12 MB.',
        '请选择 Vertex 导出的 JSON 备份，最多 2,000 条笔记、12 MB。'
      ),
      4500
    );
  }
}
function restoreNote(n) {
  const c = n.ctx;
  dlg.close();
  if (c.kind === 'resource')
    return shelfItem(c.asset) ? openAsset(contextAnchor(c)) : toast(sourceWarning(n));
  if (c.pdf) return goPaper(c.pdf.id, c.pdf.p, c.pdf);
  if (c.kind === 'run') return showRun(c.run, true);
  if (c.kind === 'code') {
    const [book, cell, start, end] = c.ref;
    if (!Object.hasOwn(data.nb, book)) return toast(sourceWarning(n), 4500);
    const target = data.nb[book].cells[cell - 1];
    if (!target || end > target.source.split('\n').length)
      return toast(
        tr('The cited line is missing. Check the original file.', '找不到引用的代码行，请核对原文件。'),
        4000
      );
    return showBook(book, cell, start, end);
  }
  openSection(c.section);
  if (c.focus) {
    restoreFocus(c.focus);
    renderMain();
    main.scrollTop = c.focus.top || 0;
  }
}
function finder() {
  const title = tr('Search Vertex', '搜索资料');
  modal(
    title,
    `<label class="find"><span>${ic('Search')}</span><input id="query" placeholder="${tr('Topics, runs, code, notes…', '概念、实验、代码、笔记…')}" aria-label="${title}"></label><div id="results"></div>`
  );
  searchAll('');
  $('#query').focus();
}
function searchAll(q) {
  q = q.trim().toLowerCase();
  const hits = [];
  function hit(action, icon, title, sub) {
    if (hits.length < 60)
      hits.push(
        btn(
          action,
          ic(icon) + `<span><b>${esc(title)}</b><small>${esc(plain(sub, 160))}</small></span>`,
          '',
          'searchhit'
        )
      );
  }
  for (const item of library.items) {
    const lower = item.parsed.text?.toLowerCase() || '';
    const offset = q ? lower.indexOf(q) : -1;
    if (item.path.toLowerCase().includes(q) || offset >= 0)
      hit(
        'libOpen:' + item.id,
        libraryIcon(item),
        item.path,
        offset < 0 ? shelfName() : item.parsed.text.slice(Math.max(0, offset - 35), offset + 100)
      );
  }
  for (const [k, v] of Object.entries(chapters)) {
    const core = [k, v[0], v[7], tips[k], ...Object.values(refs[k]).flatMap((r) => [r[0], r[5]])]
      .join(' ')
      .toLowerCase();
    if (core.includes(q)) hit('sec:' + k, v[1], v[0], v[7]);
  }
  if (q) {
    for (const x of data.runs) if (x.id === q) hit('showrun:' + x.id, 'FlaskConical', x.id, runInfo(x));
    for (const n of prefs.notes)
      if ([n.ctx.title, n.text, n.ctx.text].join(' ').toLowerCase().includes(q))
        hit('restore:' + n.id, 'NotebookPen', n.ctx.title, n.text || n.ctx.text);
    for (const [k, n] of Object.entries(data.nb)) {
      if (hits.length >= 60) break;
      if (n.name.toLowerCase().includes(q))
        hit('book:' + k + ':1', 'FileCode2', n.name, tr('Open source', '打开源文件'));
      for (let i = 0; i < n.cells.length && hits.length < 60; i++) {
        const c = n.cells[i],
          at = c.source.toLowerCase().indexOf(q);
        if (at < 0) continue;
        const line = c.source.slice(0, at).split('\n').length;
        hit(
          'goto:' + k + ':' + (i + 1) + ':' + line,
          'Code2',
          n.name + tr(' · Cell ', ' · 单元 ') + (i + 1) + tr(' · Line ', ' · 行 ') + line,
          c.source.slice(Math.max(at - 28, c.source.lastIndexOf('\n', at - 1) + 1), at + 100).split('\n')[0]
        );
      }
    }
    papers.forEach((t, i) => {
      if (t.toLowerCase().includes(q))
        hit('paper:' + (i + 1), 'BookOpen', t, tr('Guide · p. ', '讲义 · 第 ') + (i + 1) + tr('', ' 页'));
    });
    for (const x of data.runs)
      if (x.id !== q && [x.id, runInfo(x), x.cfg.mode].join(' ').toLowerCase().includes(q))
        hit('showrun:' + x.id, 'FlaskConical', x.id, runInfo(x));
  }
  $('#results').innerHTML =
    hits.join('') || `<p class="empty">${tr('No matches.', '没有找到相关内容。')}</p>`;
}
