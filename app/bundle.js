'use strict';
// A .vertex archive is a standard ZIP with a versioned manifest and content-addressed files.
// .vertex 是标准 ZIP，包含版本化清单和按内容哈希命名的文件。
const MiB = 1024 * 1024;
const packLimit = 200 * MiB,
  packCount = 300;
const idPattern = /^[0-9a-f]{64}$/;
function cleanPath(path) {
  if (
    typeof path !== 'string' ||
    path.length > 500 ||
    !path ||
    /[\0-\x1f<>:"\\|?*\u202a-\u202e\u2066-\u2069]/.test(path) ||
    path
      .split('/')
      .some(
        (s) =>
          s.length > 220 ||
          !s ||
          s === '.' ||
          s === '..' ||
          s === '__proto__' ||
          s === 'constructor' ||
          s === 'prototype'
      )
  )
    throw Error(tr('Invalid relative file name', '相对路径不合法'));
  return path.normalize('NFC');
}
const crcLookup = Uint32Array.from({ length: 256 }, (_, i) => {
  for (let j = 0; j < 8; j++) i = i & 1 ? (i >>> 1) ^ 0xedb88320 : i >>> 1;
  return i >>> 0;
});
function crc32(bytes) {
  let n = -1;
  for (let i = 0; i < bytes.length; i++) n = (n >>> 8) ^ crcLookup[(n ^ bytes[i]) & 255];
  return ~n >>> 0;
}
function safeUnzip(bytes, limits = {}) {
  const invalid = () => {
    throw Error(tr('Damaged, encrypted or unsupported ZIP.', 'ZIP 损坏、加密或格式不受支持。'));
  };
  const cap = limits.maxBytes || limits.maxTotal || packLimit;
  const countCap = limits.maxFiles || limits.maxEntries || 2048;
  if (!(bytes instanceof Uint8Array)) bytes = new Uint8Array(bytes);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (i) => view.getUint16(i, true),
    u32 = (i) => view.getUint32(i, true);
  let e = bytes.length - 22;
  for (; e >= Math.max(0, bytes.length - 65557); e--)
    if (u32(e) === 0x06054b50 && e + 22 + u16(e + 20) === bytes.length) break;
  if (e < 0 || u32(e) !== 0x06054b50 || u32(e + 4) !== 0 || u16(e + 8) !== u16(e + 10)) invalid();
  const count = u16(e + 10),
    directory = u32(e + 16);
  if (directory + u32(e + 12) !== e || count > countCap) invalid();
  let total = 0,
    p = directory;
  const list = [],
    decoder = new TextDecoder('utf-8', { fatal: true }),
    seen = new Set();
  for (let i = 0; i < count; i++) {
    if (p + 46 > e || u32(p) !== 0x02014b50) invalid();
    const flags = u16(p + 8),
      method = u16(p + 10),
      crc = u32(p + 16),
      length = u32(p + 20),
      size = u32(p + 24),
      n = u16(p + 28),
      offset = u32(p + 42);
    if (
      flags & 1 ||
      ![0, 8].includes(method) ||
      p + 46 + n > e ||
      offset + 30 > directory ||
      u32(offset) !== 0x04034b50 ||
      u16(offset + 6) !== flags ||
      u16(offset + 8) !== method ||
      u16(offset + 26) !== n ||
      (u16(p + 40) & 0xf000) === 0xa000
    )
      invalid();
    const path = decoder.decode(bytes.subarray(p + 46, p + 46 + n));
    const start = offset + 30 + n + u16(offset + 28);
    if (start + length > directory || decoder.decode(bytes.subarray(offset + 30, offset + 30 + n)) !== path)
      invalid();
    const name = cleanPath(path.replace(/\/$/, ''));
    if (seen.has(name) || (method === 0 && length !== size)) invalid();
    seen.add(name);
    total += size;
    if (total > cap || size > (limits.maxEntry || limits.maxEntryBytes || 120 * MiB))
      throw Error(tr('Unpacked files exceed the size limit.', '解压内容超出大小限制。'));
    if (!path.endsWith('/')) list.push({ name, method, crc, length, size, start });
    p += 46 + n + u16(p + 30) + u16(p + 32);
  }
  if (p !== e) invalid();
  const result = Object.create(null);
  for (const { name, method, crc, length, size, start } of list) {
    const packed = bytes.subarray(start, start + length);
    // Fixed output cap prevents misleading size metadata from growing the allocation.
    const raw = method === 0 ? packed : fflate.inflateSync(packed, { out: new Uint8Array(size + 1) });
    if (raw.length !== size || crc32(raw) !== crc) invalid();
    result[name] = raw;
  }
  return result;
}
async function contentHash(bytes) {
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), (c) => c.toString(16).padStart(2, '0')).join('');
}
function confidentialName(path) {
  return /(^|\/)(?:\.env(?:\..*)?|\.git|\.ssh|\.aws|\.codex|\.npmrc|\.pypirc|\.netrc|id_rsa|id_ed25519|(?:secrets?|credentials?|auth|tokens?)(?:\.[^/]+)?|[^/]+\.(?:pem|pfx|p12|key))($|\/)/i.test(
    path
  );
}
function looksSensitive(s) {
  return /-----BEGIN (?:[\w ]+ )?PRIVATE KEY-----|(?:gh[pousr]_|github_pat_|sk-(?:proj-)?)[\w-]{25,}|AKIA[A-Z0-9]{16}|(?:api[_-]?key|password|access[_-]?token|client[_-]?secret)\s*['"]?\s*[:=]\s*['"][^'"\r\n]{8,}/i.test(
    s
  );
}
function archiveError() {
  return Error(
    tr(
      'This Vertex package is damaged, incomplete or uses an unsupported version.',
      '分享包损坏、材料缺失或版本不受支持。'
    )
  );
}
function assetKey(c) {
  return c?.kind === 'resource' ? c.asset : c?.pdf?.id?.slice(3) || c?.ref?.[0]?.slice(5) || '';
}
function validAnchor(item, a) {
  if (!a || a.id !== item.id || typeof a.loc !== 'string' || !/^[a-zA-Z0-9_.-]{0,80}$/.test(a.loc))
    return false;
  if (a.loc) {
    if (item.kind === 'pdf' || item.kind === 'code') return false;
    const m = /^([ps])([1-9]\d*)(?:-r([1-9]\d*))?$/.exec(a.loc);
    if (!m) return false;
    const n = Number(m[2]),
      parsed = item.parsed;
    if (m[1] === 's' && !parsed.tables?.[n - 1]) return false;
    if (
      m[1] === 'p' &&
      n > (parsed.blocks?.length ?? (item.kind === 'image' ? 1 : Math.ceil(parsed.text.length / 8000)))
    )
      return false;
    if (m[3]) {
      const table = m[1] === 's' ? parsed.tables?.[n - 1] : parsed.blocks?.[n - 1]?.table;
      if (!table?.rows.some((r) => r.n === Number(m[3]))) return false;
    }
  }
  if (item.kind === 'pdf') {
    if (!Number.isInteger(a.page) || a.page < 1 || a.page > item.pages) return false;
    if (
      a.rects &&
      (!Array.isArray(a.rects) ||
        a.rects.length > 65 ||
        !a.rects.every(
          (t) =>
            Array.isArray(t) && t.length === 4 && t.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)
        ))
    )
      return false;
  }
  if (item.kind === 'code') {
    if (
      !Number.isInteger(a.cell) ||
      !Number.isInteger(a.line) ||
      a.line < 1 ||
      a.line > (item.parsed.cells[a.cell - 1]?.source.split('\n').length || 0)
    )
      return false;
  }
  return true;
}
function safeAnchor(items, a) {
  const item = items.find((r) => r.id === a?.id);
  if (!item || !validAnchor(item, a)) throw archiveError();
  const out = { id: item.id, loc: a.loc };
  if (item.kind === 'pdf') Object.assign(out, { page: a.page, rects: a.rects || null });
  if (item.kind === 'code') Object.assign(out, { cell: a.cell, line: a.line });
  return out;
}
function portableNote(a, items) {
  const n = cleanNote(a),
    item = items.find((i) => i.id === assetKey(n.ctx));
  if (
    !item ||
    n.ctx.kind !== (item.kind === 'pdf' ? 'pdf' : item.kind === 'code' ? 'code' : 'resource') ||
    !validAnchor(item, contextAnchor(n.ctx))
  )
    throw archiveError();
  if (n.ctx.ref && n.ctx.ref[3] > item.parsed.cells[n.ctx.ref[1] - 1].source.split('\n').length)
    throw archiveError();
  n.ctx.title = anchorTitle(contextAnchor(n.ctx), items).slice(0, 1024);
  return n;
}
async function readBundle(file) {
  if (file.size > packLimit + 2 * MiB) throw archiveError();
  const raw = safeUnzip(new Uint8Array(await file.arrayBuffer()), { maxEntries: packCount + 1 });
  if (!raw['vertex.json'] || raw['vertex.json'].length > 6 * MiB) throw archiveError();
  let m;
  try {
    m = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw['vertex.json']));
  } catch {
    throw archiveError();
  }
  if (
    m?.format !== 'Vertex' ||
    m.version !== 1 ||
    typeof m.title !== 'string' ||
    m.title.length > 100 ||
    !Array.isArray(m.files) ||
    m.files.length < 1 ||
    m.files.length > packCount ||
    Object.keys(raw).length !== m.files.length + 1 ||
    !Array.isArray(m.links) ||
    m.links.length > 3000 ||
    !Array.isArray(m.notes) ||
    m.notes.length > 2000
  )
    throw archiveError();
  const items = [],
    names = new Set(),
    ids = new Set();
  for (const desc of m.files) {
    const id = desc?.id,
      path = cleanPath(desc?.path);
    if (
      typeof id !== 'string' ||
      !idPattern.test(id) ||
      ids.has(id) ||
      names.has(path) ||
      confidentialName(path)
    )
      throw archiveError();
    const bytes = raw['files/' + id];
    if (!bytes || desc.bytes !== bytes.length || id !== (await contentHash(bytes))) throw archiveError();
    const input = new File([bytes], path.split('/').at(-1), { type: assetMime(path) });
    const item = await readProjectItem(input, path, id);
    if (item.kind !== desc.kind) throw archiveError();
    ids.add(id);
    names.add(path);
    items.push(item);
  }
  for (const item of items) {
    for (const relative of item.parsed.references || []) {
      if (!relatedItem(item, relative, items)) throw archiveError();
    }
  }
  const links = m.links.map((l) => ({ a: safeAnchor(items, l.a), b: safeAnchor(items, l.b) }));
  const notes = m.notes.map((n) => portableNote(n, items));
  return { title: plain(m.title, 100), items, links, notes };
}
async function createBundle(title, items, links, notes) {
  if (!items.length || items.length > packCount || links.length > 3000 || notes.length > 2000)
    throw archiveError();
  const manifest = {
    format: 'Vertex',
    version: 1,
    title: plain(title, 100),
    files: [],
    links: links.map((l) => ({ a: safeAnchor(items, l.a), b: safeAnchor(items, l.b) })),
    notes: notes.map((n) => portableNote(n, items)),
  };
  const archive = Object.create(null);
  let size = 0;
  for (const item of items) {
    if (confidentialName(item.path) || item.sensitive)
      throw Error(tr('Remove files with potential credentials.', '请移除疑似包含密钥的文件。'));
    const bytes = new Uint8Array(await item.file.arrayBuffer());
    size += bytes.length;
    if ((await contentHash(bytes)) !== item.id) throw archiveError();
    manifest.files.push({ id: item.id, path: cleanPath(item.path), kind: item.kind, bytes: bytes.length });
    archive['files/' + item.id] = bytes;
  }
  const meta = JSON.stringify(manifest, null, 2);
  if (looksSensitive(meta))
    throw Error(
      tr('Check the title and selected notes for secrets.', '请检查项目标题和所选笔记中是否含有密钥。')
    );
  archive['vertex.json'] = new TextEncoder().encode(meta);
  size += archive['vertex.json'].length;
  if (size > packLimit || archive['vertex.json'].length > 6 * MiB)
    throw Error(tr('Reduce the size of the package or the number of notes.', '请减少打包文件或笔记数量。'));
  return new Blob([fflate.zipSync(archive, { level: 0 })], { type: 'application/zip' });
}
