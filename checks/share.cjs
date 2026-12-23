// Two isolated browsers exchange only one downloaded package.
// 两个独立浏览器环境仅交换下载的分享包。
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const url = pathToFileURL(path.resolve(root, 'dist/Vertex/Vertex.html')).href;
const file = (name, text) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(text) });
const pdf = Buffer.from(
  JSON.parse(
    fs
      .readFileSync(path.join(root, 'app/assets/report.js'), 'utf8')
      .trim()
      .slice('window.BRIEF='.length, -1)
  ),
  'base64'
);
const input = [
  file('Guide.pdf', pdf),
  file('Oscillator.ipynb', fs.readFileSync(path.join(root, 'examples/Oscillator.ipynb'))),
  file('results.csv', 'time,velocity\n1,0.28\n2,0.39\n3,0.21'),
  file('Methods.md', "# Derivation\n\n$$v(t)=x'(t)$$\n\n[Data](results.csv)"),
];
async function run() {
  const browser = await chromium.launch({ executablePath: process.env.VERTEX_BROWSER, headless: true });
  const errors = [],
    network = [];
  try {
    let page;
    const click = (a) =>
      page
        .locator('[data-a="' + a + '"]:visible')
        .first()
        .click();
    const ev = (fn, v) => page.evaluate(fn, v);
    const wait = (s) => page.waitForSelector(s);
    const fresh = async (locale) => {
      page = await browser.newPage({
        locale,
        colorScheme: locale === 'zh-CN' ? 'dark' : 'light',
        viewport: { width: 1366, height: 900 },
        acceptDownloads: true,
      });
      page.setDefaultTimeout(7500);
      page.on('pageerror', (e) => {
        errors.push(e.message);
        console.error(String(e.stack).slice(0, 200));
      });
      await page.route(/^https?:/, (r) => {
        network.push(r.request().url());
        return r.abort();
      });
      await page.goto(url);
    };
    await fresh('en-US');
    await click('view:project');
    await page.setInputFiles('#projectFiles', input);
    await wait('.lib-file');
    const ids = await ev(() => Object.fromEntries(library.items.map((i) => [i.kind, i.id])));
    assert.equal(Object.keys(ids).length, 4);
    await click('libOpen:' + ids.document);
    await wait('.asset-reader .katex');
    await click('libOpen:' + ids.pdf);
    await wait('.pageMount .textLayer span');
    await ev(() => pdfFlip(2));
    await wait('.pageMount .textLayer span');
    const selectBox = async () => {
      if (!(await ev(() => paper.box))) await click('box');
      await wait('.boxmode .textLayer span');
      const r = await page.locator('.pageMount').boundingBox();
      await page.mouse.move(r.x + 22, r.y + 45);
      await page.mouse.down();
      await page.mouse.move(r.x + 440, r.y + 166, { steps: 5 });
      await page.mouse.up();
    };
    await selectBox();
    await click('memoSel');
    await page.fill('#memoText', 'Public explanation');
    await click('saveNote');
    await selectBox();
    await click('relate');
    await click('libOpen:' + ids.code);
    const line = await ev(() => {
      const cell = data.nb[st.book].cells.findIndex((c) => c.kind === 'code' && c.source.includes('\n'));
      return 'line:' + st.book + ':' + (cell + 1) + ':2';
    });
    await click(line);
    await click('relate');
    await click(line);
    await click('relate');
    await click('libOpen:' + ids.table);
    await page.locator('[data-loc=s1-r3] td').last().click();
    await click('relate');
    await page.locator('[data-loc=s1-r2] td').last().click();
    await click('memoSel');
    await page.fill('#memoText', 'Private annotation');
    await click('saveNote');
    await click('view:project');
    await ev(() => {
      bridge.draft = 'Private draft';
      bridge.messages = [{ role: 'a', text: 'Private prompt' }];
    });
    await click('libShare');
    assert.equal(await page.locator('.lib-note:checked').count(), 0);
    await page.locator('.lib-check[value="' + ids.table + '"]').uncheck();
    assert.equal(await page.locator('[data-a=libExport]').isDisabled(), true);
    await page.locator('.lib-check[value="' + ids.table + '"]').check();
    await page.locator('.lib-note').last().check();
    const download = page.waitForEvent('download');
    await click('libExport');
    const blob = await download;
    const bytes = fs.readFileSync(await blob.path());
    assert(!bytes.includes('Private'));
    assert(bytes.includes('Public explanation'));
    const pack = file(blob.suggestedFilename(), bytes);
    await page.close();
    await fresh('zh-CN');
    await page.setInputFiles('#projectFiles', pack);
    await wait('.lib-pair');
    assert.deepEqual(
      await ev(() => [
        lang,
        document.documentElement.dataset.theme,
        library.items.length,
        library.links.length,
        prefs.notes.length,
        prefs.notes[0].text,
      ]),
      ['zh', 'dark', 4, 2, 1, 'Public explanation']
    );
    await click('libGo:0:a');
    await wait('.rectMark');
    assert.equal(await ev(() => pageNow()), 2);
    await click('libLinks');
    await click('libGo:0:b');
    await wait('#main .codeLine.selected[data-l="2"]');
    await click('libLinks');
    await click('libGo:1:b');
    await wait('.lib-mark[data-loc=s1-r3]');
    await page.reload();
    await wait('.lib-pair');
    await click('libNotes');
    await page.locator('dialog .notelink').first().click();
    await wait('.rectMark');
    await click('view:project');
    const bad = Buffer.from(bytes);
    const pos = bad.indexOf('time,velocity');
    assert(pos > 0);
    bad[pos] ^= 1;
    await page.setInputFiles('#projectFiles', file('broken.vertex', bad));
    await wait('dialog[open]:not(:has(progress))');
    assert.equal(await ev(() => library.links.length), 2);
    await click('dismiss');
    const safety = await ev(async () => {
      const text = new TextEncoder().encode('1234');
      const rejected = [];
      for (const name of ['../test.py', '/tmp/file.py', 'C:/x.py', 'nested/../test.py']) {
        try {
          safeUnzip(fflate.zipSync({ [name]: text }));
        } catch {
          rejected.push(name);
        }
      }
      const bytes = fflate.zipSync({
        'folder/table.tsv': new TextEncoder().encode('a\tb\n3\t7'),
        'folder/credentials.json': text,
        'folder/extra.py': new TextEncoder().encode('password = "this-is-a-test"'),
      });
      await importFiles([new File([bytes], 'extra.zip')]);
      return [rejected.length, library.items.length, library.items.at(-1).sensitive];
    });
    assert.deepEqual(safety, [4, 6, true]);
    await click('dismiss');
    await page.setInputFiles('#projectFiles', path.join(root, 'dist', 'Vertex', 'Oscillator.vertex'));
    await page.waitForFunction(() => library.links.length === 3);
    await click('libGo:1:a');
    await page.locator('.lib-mark .katex').first().click();
    assert((await ev(() => selection.text)).includes('frac'));
    await click('closepop');
    await page.locator('.asset-reader [data-a^=libOpen]').last().click();
    assert.equal(await ev(() => shelfCurrent().kind), 'table');
    assert.deepEqual(errors, []);
    assert.deepEqual(network, []);
    console.log('Isolated package round trip passed / 独立环境分享包往返通过');
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
