// 画面確認用：node tools/shot.cjs <幅> <高さ> <出力先> [ハッシュ...]
const { chromium } = require('playwright');
(async () => {
  const [w, hgt, out, ...hashes] = process.argv.slice(2);
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: +w, height: +hgt }, deviceScaleFactor: 1, hasTouch: +w < 800, isMobile: +w < 800 });
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  for (const hs of hashes) {
    const [hash, full] = hs.split('|');
    await page.goto('http://127.0.0.1:8787/' + hash); await page.waitForTimeout(hash.includes('home') || hash === '' ? 5200 : 2200);
    const name = (hash.replace(/[^A-Za-z0-9]+/g, '_') || 'root') + '_' + w + '.png';
    await page.screenshot({ path: out + '/' + name, fullPage: full === 'full' });
    console.log(name);
  }
  console.log(errs.length ? errs.join('\n') : 'console: clean');
  await b.close();
})();
