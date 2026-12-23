// Run against the packaged app, or add --source for app/Vertex.html.
// 默认测试打包后的版本，添加 --source 可直接测试源码。
const path = require('node:path');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function check(browser) {
  const page = await browser.newPage({
    locale: 'en-US',
    colorScheme: 'dark',
    viewport: { width: 1440, height: 780 },
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.setDefaultTimeout(7500);
  const target = process.argv.includes('--source') ? 'app' : 'dist/Vertex';
  const file = path.resolve(__dirname, '..', target, 'Vertex.html');
  await page.goto(pathToFileURL(file).href);
  const theme = page.locator('[data-theme-switch]');
  const language = page.locator('[data-a="language"]');
  const appearance = () => page.getAttribute('html', 'data-theme');
  assert.equal(await appearance(), 'dark');
  await theme.click();
  await language.click();
  await page.reload();
  assert.equal(await appearance(), 'light');
  assert.equal(await page.getAttribute('html', 'lang'), 'zh-CN');

  await page.click('[data-a="view:pdf"]');
  await page.click('[data-a="codex"]');
  await page.fill('#draft', 'Draft · 侧栏草稿');
  await page.waitForSelector('#main .textLayer span');
  await page.evaluate(() => {
    document.querySelector('#main .pdfstage').scrollTop = 90;
  });
  await page.waitForFunction(() => document.querySelector('#main .pdfstage').scrollTop > 0);
  const selected = await page.evaluate(() => {
    const stage = document.querySelector('#main .pdfstage');
    const el = Array.from(stage.querySelectorAll('.textLayer span')).find((item) => {
      const rect = item.getBoundingClientRect();
      return item.textContent.trim().length > 3 && rect.top > stage.getBoundingClientRect().top + 10;
    });
    const range = document.createRange();
    range.selectNodeContents(el);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    rememberSel(el);
    return { text: getSelection().toString(), scroll: stage.scrollTop };
  });
  assert(selected.text.length > 3);
  await language.click();
  assert.deepEqual(
    await page.evaluate(() => ({
      text: getSelection().toString(),
      scroll: document.querySelector('#main .pdfstage').scrollTop,
    })),
    selected
  );
  await page.click('#pop [data-a="ask"]');
  await page.fill('#askText', 'RMSE');
  await page.click('#pop [data-a="sendask"]');
  const answer = page.locator('#chatlog .turn:not(.question)');
  const reply = await answer.innerText();
  await page.fill('#askText', 'Follow-up · 浮窗追问');
  await page.locator('#askText').evaluate((input) => input.setSelectionRange(1, 5));
  for (const control of [language, theme, language]) {
    await control.click();
    assert.equal(await page.inputValue('#draft'), 'Draft · 侧栏草稿');
    assert.equal(await page.inputValue('#askText'), 'Follow-up · 浮窗追问');
    assert.equal(await answer.innerText(), reply);
    assert.equal(await page.locator('#pop blockquote').textContent(), selected.text.trim());
    assert.deepEqual(
      await page.evaluate(() => {
        const input = document.activeElement;
        return [input.id, input.selectionStart, input.selectionEnd];
      }),
      ['askText', 1, 5]
    );
  }
  assert.equal(await appearance(), 'dark');
  await page.evaluate(() => {
    document.querySelector('#main .pdfstage').scrollTop = 0;
  });
  await page.waitForSelector('#pop', { state: 'hidden' });
  await page.click('#side [data-a="closeSide"]');
  for (const width of [1241, 1011, 886, 741, 740, 390, 320]) {
    await page.setViewportSize({ width, height: 780 });
    for (const mode of ['light', 'dark']) {
      await theme.click();
      await language.click();
      assert.equal(await appearance(), mode);
      const overflow = await page.evaluate(() =>
        Array.from(document.querySelectorAll('#top,.topend,.tabs,.tabs button,.paperbar,.pdfacts'))
          .filter((el) => el.scrollWidth > el.clientWidth + 3)
          .map((el) => el.className || el.id)
      );
      assert.deepEqual(overflow, [], 'Layout overflow / 布局溢出 ' + width + ' ' + mode);
    }
  }
  // A nested data table must keep both axes, including on a phone.
  // 窄屏下，滚动过的表格也应保持横向和纵向位置。
  await page.click('[data-a="view:project"]');
  const rows = Array.from({ length: 60 }, (_, i) => Array.from({ length: 12 }, (_, j) => i + j).join(','));
  await page.setInputFiles('#projectFiles', {
    name: 'long-file-name-'.repeat(6) + 'sample.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(rows.join('\n')),
  });
  const table = page.locator('.asset-scroll');
  await table.evaluate((el) => el.scrollTo(45, 70));
  await language.click();
  assert.deepEqual(await table.evaluate((el) => [el.scrollLeft, el.scrollTop]), [45, 70]);
  await page.click('[data-a="view:project"]');
  assert(await page.locator('#main').evaluate((el) => el.scrollWidth <= el.clientWidth + 3));
  assert.deepEqual(errors, []);
  await page.close();
  console.log('Appearance, language, selection and drafts passed / 主题、语言、选区和草稿测试通过');
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.VERTEX_BROWSER || undefined,
    headless: true,
  });
  try {
    await check(browser);
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
