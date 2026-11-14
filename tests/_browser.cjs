// ブラウザ試験の共通部：本番と同じヘッダーを返すローカルサーバーを立て、Chromiumで開く
const { spawn } = require('child_process'), path = require('path');
let chromium; try { ({ chromium } = require('playwright')); } catch { console.log('SKIP  playwright が未導入のため、ブラウザ試験を省略しました（npm i -D playwright で実行できます）'); process.exit(0); }
exports.start = async (port) => {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'tools', 'serve.mjs'), String(port)], { stdio: 'ignore' });
  const base = 'http://127.0.0.1:' + port;
  for (let i = 0; i < 50; i++) { try { const r = await fetch(base + '/'); if (r.ok) break; } catch { } await new Promise((r) => setTimeout(r, 100)); }
  const browser = await chromium.launch();
  return { base, browser, stop: async () => { await browser.close(); srv.kill(); } };
};
exports.open = async (browser, base, w, h, hash) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: w < 800, isMobile: w < 800, reducedMotion: 'reduce' });
  const page = await ctx.newPage(), log = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') log.push(m.text()); });
  page.on('pageerror', (e) => log.push('pageerror: ' + e.message));
  page.on('dialog', (d) => { log.push('dialog: ' + d.message()); d.dismiss(); });
  await page.goto(base + '/' + (hash || '')); await page.waitForSelector('#splash', { state: 'detached' });
  return { ctx, page, log };
};
