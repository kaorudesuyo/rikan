// 静的検査：生成物とリポジトリに、攻撃の足がかりになるものが含まれていないこと
const fs = require('fs'), path = require('path');
const { html, core, report } = require('./_load.cjs');
const ROOT = path.join(__dirname, '..'), H = html(), fails = []; let checks = 0;
const ok = (c, m) => { checks++; if (!c) fails.push(m); };
const csp = (/http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(H) || [])[1] || '';
const hdr = fs.readFileSync(path.join(ROOT, 'public', '_headers'), 'utf8');
// CSP
for (const d of ["default-src 'none'", "connect-src 'none'", "form-action 'none'", "base-uri 'none'", "object-src 'none'", "style-src-attr 'none'", "require-trusted-types-for 'script'", "trusted-types 'none'"]) ok(csp.includes(d), 'CSP(meta)に ' + d + ' がない');
ok(!/unsafe-inline|unsafe-eval|unsafe-hashes|https?:|\*|'self'/.test(csp), 'CSPに緩い指定がある');
ok(/frame-ancestors 'none'/.test(hdr) && /upgrade-insecure-requests/.test(hdr), 'ヘッダーCSPに frame-ancestors / upgrade-insecure-requests がない');
for (const k of ['Strict-Transport-Security: max-age=63072000; includeSubDomains; preload', 'X-Content-Type-Options: nosniff', 'X-Frame-Options: DENY', 'Referrer-Policy: no-referrer', 'Cross-Origin-Opener-Policy: same-origin', 'Cross-Origin-Resource-Policy: same-origin', 'Permissions-Policy:']) ok(hdr.includes(k), '_headers に ' + k + ' がない');
// HTMLの構造
const noScript = H.replace(/<script>[\s\S]*?<\/script>/g, '');
ok((H.match(/<script/g) || []).length === 5 && !/<script[^>]/.test(H), 'script要素が想定（属性なし5本）と違う');
ok(!/<(iframe|object|embed|form|base|img|a\s)/i.test(noScript), '想定外の要素がHTMLにある');
ok(!/\son[a-z]+\s*=|javascript:|\sstyle\s*=/i.test(noScript), 'インラインのイベント属性・style属性がある');
ok(!/(src|href)\s*=\s*"(?!data:)/i.test(noScript), '外部参照（src/href）がある');
// スクリプトの書き方
const scripts = [...H.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]), code = scripts.slice(1).join('\n');
for (const bad of ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write', 'eval(', 'new Function', 'localStorage', 'sessionStorage', 'document.cookie', 'indexedDB', 'fetch(', 'XMLHttpRequest', 'WebSocket', 'sendBeacon', 'EventSource', 'importScripts', 'window.open', 'postMessage', 'srcdoc', '.src =', 'location.search', 'document.referrer', 'window.name', 'document.domain', "addEventListener('message'", 'navigator.clipboard', 'navigator.geolocation', 'Notification', 'serviceWorker', 'location.href =', 'location.assign', 'location.replace', 'setAttribute(\'on', 'Function(']) ok(!code.includes(bad), 'コードに ' + bad + ' がある');
const urls = [...code.matchAll(/https?:\/\/[^\s'"`)]+/g)].map((m) => m[0]);
ok(urls.every((u) => u === 'http://www.w3.org/2000/svg'), 'コードに外部URLがある: ' + urls.filter((u) => u !== 'http://www.w3.org/2000/svg').join(','));
ok(!/<\/script|<!--|\u2028|\u2029/.test(scripts[0]), '埋め込みデータにHTMLとして解釈されうる文字がある');
ok(!/setTimeout\(\s*['"`]|setInterval\(\s*['"`]/.test(code), '文字列を実行するタイマーがある');
// データ：文字列にタグ・制御文字が混入していないこと（表示は textContent だが二重に確認）
const RK = core();
for (const p of RK.PROPS) for (const k of ['id', 'n', 'ad', 'pf', 'ci', 'ward', 'own', 'pm', 'pmg', 'nr', 'cau']) { const v = p[k]; if (v == null) continue; checks++; if (/[<>\u0000-\u001f\u007f\u2028\u2029]|javascript:/i.test(v)) fails.push(`${p.id}.${k} に不正な文字: ${String(v).slice(0, 30)}`); }
for (const p of RK.DPROPS) for (const k of ['id', 'n', 'ad', 'pf', 'ci', 'ward', 'own', 'use', 'basis', 'hold']) { const v = p[k]; if (v == null) continue; checks++; if (/[<>\u0000-\u001f\u007f\u2028\u2029]|javascript:/i.test(v)) fails.push(`${p.id}.${k} に不正な文字: ${String(v).slice(0, 30)}`); }
for (const d of RK.DEVS) for (const k of ['id', 'name', 'short', 'code', 'period']) { checks++; if (/[<>\u0000-\u001f]/.test(d[k])) fails.push(d.id + '.' + k + ' に不正な文字'); }
ok(new Set(RK.DPROPS.map((p) => p.id)).size === RK.DPROPS.length && !RK.DPROPS.some((p) => RK.PROP_BY.has(p.id)), 'デベロッパー物件IDが重複');
for (const c of RK.CORPS) for (const k of ['id', 'code', 'name', 'short', 'type', 'sponsor', 'period']) { checks++; if (/[<>\u0000-\u001f]/.test(c[k])) fails.push(c.id + '.' + k + ' に不正な文字'); }
ok(new Set(RK.PROPS.map((p) => p.id)).size === RK.PROPS.length, '物件IDが重複');
for (const st of RK.STATIONS) { checks++; if (/[<>\u0000-\u001f\u007f]|javascript:/i.test(st.name) || !(st.lat > 24 && st.lat < 46)) fails.push('駅データに不正な値: ' + String(st.name).slice(0, 20)); }
for (const l of RK.LINES) { checks++; if (/[<>\u0000-\u001f\u007f]/.test(l.name) || !/^#[0-9a-fA-F]{6}$/.test(l.color)) fails.push('路線データに不正な値: ' + String(l.name).slice(0, 20) + ' ' + l.color); }
// GRESB：文字列と出典URL。リンク先は、この一覧にある配信元の https だけ（コード側の一覧とは別に、ここでも固定して二重に確かめる）
{ const HOSTS = ['assets.minkabu.jp', 'f.irbank.net', 'starasia-reit.com', 'tokyu-reit.co.jp', 'tosei-reit.co.jp', 'uur-sustainability.com', 'www.activia-reit.co.jp', 'www.excellent-reit.co.jp', 'www.heiwa-re.co.jp', 'www.hulic-reit.co.jp', 'www.ichigo-office.co.jp', 'www.mori-hills-reit.co.jp', 'www.nbf-m.com', 'www.nre-mf.co.jp', 'www.tokyu-reit.co.jp'];
  for (const r of RK.RAW.gresb.rows) { const u = r[13]; checks++; if (u != null && !(/^https:\/\/[a-z0-9.-]+\/[\x21-\x7e]*$/.test(u) && HOSTS.includes(new URL(u).hostname) && new URL(u).username === '' && new URL(u).port === '' && RK.srcHost(u) === new URL(u).hostname)) fails.push('GRESBの出典URLが許可した配信元でない: ' + String(u).slice(0, 60)); }
  for (const o of RK.GRESB.rows) for (const k of ['sk', 'd', 'aw', 'status', 'kind', 'doc', 'dt']) { const v = o[k]; if (v == null) continue; checks++; if (typeof v !== 'string' || v.length > 90 || /[<>\u0000-\u001f\u007f\u2028\u2029]|javascript:/i.test(v)) fails.push(o.corp.id + ' GRESB.' + k + ' に不正な値'); }
  ok(RK.GRESB.rows.filter((o) => o.url).length === RK.RAW.gresb.rows.filter((r) => r[13] != null).length, 'GRESBの出典URLが、読み込み時に落とされている');
  /* GRESBの数値：図は「星の数だけ階」「連続年数だけ目盛り」を描くので、範囲の外の値がデータにないこと・読み込み時に値が変わっていないことを確かめる */
  { const K = RK.RAW.gresb.keys, I = (k) => K.indexOf(k), int = (v, hi) => v == null || (Number.isInteger(v) && v >= 1 && v <= hi);
    for (const r of RK.RAW.gresb.rows) { checks++; if (!(int(r[I('s')], 5) && int(r[I('gn')], 60) && int(r[I('dn')], 60))) fails.push('GRESBの数値が範囲の外: ' + JSON.stringify([r[I('c')], r[I('y')], r[I('s')], r[I('gn')], r[I('dn')]])); }
    RK.RAW.gresb.rows.forEach((r, i) => { const o = RK.GRESB.rows[i]; checks++; if (!(o.s === (r[I('s')] ?? null) && o.gn === (r[I('gn')] ?? null) && o.dn === (r[I('dn')] ?? null))) fails.push('GRESBの数値が読み込み時に変わった: ' + i); }); }
  const BAD = ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', 'vbscript:x', 'http://f.irbank.net/x.pdf', '//f.irbank.net/x.pdf', 'https://evil.example/x.pdf', 'https://f.irbank.net.evil.example/x.pdf', 'https://f.irbank.net@evil.example/x.pdf', 'https://evil.example\\@f.irbank.net/x', 'https://f.irbank.net:8443/x.pdf', 'https://F.IRBANK.NET/x.pdf', 'https://f.irbank.net/x"onmouseover="alert(1)', 'https://f.irbank.net/ x', 'https://f.irbank.net/\u202e', ' https://f.irbank.net/x', 'https://f.irbank.net', 'blob:https://f.irbank.net/x', 'https://\uff46.irbank.net/x', 'https://f.irbank.net/<script>', 'https://f.irbank.net/' + 'a'.repeat(300), null, undefined, 42, {}, ['https://f.irbank.net/x']];
  for (const u of BAD) ok(RK.srcHost(u) === null, '不正な出典URLを通してしまう: ' + String(u).slice(0, 50));
  ok(RK.srcHost('https://f.irbank.net/pr/20261005/1.pdf') === 'f.irbank.net', '正しい出典URLを通さない'); }
// リポジトリ：サーバー側で動くもの・秘密情報・不要な配布物がないこと
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === 'node_modules' || e.name === '.git' ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const files = walk(ROOT).map((f) => path.relative(ROOT, f));
ok(!files.some((f) => /\.(php\d?|phtml|phar|cgi|pl|asp|aspx|jsp|htaccess|env|pem|key|map|sql|bak)$/i.test(f) || /(^|\/)(composer\.(json|lock)|\.user\.ini|php\.ini|wp-config|\.npmrc)/i.test(f)), 'サーバー側実行ファイル・秘密情報の類がある: ' + files.filter((f) => /\.(php|env|pem|key|map)$/i.test(f)).join(','));
ok(JSON.stringify(fs.readdirSync(path.join(ROOT, 'public')).sort()) === JSON.stringify(['404.html', '_headers', 'index.html', 'robots.txt']), 'public/ に想定外のファイルがある');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
ok(!pkg.dependencies && !pkg.devDependencies, '依存パッケージが追加されている（ビルドと配信は依存ゼロ）');
ok(!Object.keys(pkg.scripts).some((k) => /^(pre|post)?install$|^prepare$/.test(k)), 'install時に実行されるスクリプトがある');
for (const f of files.filter((f) => /\.(js|cjs|mjs|json|html|toml|yml|md|py|txt)$/.test(f) && !/src\/(data|map)\.json$|public\/index\.html$|_icons\.html$/.test(f))) { const t = fs.readFileSync(path.join(ROOT, f), 'utf8'); checks++; if (/(api[_-]?key|secret|passwd|password|token)\s*[:=]\s*['"][^'"]{8,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY/i.test(t)) fails.push(f + ' に秘密情報らしき文字列'); if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.(com|jp|net|org)\b/.test(t) && !/noreply@/.test(t)) fails.push(f + ' にメールアドレス'); }
const p404 = fs.readFileSync(path.join(ROOT, 'public', '404.html'), 'utf8');
ok(!/<script|\son[a-z]+=|https?:\/\//i.test(p404), '404.html にスクリプトや外部参照がある');
// 説明文の数字が実データと一致すること
ok(H.includes(`J-REIT ${RK.CORPS.length}投資法人`), 'meta description の法人数が実データと不一致');
const man = JSON.parse(Buffer.from(/manifest\+json;base64,([A-Za-z0-9+/=]+)/.exec(H)[1], 'base64').toString('utf8'));
ok(man.description.includes(RK.CORPS.length + '投資法人') && man.description.includes(RK.HELD.length + '棟'), 'マニフェストの説明が実データと不一致: ' + man.description);
const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
ok(readme.includes(RK.CORPS.length + '投資法人') && readme.includes(RK.HELD.length + '棟') && readme.includes(RK.RAW.ver), 'READMEの法人数・棟数・DBの版が実データと不一致');
const toml = fs.readFileSync(path.join(ROOT, 'netlify.toml'), 'utf8');
ok(/skip_processing = true/.test(toml) && /publish = "public"/.test(toml), 'netlify.toml の設定が想定と違う');
const ci = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');
const uses = [...ci.matchAll(/uses:\s*(\S+)/g)].map((m) => m[1]);
ok(uses.length >= 2 && uses.every((u) => /^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/.test(u)), 'CIのActionsがコミットSHAで固定されていない: ' + uses.join(','));
ok(/permissions:\s*\n\s*contents: read/.test(ci) && !/npm (ci|install|i)\b/.test(ci.replace(/#.*/g, '')) && !/pull_request_target|secrets\./.test(ci), 'CIの権限・手順が想定と違う');
{ const { execFileSync } = require('child_process'), crypto = require('crypto'); const hash = () => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'public', 'index.html'))).digest('hex'); const h1 = hash(); execFileSync(process.execPath, [path.join(ROOT, 'build.mjs')], { stdio: 'ignore' }); ok(hash() === h1, '同じソースから異なるHTMLが生成される（ビルドが再現可能でない）'); }
report('静的検査（CSP・コード・データ・配布物）', fails, checks);
