// Рендер Mermaid-диаграмм (docs/diagrams/*.mmd) в PNG через установленный Edge, без интернета.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');

const dir = path.join(__dirname, '..', '..', 'docs', 'diagrams');
const mermaidJs = fs.readFileSync(require.resolve('mermaid/dist/mermaid.min.js'), 'utf8');

(async () => {
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'msedge' });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1200 }, deviceScaleFactor: 2 });
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.mmd'))) {
    const src = fs.readFileSync(path.join(dir, file), 'utf8');
    await page.setContent(`<!doctype html><html><body style="margin:0;background:#fff">
      <div id="d" style="display:inline-block;padding:24px"></div></body></html>`);
    await page.addScriptTag({ content: mermaidJs });
    await page.evaluate(async (code) => {
      window.mermaid.initialize({ startOnLoad: false, theme: 'neutral', fontFamily: 'Segoe UI, Arial, sans-serif',
        er: { layoutDirection: 'TB' }, flowchart: { curve: 'basis' } });
      const { svg } = await window.mermaid.render('g', code);
      document.getElementById('d').innerHTML = svg;
    }, src);
    const out = path.join(dir, file.replace('.mmd', '.png'));
    await page.locator('#d').screenshot({ path: out });
    console.log('diagram:', path.basename(out));
  }
  // Прототипы экранов: каждый кадр wireframes.html — отдельная картинка
  const wf = path.join(dir, 'wireframes.html');
  if (fs.existsSync(wf)) {
    await page.goto(`file:///${wf.replace(/\\/g, '/')}`);
    for (const id of await page.locator('.frame').evaluateAll((els) => els.map((e) => e.id))) {
      await page.locator(`#${id}`).screenshot({ path: path.join(dir, `wireframe-${id}.png`) });
      console.log('wireframe:', id);
    }
  }
  await browser.close();
})();
