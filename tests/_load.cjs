// ビルド済みHTMLからスクリプトを取り出し、DOMなしで基盤（データ・指標計算）だけを実行する
const fs = require('fs'), vm = require('vm'), path = require('path');
exports.html = () => fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
exports.core = () => {
  const scripts = [...exports.html().matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const ctx = { window: {}, Intl, console }; ctx.window.window = ctx.window; vm.createContext(ctx);
  vm.runInContext(scripts[0].replace(/window\./g, 'window.'), ctx);
  vm.runInContext(scripts[1] + ';window.RK=RK;', ctx);
  return ctx.window.RK;
};
exports.report = (name, fails, checks) => { console.log(`${fails.length ? 'NG' : 'OK'}  ${name}: ${checks}項目を検査、不一致 ${fails.length}`); fails.slice(0, 15).forEach((f) => console.log('   - ' + f)); if (fails.length) process.exit(1); };
