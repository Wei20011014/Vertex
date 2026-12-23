'use strict';
// A workspace keeps the original bytes. Rendered HTML is never trusted or saved.
// 工作区保存原始文件。每次打开时重新生成预览。
function blankLibrary(title = '') {
  return { id: crypto.randomUUID(), title, items: [], links: [] };
}
let library = blankLibrary(),
  loadingLibrary = false,
  linkStart = null;
const cachedImages = new Map();
const shelfItem = (id) => library.items.find((r) => r.id === id);
const shelfName = () => library.title || tr('My files', '我的资料');
const shelfCurrent = () =>
  shelfItem(
    st.view === 'book'
      ? st.book.slice(5)
      : st.view === 'pdf'
        ? paper.current.slice(3)
        : st.view === 'resource'
          ? st.resource
          : ''
  );
const fileLabel = (item) => item.path.split('/').at(-1);
function libraryGroups() {
  return {
    document: [tr('Documents & math', '文档与公式'), 'Sigma'],
    pdf: [tr('Papers', '文献'), 'BookOpen'],
    code: [tr('Code & notebooks', '代码与笔记本'), 'FileCode2'],
    table: [tr('Tables', '数据表'), 'FileSpreadsheet'],
    text: [tr('Text & data', '文本与数据'), 'AlignLeft'],
    image: [tr('Images', '图片'), 'Shapes'],
  };
}
function libraryIcon(item) {
  return libraryGroups()[item.kind][1];
}
async function readProjectItem(input, path, id) {
  path = cleanPath(path);
  if (!assetKind(path) || confidentialName(path) || input.size > pdfLimit)
    throw Error(tr('Unsupported, private or too large', '文件格式不支持、涉及隐私或超出大小限制'));
  const bytes = await input.arrayBuffer();
  const file = new File([bytes], path.split('/').at(-1), { type: assetMime(path) });
  const parsed = await parseAsset(file, path);
  const item = {
    id: id || (await contentHash(bytes)),
    path,
    file,
    kind: parsed.kind,
    parsed,
  };
  if (item.kind === 'pdf') {
    if (!(await file.slice(0, 1024).text()).includes('%PDF-'))
      throw Error(tr('Invalid PDF', 'PDF 格式错误'));
    const k = 'doc' + item.id;
    const previous = paper.files.get(k);
    paper.files.set(k, file);
    try {
      item.pages = (await pdfDoc(k)).numPages;
    } finally {
      if (previous) paper.files.set(k, previous);
      else paper.files.delete(k);
    }
  } else if (item.kind !== 'image') {
    item.sensitive = looksSensitive(parsed.text || '');
    if (['xlsx', 'docx'].includes(parsed.format)) {
      item.sensitive ||= Object.entries(safeUnzip(bytes, { maxBytes: 64 * MiB })).some(
        ([name, bytes]) => /\.xml$/i.test(name) && looksSensitive(new TextDecoder().decode(bytes))
      );
    } else {
      const prefix = new Uint8Array(bytes, 0, Math.min(2, bytes.byteLength));
      const encoding =
        prefix[0] === 0xff && prefix[1] === 0xfe
          ? 'utf-16le'
          : prefix[0] === 0xfe && prefix[1] === 0xff
            ? 'utf-16be'
            : 'utf-8';
      item.sensitive ||= looksSensitive(new TextDecoder(encoding).decode(bytes));
    }
  }
  return item;
}
function registerShelfItem(item) {
  if (item.kind === 'pdf') {
    const key = 'doc' + item.id;
    paper.files.set(key, item.file);
    paper.info[key] = { name: fileLabel(item), pages: item.pages };
  }
  if (item.kind === 'code') {
    data.nb['local' + item.id] = {
      name: fileLabel(item),
      path: item.path,
      cells: item.parsed.cells,
      isPy: item.parsed.format !== 'ipynb',
      format: item.parsed.format,
    };
  }
}
function switchLibrary(next) {
  for (const url of cachedImages.values()) URL.revokeObjectURL(url);
  cachedImages.clear();
  for (const item of library.items) {
    if (item.kind === 'code') delete data.nb['local' + item.id];
    if (item.kind === 'pdf') {
      const key = 'doc' + item.id;
      paper.files.delete(key);
      if (!prefs.documents?.[key]) {
        delete paper.info[key];
        paper.docs
          .get(key)
          ?.then((doc) => doc.destroy())
          .catch(() => {});
        paper.docs.delete(key);
        readings.delete(key);
        for (const k of paper.index.keys()) if (k.startsWith(key + ':')) paper.index.delete(k);
      }
    }
  }
  if (!paper.info[paper.current]) paper.current = 'brief';
  linkStart = null;
  trail.length = 0;
  st.book = 'demo';
  st.cell = 1;
  st.source = null;
  st.resource = '';
  st.resourceLoc = '';
  revision = null;
  library = next;
  library.items.forEach(registerShelfItem);
  prefs.activeLibrary = library.id;
  closePop();
  Object.assign(st, { view: 'project', side: '', prevSide: '', mobile: false });
  render();
}
async function rememberLibrary() {
  const current = library;
  const record = {
    id: current.id,
    title: current.title,
    links: current.links,
    files: current.items.map(({ file, path, id }) => ({ file, path, id })),
  };
  try {
    await dbAccess('put', 'library-' + current.id, record);
    prefs.libraries = {
      ...prefs.libraries,
      [current.id]: { title: current.title, count: current.items.length },
    };
    prefs.activeLibrary = library.id;
    save();
    return !memoryOnly;
  } catch {
    toast(
      tr(
        'Local storage full or unavailable. Export before closing.',
        '本机存储空间不足或不可用，关闭前请导出。'
      ),
      7500
    );
  }
}
async function bootProject(id = prefs.activeLibrary) {
  if (!id || loadingLibrary || !Object.hasOwn(prefs.libraries || {}, id)) return;
  loadingLibrary = true;
  try {
    const saved = await dbAccess('get', 'library-' + id);
    if (!saved || saved.id !== id || saved.files.length > packCount) throw archiveError();
    const next = { id, title: saved.title, items: [], links: [] };
    for (const entry of saved.files) {
      const item = await readProjectItem(entry.file, entry.path);
      if (item.id !== entry.id) throw archiveError();
      next.items.push(item);
    }
    next.links = saved.links.map((l) => ({
      a: safeAnchor(next.items, l.a),
      b: safeAnchor(next.items, l.b),
    }));
    switchLibrary(next);
    save();
  } catch (e) {
    toast(tr('Could not reopen workspace. ', '无法重新打开资料库。') + e.message, 6000);
  } finally {
    loadingLibrary = false;
  }
}
function distinctPath(path, items) {
  const exists = (p) => items.some((i) => i.path === p);
  if (!exists(path)) return path;
  let i = 2,
    next;
  do next = path.replace(/(\.[^.]+)$/, ' (' + i++ + ')$1');
  while (exists(next));
  return cleanPath(next);
}
async function includePaper(blob, name, id) {
  if (shelfItem(id.slice(3)) || loadingLibrary) return;
  const path =
    String(name)
      .split(/[\\/]/)
      .at(-1)
      .replace(/[\x00-\x1f<>:"|?*]/g, '_')
      .replace(/\.pdf$/i, '') + '.pdf';
  if (
    library.items.length >= packCount ||
    library.items.reduce((s, i) => s + i.file.size, blob.size) > packLimit
  ) {
    toast(tr('Opened in Reader only. Workspace is full.', '资料库已满，只在阅读器打开。'));
    return;
  }
  const file = new File([await blob.arrayBuffer()], path, { type: 'application/pdf' });
  const item = {
    id: id.slice(3),
    path: distinctPath(path, library.items),
    kind: 'pdf',
    file,
    parsed: await parseAsset(file, path),
    pages: paper.info[id].pages,
  };
  library.items.push(item);
  await rememberLibrary();
}
async function droppedFiles(entries, fallback) {
  if (!entries.length || entries.some((e) => !e)) return fallback;
  const files = [];
  async function visit(entry, prefix = '') {
    if (files.length > 2048 || prefix.length > 500) throw archiveError();
    if (entry.isFile) {
      const file = await new Promise((ok, no) => entry.file(ok, no));
      files.push({ file, path: prefix + file.name });
    } else if (entry.isDirectory && !ignorePath(entry.name)) {
      const reader = entry.createReader();
      for (;;) {
        const group = await new Promise((ok, no) => reader.readEntries(ok, no));
        if (!group.length) break;
        for (const part of group) await visit(part, prefix + entry.name + '/');
      }
    }
  }
  for (const entry of entries) await visit(entry);
  return files;
}
const ignorePath = (p) =>
  /(^|\/)(?:__MACOSX|node_modules|\.git|\.venv|__pycache__|\.DS_Store|\.ipynb_checkpoints|\.idea|\.vscode|Thumbs\.db)($|\/)/i.test(
    p
  );
async function importFiles(input, openSingle = true) {
  if (!input.length) return;
  if (loadingLibrary) return toast(tr('Please wait for the current import.', '请等本次导入完成。'));
  loadingLibrary = true;
  const sources = Array.from(input, (f) =>
    f.file ? f : { file: f, path: f.webkitRelativePath || f.name }
  );
  const issues = [];
  const status = tr('Reading locally', '正在本机读取');
  modal(
    status,
    '<progress id="fileProgress" max="' + sources.length + '"></progress><p id="fileStatus"></p>'
  );
  const bar = $('#fileProgress');
  const active = () => bar.isConnected && dlg.open;
  try {
    if (sources.some((s) => /\.vertex$/i.test(s.path))) {
      if (sources.length !== 1)
        throw Error(tr('Open one Vertex package at a time.', '请单独打开一个 Vertex 分享包。'));
      const project = await readBundle(sources[0].file);
      if (!active()) return;
      const next = { ...blankLibrary(project.title), items: project.items, links: project.links };
      const notes = project.notes.filter(
        (n) =>
          !prefs.notes.some(
            (r) =>
              r.id === n.id &&
              r.text === n.text &&
              r.saved === n.saved &&
              assetKey(r.ctx) === assetKey(n.ctx)
          )
      );
      const known = new Set(prefs.notes.map((n) => n.id));
      for (const n of notes) {
        if (known.has(n.id)) n.id = crypto.randomUUID();
        known.add(n.id);
      }
      prefs.notes = [...notes, ...prefs.notes];
      dlg.close();
      switchLibrary(next);
      if (await rememberLibrary()) toast(tr('Opened a separate workspace.', '已在独立资料库打开。'));
      return;
    }
    const items = [...library.items],
      before = items.length;
    let bytes = items.reduce((s, i) => s + i.file.size, 0),
      packed = 0;
    async function add(file, path, expand) {
      if (!active() || ignorePath(path)) return;
      try {
        path = cleanPath(path);
        if (confidentialName(path)) throw Error(tr('Private file skipped', '跳过敏感文件'));
        if (expand && /\.zip$/i.test(path)) {
          if ((packed += file.size) > packLimit) throw archiveError();
          const raw = safeUnzip(await file.arrayBuffer());
          for (const [name, content] of Object.entries(raw)) {
            if (!active()) return;
            await add(
              new File([content], name.split('/').at(-1), { type: assetMime(name) }),
              path.replace(/\.zip$/i, '') + '/' + name,
              false
            );
          }
          return;
        }
        if (!assetKind(path)) throw Error(tr('Unsupported format', '不支持此格式'));
        if (bytes + file.size > packLimit || items.length >= packCount)
          throw Error(tr('Workspace limit (300 files, 200 MB)', '达到资料库上限（300 个文件、200 MB）'));
        const item = await readProjectItem(file, distinctPath(path, items));
        if (items.some((r) => r.id === item.id)) throw Error(tr('Duplicate content', '文件内容重复'));
        if (item.path !== path) issues.push([path, tr('Renamed to ', '已重命名为 ') + item.path]);
        if (item.sensitive)
          issues.push([path, tr('Possible credentials. Sharing disabled.', '可能包含凭据，已禁止打包。')]);
        items.push(item);
        bytes += item.file.size;
      } catch (e) {
        issues.push([path, e.message]);
      }
    }
    for (const { file, path } of sources) {
      if (!active()) return;
      $('#fileStatus').textContent = path;
      await add(file, path, true);
      bar.value++;
    }
    if (!active()) return;
    dlg.close();
    const added = items.slice(before);
    if (added.length) {
      if (!before && !library.title) {
        const first = sources[0].path;
        library.title = plain(
          first.includes('/') ? first.split('/')[0] : first.replace(/\.[^.]+$/, ''),
          100
        );
      }
      library.items = items;
      added.forEach(registerShelfItem);
      for (const item of added)
        for (const path of item.parsed.references || [])
          if (!relatedItem(item, path))
            issues.push([item.path, tr('Missing attachment · ', '附件缺失 · ') + path]);
      if (added.length === 1 && openSingle && sources.length === 1 && !/\.zip$/i.test(sources[0].path))
        openAsset({ id: added[0].id });
      else goView('project');
      await rememberLibrary();
    }
    if (issues.length)
      modal(
        tr('Import report', '导入结果'),
        `<p>${tr('Added', '新增')} ${added.length} · ${tr('Notices', '提示')} ${issues.length}</p><div class="lib-issues">${issues
          .slice(0, 100)
          .map(([p, m]) => `<p><b>${esc(p)}</b> · ${esc(m)}</p>`)
          .join('')}</div>`
      );
  } catch (e) {
    if (active() || !dlg.open) modal(tr('Import failed', '导入失败'), '<p>' + esc(e.message) + '</p>');
  } finally {
    loadingLibrary = false;
  }
}
function relatedItem(item, relative, items = library.items) {
  if (!relative || /^[a-z][\w+.-]*:|^[/\\]/i.test(relative)) return;
  const parts = item.path.split('/').slice(0, -1);
  for (const s of relative.split('/')) {
    if (!s || s === '.') continue;
    if (s === '..') {
      if (!parts.length) return;
      parts.pop();
    } else parts.push(s);
  }
  return items.find((i) => i.path === parts.join('/').normalize('NFC'));
}
function resolveAssetImage(item, relative) {
  const target = relative ? relatedItem(item, relative) : item;
  if (target?.kind !== 'image') return '';
  if (!cachedImages.has(target.id)) cachedImages.set(target.id, URL.createObjectURL(target.file));
  return cachedImages.get(target.id);
}
