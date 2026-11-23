#!/usr/bin/env node
/**
 * 利瞰 RIKAN — ビルドスクリプト
 *
 * src/ の各パートを結合して public/index.html（外部依存ゼロの単一ファイル）を生成する。
 * インラインのスクリプトとスタイルは SHA-256 で許可し、'unsafe-inline' と 'unsafe-eval' は使わない。
 *
 *   node build.mjs          … ビルド
 *   node build.mjs --check  … 生成物のCSPハッシュ整合を検証（デプロイ前の確認用）
 *
 * ※ public/index.html を直接編集するとハッシュが一致しなくなり、画面が表示されません。必ず src/ を編集してビルドしてください。
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC = join(ROOT, 'src');
const OUT = join(ROOT, 'public');
const read = (f) => readFileSync(join(SRC, f), 'utf8');
const sha256 = (s) => "'sha256-" + createHash('sha256').update(s, 'utf8').digest('base64') + "'";

/* JSON を <script> 内に安全に埋め込む：HTMLパーサに解釈されうる文字をすべて Unicode エスケープする */
function embedJSON(raw) {
  const safe = JSON.stringify(JSON.parse(raw))
    .replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  if (/<\/script|<!--/i.test(safe)) throw new Error('データ埋め込みの検証に失敗しました');
  return safe;
}

const MARK = '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><polygon points="50.00,10.00 88.04,37.64 73.51,82.36 26.49,82.36 11.96,37.64" fill="none" stroke="#c8a35f" stroke-opacity=".55" stroke-width="4"/><polygon points="50.00,28.00 70.92,43.20 62.93,67.80 37.07,67.80 29.08,43.20" fill="none" stroke="#c8a35f" stroke-opacity=".3" stroke-width="3"/><line x1="50" y1="50" x2="50.00" y2="10.00" stroke="#c8a35f" stroke-opacity=".28" stroke-width="2.4"/><line x1="50" y1="50" x2="88.04" y2="37.64" stroke="#c8a35f" stroke-opacity=".28" stroke-width="2.4"/><line x1="50" y1="50" x2="73.51" y2="82.36" stroke="#c8a35f" stroke-opacity=".28" stroke-width="2.4"/><line x1="50" y1="50" x2="26.49" y2="82.36" stroke="#c8a35f" stroke-opacity=".28" stroke-width="2.4"/><line x1="50" y1="50" x2="11.96" y2="37.64" stroke="#c8a35f" stroke-opacity=".28" stroke-width="2.4"/><polygon points="50.00,13.20 70.92,43.20 68.34,75.24 40.13,63.59 24.13,41.59" fill="#c8a35f" fill-opacity=".26" stroke="#c8a35f" stroke-width="6" stroke-linejoin="round"/></svg>';
const SPLASH = '<div id="splash" role="status" aria-label="利瞰を起動しています">' + MARK + '<div class="spname">利瞰</div><div class="spsub">RIKAN</div></div>';

/* アイコンは継承。マニフェストの説明文だけ、収録データから作り直す */
function icons(data) {
  const held = data.rows.filter((r) => r[data.keys.indexOf('st')] === 0).length;
  return read('_icons.html').replace(/(<link rel="manifest" href="data:application\/manifest\+json;base64,)([A-Za-z0-9+/=]+)(")/, (_, a, b64, c) => {
    const m = JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));
    m.name = '利瞰 RIKAN'; m.short_name = '利瞰';
    m.description = `J-REIT ${data.corps.length}投資法人が保有するオフィスビル${held}棟を、地図・相場・銘柄・査定から確かめるアプリ`;
    return a + Buffer.from(JSON.stringify(m), 'utf8').toString('base64') + c;
  }).trim();
}

function build() {
  const dataRaw = read('data.json'), data = JSON.parse(dataRaw);
  let head = read('01_head.html').replace('<!--ICONS-->', icons(data));
  const body = read('02_body.html').replace('<!--SPLASH-->', SPLASH).replace('<!--MARK-->', MARK);
  if (/<!--(ICONS|SPLASH|MARK)-->/.test(head + body)) throw new Error('差し込み位置が残っています');
  if (/\sstyle\s*=/.test(head + body)) throw new Error('style属性は使えません（CSPで遮断されます）');
  const scripts = [
    'window.__DATA__=' + embedJSON(dataRaw) + ';window.__MAP__=' + embedJSON(read('map.json')) + ';window.__RAIL__=' + embedJSON(read('rail.json')) + ';',
    read('10_core.js'), read('20_map.js'), read('30_ui.js'), read('40_views.js'),
  ];
  for (const s of scripts.slice(1)) {
    if (/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\s*\(|new Function|setAttribute\(\s*['"]style/.test(s)) throw new Error('禁止している書き方が含まれています（innerHTML・eval など）');
    if (/<\/script/i.test(s)) throw new Error('スクリプト内に </script が含まれています');
    if (/\.replaceChildren\((?!\))/.test(s)) throw new Error('replaceChildren に子を渡さないでください（false が文字として表示されます）。RK.put を使います');
  }
  const style = /<style>([\s\S]*?)<\/style>/.exec(head);
  if (!style) throw new Error('<style> が見つかりません');

  const base = [
    "default-src 'none'",
    `script-src ${scripts.map(sha256).join(' ')}`,     // この5本以外のスクリプトは一切実行されない
    `style-src ${sha256(style[1])}`,                    // このスタイルシート以外は適用されない
    "style-src-attr 'none'",
    "img-src data:",
    "manifest-src data:",
    "font-src 'none'",
    "connect-src 'none'",                               // 外部への通信を全面禁止
    "form-action 'none'",
    "base-uri 'none'",
    "object-src 'none'",
    "worker-src 'none'",
    "frame-src 'none'",
    "media-src 'none'",
    "require-trusted-types-for 'script'",               // DOMへのHTML文字列の流し込みをブラウザ側で禁止
    "trusted-types 'none'",
  ];
  const metaCsp = base.join('; ');                                                  // frame-ancestors は meta では無効なのでヘッダーのみ
  const headerCsp = base.concat(["frame-ancestors 'none'", 'upgrade-insecure-requests']).join('; ');
  const meta = `<meta http-equiv="Content-Security-Policy" content="${metaCsp}">\n`;
  const headWithCSP = head.replace('<meta charset="UTF-8">', '<meta charset="UTF-8">\n' + meta);
  if (headWithCSP === head) throw new Error('CSPメタタグの挿入位置が見つかりません');

  const html = headWithCSP + body + scripts.map((s) => '<script>' + s + '</script>\n').join('') + '</body>\n</html>\n';
  if (!existsSync(OUT)) mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'index.html'), html, 'utf8');
  writeFileSync(join(OUT, '_headers'), headers(headerCsp), 'utf8');
  verify(html);
  console.log(`build: public/index.html  ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB`);
}

function headers(csp) {
  return `# 自動生成（build.mjs）。手で編集しないこと。
/*
  Content-Security-Policy: ${csp}
  Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  Permissions-Policy: accelerometer=(), autoplay=(), browsing-topics=(), camera=(), clipboard-read=(), clipboard-write=(), display-capture=(), encrypted-media=(), fullscreen=(), geolocation=(), gyroscope=(), hid=(), idle-detection=(), interest-cohort=(), magnetometer=(), microphone=(), midi=(), payment=(), publickey-credentials-get=(), screen-wake-lock=(), serial=(), usb=(), xr-spatial-tracking=()
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: require-corp
  Cross-Origin-Resource-Policy: same-origin
  Origin-Agent-Cluster: ?1
  X-DNS-Prefetch-Control: off
  X-Permitted-Cross-Domain-Policies: none
  Cache-Control: public, max-age=0, must-revalidate
`;
}

/* 生成物の検証：HTML内のスクリプト・スタイルのハッシュが、CSPに書かれたものと完全に一致すること */
function verify(html) {
  const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)[1];
  const inScripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const inStyles = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]);
  if (inScripts.length !== 5 || inStyles.length !== 1) throw new Error(`script/style の数が想定と違います（${inScripts.length}/${inStyles.length}）`);
  for (const s of inScripts.concat(inStyles)) if (!csp.includes(sha256(s))) throw new Error('CSPハッシュが一致しません');
  if (/<script[^>]+src=|<link[^>]+href="(?!data:)|<img|<iframe|<object|<embed|<form|javascript:|\son[a-z]+\s*=/i.test(html.replace(/<script>[\s\S]*?<\/script>/g, ''))) throw new Error('許可していない要素・属性がHTMLに含まれています');
  if (/unsafe-inline|unsafe-eval|\*/.test(csp)) throw new Error('CSPに緩い指定が含まれています');
}

if (process.argv.includes('--check')) { verify(readFileSync(join(OUT, 'index.html'), 'utf8')); console.log('check: CSPハッシュ整合 OK'); }
else build();
