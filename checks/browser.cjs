// Optional browser regression tests. / 可选浏览器回归测试。
const path = require('node:path');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function check(browser, locale) {
  const page = await browser.newPage({ locale, viewport: { width: 1366, height: 920 } });
  page.setDefaultTimeout(7500);
  const errors = [],
    external = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/^https?:/, (route) => {
    external.push(route.request().url());
    return route.abort();
  });
  const click = (a) =>
    page
      .locator('[data-a="' + a + '"]:visible')
      .first()
      .click();
  const ev = (f, arg) => page.evaluate(f, arg);
  const root = path.resolve(__dirname, '..');
  const url = pathToFileURL(path.join(root, 'dist', 'Vertex', 'Vertex.html')).href;
  await page.goto(url);
  assert.equal(await ev(() => lang), locale.slice(0, 2));
  assert.equal(await ev(() => data.runs.length), 8);
  assert(
    await ev(() =>
      data.runs.every((r) => {
        const { dt, method } = r.cfg;
        const squared = Array.from({ length: 60 }, (_, i) => {
          const t = (i + 1) / 10;
          return (estimate(t, dt, method) - vel(t)) ** 2;
        });
        return Math.abs(Math.sqrt(squared.reduce((a, b) => a + b) / 60) - r.overall.rmse) < 1e-10;
      })
    )
  );
  for (const name of ['motion', 'velocity', 'error']) {
    await click('sec:' + name);
    assert.equal(await page.locator('.katex-error').count(), 0);
    for (const term of await ev(() => Object.keys(refs[st.section]))) {
      await click('term:' + term);
      assert(
        await ev(
          () => st.side === 'compare' && document.querySelectorAll('#side .codeLine.selected').length > 0
        )
      );
      await click('closeSide');
    }
  }
  await click('view:map');
  await click('jump:central');
  await page.selectOption('#side [data-set=compare]', 'paper');
  await page.waitForSelector('#side .pageMount canvas');
  await click('expandpaper');
  for (const n of [1, 2, 3]) {
    await ev((n) => pdfFlip(n), n);
    await page.waitForSelector('#main .textLayer span');
    assert((await ev(() => pageText('brief', pageNow()))).length > 80);
  }
  await click('box');
  await page.waitForSelector('.boxmode .textLayer span');
  const r = await page.locator('.pageMount').boundingBox();
  await page.mouse.move(r.x + 15, r.y + 30);
  await page.mouse.down();
  await page.mouse.move(r.x + Math.min(480, r.width * 0.9), r.y + 142, { steps: 5 });
  await page.mouse.up();
  await click('ask');
  await page.fill('#askText', 'RMSE');
  await click('sendask');
  await page.waitForSelector('#chatlog .turn:not(.question)');
  await click('memoSel');
  await page.fill('#memoText', 'Note · 笔记');
  await click('saveNote');
  await click('view:notes');
  await page.locator('.notelink').first().click();
  await page.waitForSelector('.rectMark');
  await click('view:runs');
  await click('sort:mae');
  await click('run:central-0.01');
  assert(await ev(() => st.side === 'run' && st.run === 'central-0.01'));
  await click('closeSide');
  await click('books');
  await click('book:demo:1');
  await page.setInputFiles('#reviewFile', path.join(root, 'examples', 'Oscillator.ipynb'));
  await page.waitForSelector('dialog[open] .empty');
  assert(await ev(() => revision.blocks.length === 0));
  await click('dismiss');
  const file = (content) => ({ name: 'source.py', mimeType: 'text/plain', buffer: Buffer.from(content) });
  await page.setInputFiles('#openCode', file('print("hello")'));
  await page.waitForFunction(() => st.book.startsWith('local'));
  await page.setInputFiles('#reviewFile', file('print("<img src=x>")'));
  await page.waitForSelector('.changeSet .plus');
  assert.equal(await page.locator('.changeSet img').count(), 0);
  await click('inspectChange');
  assert(await ev(() => bridge.context.kind === 'revision' && bridge.messages.length === 0));
  await page.fill('#draft', 'saved draft');
  await click('language');
  assert.equal(await ev(() => lang), locale.startsWith('en') ? 'zh' : 'en');
  assert.equal(await page.inputValue('#draft'), 'saved draft');
  await click('closeSide');
  await click('language');
  await page.keyboard.press('Control+k');
  await page.fill('#query', 'omega');
  await page.locator('#results button[data-a^="goto:"]').first().click();
  assert(await ev(() => st.book === 'demo'));
  for (const width of [320, 390, 740, 780, 885, 886, 990, 1200, 1366]) {
    await page.setViewportSize({ width, height: 820 });
    const broken = await ev(() => {
      const broken = [];
      for (const v of ['study', 'runs', 'notes', 'map']) {
        goView(v);
        if (main.scrollWidth > main.clientWidth + 3 || topBar.scrollWidth > topBar.clientWidth + 3)
          broken.push(v);
      }
      return broken;
    });
    assert.deepEqual(
      broken,
      [],
      'Page overflow / 页面溢出 ' + locale + ' ' + width + ' ' + broken.join(',')
    );
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  await page.close();
  console.log(locale + ' passed / 通过');
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.VERTEX_BROWSER || undefined,
    headless: true,
  });
  try {
    for (const locale of ['en-US', 'zh-CN']) await check(browser, locale);
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
