'use strict';
const readings = new Map();
const paper = {
  current: 'brief',
  info: {
    brief: {
      get name() {
        return tr('Simple harmonic motion', '简谐运动');
      },
      pages: 3,
    },
  },
  files: new Map(),
  docs: new Map(),
  index: new Map(),
  zoom: 1,
  flow: false,
  box: false,
  sidepage: 1,
  turn: 0,
  sel: null,
  search: '',
  latestText: '',
};
const toBytes = (s) => Uint8Array.from(atob(s), (x) => x.charCodeAt(0));
const readScript = (url) =>
  new Promise((res, rej) => {
    const s = D.createElement('script');
    s.onload = res;
    s.onerror = () =>
      rej(
        Error(
          tr('Missing assets. Keep the Vertex folder intact.', '资料缺失，请保留完整的 Vertex 文件夹。')
        )
      );
    s.src = url;
    D.head.append(s);
  });
let pdfAPI, briefLoading;
async function pdfLib() {
  if (!pdfAPI)
    pdfAPI = (async () => {
      await readScript('assets/pdf-pack.js');
      const url = (s) => URL.createObjectURL(new Blob([s], { type: 'text/javascript' }));
      const lib = await import(url(PDF_PACK.main));
      PDF_PACK.main = '';
      lib.GlobalWorkerOptions.workerSrc = url(PDF_PACK.worker);
      PDF_PACK.worker = '';
      return lib;
    })();
  return pdfAPI;
}
class PdfResources {
  async fetch({ kind, filename }) {
    const bytes = PDF_PACK[kind === 'cMapUrl' ? 'cmaps' : 'standard_fonts'][filename];
    if (!bytes) throw Error(tr('Missing font or encoding ', '缺少字体或编码 ') + filename);
    return toBytes(bytes);
  }
}
function dbAccess(mode, key, val) {
  if (mode === 'delete') {
    readings.delete(key);
    for (const k of paper.index.keys()) if (k.startsWith(key + ':')) paper.index.delete(k);
    if (bridge.context?.pdf?.id === key && !bridge.busy) {
      bridge.context = null;
      bridge.draft = '';
      bridge.messages = [];
    }
  }
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('vertex-public-papers-v1', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('docs');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction('docs', mode === 'get' ? 'readonly' : 'readwrite'),
        os = tx.objectStore('docs');
      const q = mode === 'get' ? os.get(key) : mode === 'put' ? os.put(val, key) : os.delete(key);
      tx.oncomplete = () => {
        resolve(q.result);
        db.close();
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}
for (const [id, meta] of Object.entries(prefs.documents || {})) {
  if (
    /^doc[0-9a-f]{64}$/.test(id) &&
    Number.isSafeInteger(meta?.pages) &&
    meta.pages > 0 &&
    typeof meta.name === 'string'
  )
    paper.info[id] = meta;
}
paper.current = Object.hasOwn(paper.info, prefs.doc) ? prefs.doc : 'brief';
const pageNow = () =>
  clamp(Math.round(+prefs.docPages[paper.current] || 1), 1, paper.info[paper.current].pages);
async function getBytes(k) {
  if (k === 'brief') {
    await (briefLoading ||= readScript('assets/report.js'));
    return toBytes(BRIEF);
  }
  const file = paper.files.get(k) || (await dbAccess('get', k));
  if (!file) throw Error(tr('Please import this PDF again.', '找不到这份 PDF，请重新导入。'));
  return new Uint8Array(await file.arrayBuffer());
}
async function pdfDoc(k) {
  if (!paper.docs.has(k))
    paper.docs.set(
      k,
      (async () => {
        const [lib, bytes] = await Promise.all([pdfLib(), getBytes(k)]);
        const task = lib.getDocument({
          data: bytes,
          enableXfa: false,
          useWorkerFetch: false,
          useWasm: false,
          isEvalSupported: false,
          BinaryDataFactory: PdfResources,
          stopAtErrors: false,
        });
        return new Promise((resolve, reject) => {
          task.onPassword = () => {
            reject(
              Error(
                tr(
                  'This PDF is password protected. Import an unlocked copy.',
                  '文件已加密，请导入解锁副本。'
                )
              )
            );
            task.destroy().catch(() => {});
          };
          task.promise.then(resolve, reject);
        });
      })().catch((e) => {
        paper.docs.delete(k);
        throw e;
      })
    );
  return paper.docs.get(k);
}
async function pageText(id, n) {
  const key = id + ':' + n;
  if (paper.index.has(key)) return paper.index.get(key);
  const pdf = await pdfDoc(id),
    page = await pdf.getPage(n),
    text = await page.getTextContent();
  let plainText = '';
  for (const a of text.items) if (a.str !== undefined) plainText += a.str + (a.hasEOL ? '\n' : ' ');
  plainText = plainText.replace(/(?<=[\u3400-\u9FFF]) +(?=[\u3400-\u9FFF])/g, '').trim();
  if (paper.info[id]) paper.index.set(key, plainText);
  return plainText;
}
async function indexRange(id, n) {
  const count = paper.info[id].pages,
    small = count <= 24;
  const start = small ? 1 : Math.max(1, n - 4),
    end = small ? count : Math.min(count, n + 5);
  let countText = 0;
  for (let a = start; a <= end; a++) {
    let text = await pageText(id, a);
    if (text) countText++;
  }
  return { start, end, countText };
}
// Track actual pages sent separately from the PDF's contents and respect the excerpt limit.
function pdfExcerpt(id, n, range, query = '') {
  const key = rawChar(query).slice(0, 20),
    pages = [];
  for (let i = range.start; i <= range.end; i++) {
    const txt = paper.index.get(id + ':' + i) || '';
    if (!txt) continue;
    const match = !!key && rawChar(txt).includes(key);
    pages.push({ i, txt, priority: i === n ? -100 : Math.abs(i - n) - (match ? 30 : 0) });
  }
  let text = '',
    numbers = [],
    part = pages.length !== range.end - range.start + 1;
  for (const { i, txt } of pages.sort((a, b) => a.priority - b.priority)) {
    const header = `\n[PDF ${tr('page ', '第 ')}${i}${tr('', ' 页')}]\n`;
    const available = 24500 - text.length - header.length;
    if (available <= 0) {
      part = true;
      break;
    }
    numbers.push(i);
    text += header + txt.slice(0, available);
    if (txt.length > available) {
      part = true;
      break;
    }
  }
  return { text, numbers: numbers.sort((a, b) => a - b), part };
}
async function pdfContext(id, n, query = '') {
  const range = await indexRange(id, n),
    excerpt = pdfExcerpt(id, n, range, query);
  const rec = readings.get(id);
  const intro = rec?.numbers.includes(n)
    ? tr('Previous summary for context', '本次预读摘要（只作参考）') +
      '\n' +
      rec.summary.slice(0, 1500) +
      '\n'
    : '';
  return intro + excerpt.text;
}
function pageSelect(id, p, compact) {
  return `<div class="pagepick">${ib(compact ? 'sidepage:-1' : 'page:-1', tr('Previous page', '上一页'), 'ChevronLeft')}
 <input aria-label="${tr('Page number', '页码')}" type="number" min="1" max="${paper.info[id].pages}" value="${p}" data-set="${compact ? 'sidePage' : 'pdfPage'}"> <span>/ ${paper.info[id].pages}</span>
 ${ib(compact ? 'sidepage:1' : 'page:1', tr('Next page', '下一页'), 'ChevronRight')}</div>`;
}
function paperShell(compact = false) {
  const id = compact ? 'brief' : paper.current,
    p = compact ? paper.sidepage : pageNow();
  const zoom =
    ib('zoom:-1', tr('Zoom out', '缩小'), 'Minus') +
    btn('fit', paper.zoom === 1 ? tr('Fit', '适宽') : Math.round(paper.zoom * 100) + '%', '', 'quiet') +
    ib('zoom:1', tr('Zoom in', '放大'), 'Plus');
  const tools =
    btn(
      'box',
      tr('Box', '框选'),
      'SquareDashedMousePointer',
      paper.box ? 'on' : 'quiet',
      tr('Select a region', '框选区域')
    ) +
    btn(
      'flow',
      paper.flow ? tr('Original', '原版') : tr('Reflow', '重排'),
      'AlignLeft',
      paper.flow ? 'on' : 'quiet'
    ) +
    ib('findpdf', tr('Find in PDF', '查找原文'), 'Search') +
    ib('downloadPDF', tr('Save PDF', '另存 PDF'), 'Download');
  return `<section class="pdfpane ${compact ? 'compact' : ''}" data-pdf="${esc(id)}" data-p="${p}">
 <div class="paperbar">
 ${
   compact
     ? ''
     : sel(
         'pdfdoc',
         tr('Document', '当前文献'),
         Object.entries(paper.info).map(([k, v]) => [k, v.name]),
         id,
         'docsel'
       )
 }
 ${pageSelect(id, p, compact)}
 <div class="row pdfacts">${compact ? btn('expandpaper', tr('Open PDF', '读原文'), 'Maximize2', 'text') : zoom + '<span class="sep"></span>' + tools}</div>
 </div>
 <div class="pdfstage" data-scope="pdf"><div class="paperWait">${tr('Rendering page ' + p + '…', '正在排版第 ' + p + ' 页…')}</div></div>
 <div class="paperfoot"><span class="pdfready">${tr('Reading text…', '读取文本中…')}</span><span class="spacer"></span>${id === 'brief' ? btn('sec:' + byPage(p), chapters[byPage(p)][0], 'ArrowUpRight', 'inline') : btn('removePDF', tr('Remove', '移除文献'), 'Trash2', 'text')}</div></section>`;
}
function paperFooter(id, p, result) {
  const rec = readings.get(id);
  if (rec?.numbers.includes(p))
    return btn(
      'digest',
      tr('Summary', '预读摘要') + ' · ' + rec.start + '–' + rec.end,
      'Sparkles',
      'inline'
    );
  if (!result.countText) return tr('No text layer', '未检测到文本层');
  return (
    tr(`Indexed pp. ${result.start}–${result.end}`, `文本索引 ${result.start}–${result.end} 页`) +
    (id !== 'brief' && bridge.ready ? btn('readNow', tr('Summarize', '预读'), 'Sparkles', 'text') : '')
  );
}
async function paintPDF(host) {
  const p = +host.dataset.p,
    id = host.dataset.pdf,
    stage = $('.pdfstage', host),
    token = String(++paper.turn);
  host.dataset.token = token;
  const still = () => host.isConnected && host.dataset.token === token;
  try {
    const lib = await pdfLib(),
      pdf = await pdfDoc(id),
      page = await pdf.getPage(p),
      compact = host.classList.contains('compact');
    if (!still()) return;
    const view = page.getViewport({ scale: 1 }),
      target = Math.max(
        216,
        Math.min(stage.clientWidth - 34, compact ? 860 : 980) * (compact ? 1 : paper.zoom)
      ),
      scale = target / view.width;
    const vp = page.getViewport({ scale }),
      pixel = Math.min(2.35, Math.max(1.6, devicePixelRatio), Math.sqrt(10000000 / (vp.width * vp.height)));
    let mount = D.createElement('div');
    mount.className = 'pageMount';
    if (!compact && paper.flow) {
      const content = await pageText(id, p);
      mount.classList.add('reflow');
      mount.style.fontSize = clamp(16 * paper.zoom, 13, 28) + 'px';
      mount.textContent =
        content ||
        tr('No text layer on this page. Switch to the original view.', '本页未检测到文本层，请切回原版。');
    } else {
      mount.style.cssText = `width:${vp.width}px;height:${vp.height}px;--total-scale-factor:${scale * vp.userUnit};`;
      const canvas = D.createElement('canvas'),
        layer = D.createElement('div');
      layer.className = 'textLayer';
      canvas.width = Math.max(1, Math.floor(vp.width * pixel));
      canvas.height = Math.max(1, Math.floor(vp.height * pixel));
      mount.append(canvas, layer);
      const c = canvas.getContext('2d', { alpha: false });
      await page.render({ canvasContext: c, viewport: vp, transform: [pixel, 0, 0, pixel, 0, 0] }).promise;
      if (!still()) return;
      stage.replaceChildren(mount);
      const text = new lib.TextLayer({
        textContentSource: await page.getTextContent(),
        container: layer,
        viewport: vp,
      });
      await text.render();
    }
    if (!still()) return;
    if (!mount.isConnected) stage.replaceChildren(mount);
    stage.classList.toggle('boxmode', paper.box && !compact && !paper.flow);
    if (paper.sel?.id === id && paper.sel.p === p) markInPdf(mount, paper.sel);
    if (Number(host.dataset.scroll) > 0) stage.scrollTop = Number(host.dataset.scroll);
    else if (paper.sel?.id === id && paper.sel.p === p && paper.sel.rects?.length) {
      stage.scrollTop = Math.max(0, paper.sel.rects[0][1] * mount.offsetHeight - stage.clientHeight * 0.3);
    }
    const result = await indexRange(id, p);
    if (still()) $('.pdfready', host).innerHTML = paperFooter(id, p, result);
  } catch (e) {
    if (still()) {
      stage.innerHTML = `<div class="paperWait">${esc(e.message)}<br>${btn('import', tr('Choose PDF', '重新选择 PDF'), 'FileUp', 'line')}</div>`;
      $('.pdfready', host).textContent = tr('Could not open PDF', '无法打开');
    }
    console.warn(e);
  }
}
function watchPaper(host) {
  if (host._observer) return;
  let last = 0,
    t;
  const observer = new ResizeObserver(() => {
    if (!host.isConnected) return observer.disconnect();
    const w = host.clientWidth;
    if (!w || Math.abs(last - w) < 2) return;
    const initial = last === 0;
    last = w;
    clearTimeout(t);
    t = setTimeout(() => {
      if (host.isConnected) {
        if (!initial) host.dataset.scroll = $('.pdfstage', host).scrollTop;
        paintPDF(host);
      }
    }, 95);
  });
  host._observer = observer;
  observer.observe(host);
}
function markInPdf(mount, sel) {
  $$('.rectMark', mount).forEach((el) => el.remove());
  if (sel.rects && !mount.classList.contains('reflow')) {
    for (const [x, y, w, h] of sel.rects) {
      const a = D.createElement('i');
      a.className = 'rectMark';
      a.style.cssText = `left:${x * 100}%;top:${y * 100}%;width:${w * 100}%;height:${h * 100}%`;
      mount.append(a);
    }
  } else if (sel.text) {
    const needle = rawChar(sel.text),
      nodes = $$('.textLayer span', mount);
    const hit = nodes.find((s) => rawChar(s.textContent).includes(needle) && needle.length);
    if (hit) hit.classList.add('found');
  }
}
function rectsOnPage(rects, m) {
  const w = m.getBoundingClientRect();
  return [...rects]
    .filter((r) => r.width > 0 && r.height > 0)
    .slice(0, 65)
    .map((r) => [
      clamp((r.left - w.left) / w.width, 0, 1),
      clamp((r.top - w.top) / w.height, 0, 1),
      Math.min(1, r.width / w.width),
      Math.min(1, r.height / w.height),
    ]);
}
function boxStart(e) {
  const m = e.target.closest('.boxmode .pageMount');
  if (!m || e.button !== 0) return false;
  e.preventDefault();
  closePop();
  getSelection().removeAllRanges();
  const p = m.getBoundingClientRect(),
    host = m.closest('.pdfpane'),
    x = e.clientX,
    y = e.clientY;
  const shape = D.createElement('div');
  shape.className = 'boxshape';
  m.append(shape);
  m.setPointerCapture(e.pointerId);
  const move = (v) => {
    let a = clamp(v.clientX, p.left, p.right),
      b = clamp(v.clientY, p.top, p.bottom);
    shape.style.cssText = `left:${Math.min(x, a) - p.left}px;top:${Math.min(y, b) - p.top}px;width:${Math.abs(x - a)}px;height:${Math.abs(y - b)}px`;
  };
  const finish = (v) => {
    m.onpointermove = m.onpointerup = m.onpointercancel = null;
    const r = shape.getBoundingClientRect();
    shape.remove();
    if (v.type === 'pointercancel' || r.width < 5 || r.height < 5) return;
    const words = [];
    for (const s of $$('.textLayer span', m)) {
      let a = s.getBoundingClientRect();
      if (
        a.bottom <= r.top ||
        a.right <= r.left ||
        a.left >= r.right ||
        a.top >= r.bottom ||
        !s.textContent
      )
        continue;
      const node = s.firstChild;
      if (!node || node.nodeType !== 3) continue;
      const range = D.createRange();
      let str = '';
      for (let j = 0; j < node.length; j++) {
        range.setStart(node, j);
        range.setEnd(node, j + 1);
        let rc = range.getBoundingClientRect();
        if (
          (rc.left + rc.right) / 2 >= r.left &&
          (rc.left + rc.right) / 2 <= r.right &&
          (rc.top + rc.bottom) / 2 >= r.top &&
          (rc.top + rc.bottom) / 2 <= r.bottom
        )
          str += node.data[j];
      }
      if (str.trim()) words.push(str);
    }
    const sel = {
      id: host.dataset.pdf,
      p: +host.dataset.p,
      rects: rectsOnPage([r], m),
      text: plain(words.join(' '), 3500),
    };
    markInPdf(m, sel);
    paper.sel = sel;
    if (!sel.text)
      toast(
        tr(
          'No selectable text here. You can bookmark the region or type a question.',
          '框内没有可读取的文字，可摘录区域或补充问题。'
        )
      );
    showSelection(
      contextFor(m, sel.text || tr('Selected area without text', '所框区域（未识别文字）'), sel),
      r
    );
  };
  m.onpointermove = move;
  m.onpointerup = finish;
  m.onpointercancel = finish;
  return true;
}
function importBox() {
  const prompt = tr('Public HTTPS link to a PDF', '公开 PDF 的 HTTPS 直链');
  const policy = tr(
    'This browser stores your PDF. Vertex indexes all pages in documents up to 24 pages, or up to 10 pages around the current page in longer documents.',
    'PDF 保存在当前浏览器。24 页以内索引全文，长文索引当前页前后最多 10 页。'
  );
  const optin = bridge.ready
    ? tr(
        'Summaries send up to 24,500 characters of this text to Codex, starting with the selected page.',
        '勾选预读后把这个范围内最多 24,500 字符的正文发给 Codex，优先使用当前页。'
      )
    : tr(
        'Text indexing runs locally. Summaries require the launcher and Codex CLI.',
        '文字索引在本机生成。实时预读需要启动器和 Codex CLI。'
      );
  modal(
    tr('Open a document', '打开文献'),
    `<label class="filepick" for="pdfFile">${ic('FileUp', 28)}<b>${tr('Choose a local PDF', '选择本机 PDF')}</b><span>${tr('Or drop it onto the workspace', '也可以直接拖放到工作台')}</span></label>
 <div class="row"><input id="url" aria-label="${prompt}" placeholder="${prompt}">${btn('loadURL', tr('Open', '读取'), '', 'primary')}</div>
 <div class="row pdfopts"><label for="startP">${tr('Start on page', '起始 PDF 页')}</label><input id="startP" type="number" value="1" min="1"></div>
 ${bridge.ready ? '<label class="readcheck"><input type="checkbox" id="preRead">' + tr('Ask Codex for a summary before opening', '打开前让 Codex 预读并整理摘要') + '</label>' : ''}
 <p class="small muted">${policy} ${optin}</p><div id="importStatus" role="status"></div>`
  );
}
const pdfLimit = 120 * 1024 * 1024;
function largePDF() {
  return Error(tr('PDFs must be at most 120 MB.', '单份 PDF 上限为 120 MB。'));
}
async function pdfBlob(res) {
  if (Number(res.headers.get('Content-Length')) > pdfLimit) throw largePDF();
  const reader = res.body.getReader(),
    blocks = [];
  let size = 0;
  while (true) {
    const next = await reader.read();
    if (next.done) break;
    size += next.value.byteLength;
    if (size > pdfLimit) {
      await reader.cancel();
      throw largePDF();
    }
    blocks.push(next.value);
  }
  return new Blob(blocks, { type: 'application/pdf' });
}
async function loadURL() {
  const status = $('#importStatus');
  if (!status || status.dataset.loading) return;
  status.dataset.loading = '1';
  try {
    let u;
    try {
      u = new URL($('#url').value.trim());
    } catch {}
    if (
      !u ||
      u.protocol !== 'https:' ||
      u.port ||
      u.username ||
      u.password ||
      !u.hostname.includes('.') ||
      /^[\d.]+$|\.(?:localhost|local|internal)$/i.test(u.hostname)
    ) {
      throw Error(tr('Use a public HTTPS link directly to a PDF.', '请提供公开 PDF 的 HTTPS 直链。'));
    }
    u.hash = '';
    status.textContent = tr('Downloading…', '下载中…');
    let res;
    if (bridge.active) res = await apiCall('pdf', { url: u.href }, true);
    else {
      try {
        res = await fetch(u, {
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          redirect: 'error',
          signal: AbortSignal.timeout(30000),
        });
      } catch {
        throw Error(
          tr(
            'The browser could not open this link. Try the launcher or import a local PDF.',
            '浏览器无法直读链接。可用启动器打开，或下载 PDF 后拖入。'
          )
        );
      }
    }
    if (!res.ok)
      throw Error(
        tr(
          'Check the link and its permissions, or choose a local PDF.',
          '无法读取该链接，请检查访问权限或选择本机文件。'
        )
      );
    const blob = await pdfBlob(res);
    let name = u.pathname.split('/').pop() || tr('Document.pdf', '网络文献.pdf');
    try {
      name = decodeURIComponent(name);
    } catch {}
    if (status.isConnected && dlg.open) await importPdf(blob, name);
  } catch (e) {
    status.textContent = e.message;
  } finally {
    delete status.dataset.loading;
  }
}
let importJob = 0;
async function importPdf(blob, name) {
  if (!blob) return;
  const job = ++importJob,
    status = dlg.open ? $('#importStatus') : null;
  const requestedPage = status ? Math.trunc(Number($('#startP')?.value) || 1) : 1;
  const preread = status && $('#preRead')?.checked && bridge.ready;
  const active = () => job === importJob && (!status || (status.isConnected && dlg.open));
  let id;
  try {
    if (blob.size > pdfLimit) throw largePDF();
    if (!(await blob.slice(0, 1024).text()).includes('%PDF-'))
      throw Error(
        tr('No PDF found. Choose a PDF file or use a direct link.', '没有读到 PDF。请提供直链或本机 PDF。')
      );
    const hash = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
    if (!active()) return;
    id = 'doc' + Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('');
    paper.files.set(id, blob);
    const doc = await pdfDoc(id);
    if (!active()) {
      if (!paper.info[id]) paper.files.delete(id);
      return;
    }
    const start = clamp(requestedPage, 1, doc.numPages);
    const info = {
      name: plain(name || blob.name || tr('Untitled document', '未命名文献'), 150),
      pages: doc.numPages,
    };
    paper.info[id] = info;
    if (preread) {
      status.textContent = tr('Preparing the summary before opening…', '正在预读正文，完成后自动打开…');
      try {
        await digest(id, start, active);
      } catch (e) {
        toast(e.message, 5500);
      }
    }
    if (!active()) return;
    try {
      await dbAccess('put', id, blob);
      (prefs.documents ||= {})[id] = info;
    } catch {
      toast(
        tr(
          'Storage unavailable. Please reimport this PDF after closing the page.',
          '浏览器存储受限，本次可阅读，关闭后需重新导入。'
        )
      );
    }
    if (!active()) return;
    if (dlg.open) dlg.close();
    await includePaper(blob,info.name,id);
    goPaper(id, start);
  } catch (e) {
    if (id && !paper.info[id]) paper.files.delete(id);
    if (!active()) return;
    if (status) status.textContent = e.message;
    else toast(e.message, 5000);
  }
}
async function digest(id, p, active = () => true) {
  const range = await indexRange(id, p);
  if (!active()) return;
  const excerpt = pdfExcerpt(id, p, range);
  if (!excerpt.numbers.length)
    throw Error(tr('No readable text in this range.', '未找到可读文字，无法预读。'));
  const instructions = tr(
    'Summarize this PDF excerpt in English in under 150 words. Include key points, definitions and open questions. Cite the supplied page numbers and limit claims to the quoted text.',
    '预读下列 PDF 文字，可能是节选。用中文列出关键论点、必要定义和需要核实的问题。300 字内，分条注明实际读到的 PDF 页号。只根据已给出的内容回答。'
  );
  const res = await apiCall('ask', { prompt: instructions + '\n' + excerpt.text });
  const { numbers, part } = excerpt;
  const record = { start: numbers[0], end: numbers.at(-1), numbers, summary: res.text, part };
  if (active()) readings.set(id, record);
  return record;
}
function showDigest() {
  const a = readings.get(paper.current);
  if (!a) return;
  const pages = a.part ? a.numbers.join(', ') : a.start + '–' + a.end;
  const cap =
    tr('PDF pages ' + pages, 'PDF 第 ' + pages + ' 页') +
    (a.part ? tr(' · Partial text', ' · 部分文本') : '');
  modal(
    tr('Summary', '预读摘要'),
    `<p class="small muted">Codex · ${cap}</p><div class="notetext">${md(a.summary)}</div>`
  );
}
async function liveRead() {
  if (
    !confirm(
      tr(
        'Send up to 24,500 characters from this document to Codex for a summary?',
        '将当前文献已索引范围内的正文（最多 24,500 字符）发送给 Codex 预读？'
      )
    )
  )
    return;
  const id = paper.current,
    p = pageNow();
  toast(tr('Preparing summary…', '正在预读正文…'));
  await digest(id, p);
  if (id === paper.current && st.view === 'pdf' && pageNow() === p) {
    if (!dlg.open) showDigest();
    const ready = $('.pdfready', main);
    if (ready) ready.innerHTML = paperFooter(id, p, { countText: true, start: p, end: p });
  }
}
function goPaper(id, p = 1, sel = null, remember = true) {
  if (!Object.hasOwn(paper.info, id))
    return toast(
      tr(
        'Please import the same PDF again, then return to the source.',
        '请重新导入相同的 PDF，再点返回出处。'
      ),
      4000
    );
  if (remember) pushTrail();
  closePop();
  paper.current = prefs.doc = id;
  prefs.docPages[id] = clamp(+p || 1, 1, paper.info[id].pages);
  paper.sel = sel;
  st.view = 'pdf';
  st.side = '';
  st.prevSide = '';
  st.mobile = false;
  paper.flow = false;
  paper.box = false;
  paper.zoom = 1;
  save();
  render();
}
function pdfFlip(p, compact = false) {
  const id = compact ? 'brief' : paper.current;
  p = clamp(Math.round(+p || 1), 1, paper.info[id].pages);
  closePop();
  paper.sel = null;
  if (compact) {
    paper.sidepage = p;
    renderSide();
  } else {
    prefs.docPages[id] = p;
    save();
    renderMain();
    renderNav();
    if (st.side === 'compare') {
      if (id !== 'brief' && !prefs.links?.[id + ':' + p]) closeSide();
      else compare(st.compare);
    }
  }
}
async function findPaper() {
  modal(
    tr('Find in PDF', '查找文献'),
    `<label class="find">${ic('Search')}<input id="pdfSearch" placeholder="${tr('Type a phrase and press Enter', '输入原文关键词，按 Enter 查找')}" aria-label="${tr('Search document', '文献搜索')}"></label><div id="results"></div>`
  );
  $('#pdfSearch').focus();
}
async function runPdfSearch() {
  const input = $('#pdfSearch'),
    res = $('#results'),
    id = paper.current,
    q = input.value.trim().toLowerCase();
  const turn = ++paper.turn;
  res.dataset.turn = turn;
  if (!q) {
    res.textContent = '';
    return;
  }
  res.textContent = tr('Searching…', '正在检索…');
  const hits = [];
  for (let i = 1; i <= paper.info[id].pages; i++) {
    if (!dlg.open || !res.isConnected || res.dataset.turn != turn) return;
    const t = await pageText(id, i),
      p = t.toLowerCase().indexOf(q);
    if (p >= 0)
      hits.push(
        btn(
          'pageTo:' + i,
          `<b>${tr('Page ' + i, '第 ' + i + ' 页')}</b>${esc(t.slice(Math.max(p - 16, 0), p + 68))}`,
          '',
          'searchhit'
        )
      );
    if (hits.length >= 50) break;
    if (i % 20 === 0 && res.dataset.turn == turn)
      res.textContent = tr('Searched ' + i + ' pages…', '已检索 ' + i + ' 页…');
  }
  if (res.dataset.turn == turn)
    res.innerHTML =
      hits.join('') || '<p class="empty">' + tr('No matching text.', '未找到匹配的文本。') + '</p>';
}
