// Offline importer smoke tests. / 离线导入测试。
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function check(browser, locale) {
  const root = path.resolve(__dirname, '../app');
  const page = await browser.newPage({ locale, viewport: { width: 375, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/^https?:/, (route) => {
    errors.push(route.request().url());
    return route.abort();
  });
  await page.setContent('<!doctype html><main id="box"></main>');
  for (const name of ['style', 'theme', 'formats'])
    await page.addStyleTag({ path: path.join(root, name + '.css') });
  for (const name of [
    'assets/katex.min',
    'assets/fflate',
    'assets/study',
    'lib',
    'archive',
    'revision',
    'bundle',
    'formats',
  ]) {
    await page.addScriptTag({ path: path.join(root, name + '.js') });
  }
  assert.deepEqual(errors, []);
  await page.evaluate(async () => {
    const ensure = (pass, label) => {
      if (!pass) throw Error(label);
    };
    const load = (path, body) => parseAsset(new File([body], path));
    const reject = async (path, body) => {
      try {
        await load(path, body);
      } catch (error) {
        ensure(error.message, 'Missing error / 缺少错误信息');
        return;
      }
      throw Error('Expected rejection / 应拒绝 ' + path);
    };
    const box = document.querySelector('#box');
    document.documentElement.dataset.theme = lang === 'zh' ? 'dark' : 'light';
    function show(item, resolve) {
      box.innerHTML = renderAsset(item, { resolve });
      ensure(
        !box.querySelector('script,iframe,[onclick],[onload],[onerror],[href],[data-a]'),
        'Unsafe HTML / HTML 不安全'
      );
      ensure(box.scrollWidth <= box.clientWidth + 1, 'Reader overflow / 阅读区溢出 ' + item.format);
    }
    const zip = (files) =>
      fflate.zipSync(
        Object.fromEntries(
          Object.entries(files).map(([path, content]) => [
            path,
            typeof content === 'string' ? fflate.strToU8(content) : content,
          ])
        )
      );
    const png = Uint8Array.from(
      atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='),
      (ch) => ch.charCodeAt(0)
    );
    const blob = URL.createObjectURL(new Blob([png], { type: 'image/png' }));
    ensure(assetExtensions.includes('.py') && assetKind('Case.PDF') === 'pdf', 'Extensions / 扩展名');
    ensure((await load('report.pdf', '')).kind === 'pdf', 'PDF handoff / 转交 PDF 阅读器');
    show(await load('figure.PNG', png), (name) => (name === '' ? blob : ''));
    await box.querySelector('img').decode();
    const canvas = document.createElement('canvas');
    for (const format of ['jpeg', 'webp']) {
      const pic = await new Promise((ok) => canvas.toBlob(ok, 'image/' + format));
      ensure((await load('figure.' + format, pic)).mime === pic.type, format);
    }
    const gif = Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=='), (c) =>
      c.charCodeAt(0)
    );
    ensure((await load('figure.gif', gif)).mime === 'image/gif', 'GIF');
    ensure((await load('model.ts', 'const x = 1')).cells[0].kind === 'code', 'Code / 源码');
    const notebook = await load(
      'analysis.ipynb',
      JSON.stringify({
        cells: [
          { cell_type: 'markdown', source: ['# Test\n', '![fig](fig.png)'] },
          { cell_type: 'code', source: 'print(1)', outputs: [{ data: '<script>unsafe</script>' }] },
          { cell_type: 'raw', source: 'done' },
        ],
      })
    );
    ensure(
      notebook.cells.length === 3 &&
        notebook.references[0] === 'fig.png' &&
        !notebook.text.includes('unsafe'),
      'Notebook / 笔记本'
    );
    const markdown = await load(
      'read.md',
      '# Quadratic\n\n**x** is $x^2$\n\n![test](fig%201.png)\n\n![bad](https://example.invalid/x.png)\n\n<img src=x onerror=alert(1)>\n\n|A|B|\n|--|--|\n|1|2|'
    );
    ensure(markdown.references.join() === 'fig 1.png', 'Local links / 相对链接');
    show(markdown, () => blob);
    ensure(
      box.querySelector('h2[data-loc="p1"]') &&
        box.querySelector('.katex') &&
        box.querySelectorAll('img').length === 1 &&
        box.querySelector('tbody tr[data-loc]'),
      'Markdown'
    );
    const tex = await load(
      'read.tex',
      String.raw`\title{Spring}
\begin{document}
\section{Model}
\begin{align*}
F&=-kx\\
E&=k x^2/2
\end{align*}
\includegraphics[width=2cm]{fig.png}
\end{document}`
    );
    show(tex, () => blob);
    ensure(
      box.querySelector('.katex') && !box.querySelector('.katex-error') && box.querySelector('img'),
      'TeX'
    );
    const table = await load(
      'wave.csv',
      'time,value,note\r\n0,1,"line 1\nline 2"\r\n1,2,"""x"",y"\r\n2,3,\r\n'
    );
    show(table);
    ensure(
      table.tables[0].rows[2].values[2] === '"x",y' &&
        box.querySelector('.asset-series polyline') &&
        box.querySelector('[data-loc=s1-r2]').textContent.includes('line 2'),
      'CSV'
    );
    show(await load('demo.tsv', 'a\tb\nx\t<img onerror=alert(1)>'));
    ensure(!box.querySelector('img') && box.querySelectorAll('td').length === 4, 'TSV');
    const tall = await load('partial.csv', 'a,b\n'.repeat(3001));
    ensure(tall.truncated && tall.tables[0].rows.length === 3000, 'Cap / 上限');
    show(await load('example.json', '{"id":1234567890123456789}'));
    ensure(box.textContent.includes('1234567890123456789'), 'JSON');
    show(await load('values.json', '{"v":1e309,"w":0.0000}'));
    ensure(
      box.textContent.includes('1e309') && box.textContent.includes('0.0000'),
      'JSON literals / JSON 原始数字'
    );
    show(await load('plain.txt', new Uint8Array([0xff, 0xfe, 65, 0, 66, 0])));
    ensure(box.textContent === 'AB', 'UTF-16');
    const word = await load(
      'paper.docx',
      zip({
        'word/document.xml': `<w:document xmlns:w="urn:w" xmlns:a="urn:a" xmlns:r="urn:r"><w:body>
        <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>标题</w:t></w:r></w:p>
        <w:p><w:r><w:t>&lt;script&gt;</w:t><w:drawing><a:blip r:embed="r1"/></w:drawing></w:r></w:p>
        <w:p><m:oMath xmlns:m="urn:m"><m:f><m:num><m:r><m:t>x</m:t></m:r></m:num><m:den><m:r><m:t>2</m:t></m:r></m:den></m:f></m:oMath></w:p>
        <w:tbl><w:tr><w:tc><w:p><w:r><w:t>Cell</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
      </w:body></w:document>`,
        'word/_rels/document.xml.rels':
          '<Relationships><Relationship Id="r1" Target="media/demo.png"/></Relationships>',
        'word/media/demo.png': png,
      })
    );
    show(word);
    ensure(
      box.querySelector('h3')?.textContent === '标题' &&
        box.querySelector('img') &&
        box.querySelector('td')?.textContent === 'Cell',
      'Word'
    );
    ensure(box.querySelector('.mfrac') && word.text.includes('\\frac{x}{2}'), 'Word math / Word 公式');
    const book = await load(
      'data.xlsx',
      zip({
        'xl/workbook.xml':
          '<workbook xmlns:r="urn:r"><sheets><sheet name="Demo" r:id="demo"/><sheet name="Hidden" state="hidden" r:id="hide"/></sheets></workbook>',
        'xl/_rels/workbook.xml.rels':
          '<Relationships><Relationship Id="demo" Target="/xl/worksheets/demo.xml"/></Relationships>',
        'xl/sharedStrings.xml': '<sst><si><t>Time</t></si></sst>',
        'xl/worksheets/demo.xml': `<worksheet><cols><col min="4" max="4" hidden="1"/></cols><sheetData>
      <row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>Result</t></is></c></row>
      <row r="2" hidden="1"><c><v>999</v></c></row>
      <row r="4"><c r="A4"><v>1</v></c><c r="C4"><f>A4+1</f><v>2</v></c></row>
      <row r="5"><c r="C5"><f>SUM(1,2)</f></c><c r="D5"><v>999</v></c></row>
      </sheetData></worksheet>`,
      })
    );
    show(book);
    ensure(
      book.formulas &&
        book.hidden &&
        book.text.includes('Time\t\tResult') &&
        !book.text.includes('999') &&
        book.text.includes('=SUM(1,2)') &&
        box.querySelector('[data-loc=s1-r4] td:last-child')?.textContent === '2',
      'Excel'
    );
    ensure(
      box.querySelector('.asset-hint')?.textContent.includes(tr('Saved values', '缓存值')),
      'Locale / 语言'
    );
    await reject('invalid.xlsx', zip({ 'xl/workbook.xml': '<!DOCTYPE foo><foo/>' }));
    await reject('invalid.docx', zip({ '../bad': 'data' }));
    await reject('invalid.csv', '"Unclosed');
    await reject('invalid.png', '<svg/>');
    await reject('invalid.png', png.subarray(0, 8));
    await reject('invalid.ipynb', '{"cells":[{}]}');
    await reject('invalid.txt', '\0');
    await reject('invalid.exe', 'foo');
    URL.revokeObjectURL(blob);
  });
  assert.deepEqual(errors, []);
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
