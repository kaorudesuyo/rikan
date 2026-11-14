#!/usr/bin/env node
/* ローカル確認用の静的サーバー。public/ の外は決して返さず、_headers の内容をそのまま付与する（本番と同じヘッダーで確認できる）。 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve, sep, extname } from 'node:path';
const PUB = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.txt': 'text/plain; charset=utf-8' };
/* ビルドのたびにCSPのハッシュが変わるため、ヘッダーは要求ごとに読み直す */
const headers = () => { const hdr = {}; for (const l of readFileSync(join(PUB, '_headers'), 'utf8').split('\n')) { const m = /^\s{2}([A-Za-z-]+):\s*(.+)$/.exec(l); if (m) hdr[m[1]] = m[2]; } return hdr; };
const port = Number(process.argv[2]) || 8080;
createServer((req, res) => {
  const send = (code, body, type) => { res.writeHead(code, { ...headers(), 'Content-Type': type }); res.end(body); };
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'method not allowed', TYPES['.txt']);
  let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return send(400, 'bad request', TYPES['.txt']); }
  if (p.includes('\0')) return send(400, 'bad request', TYPES['.txt']);
  if (p.endsWith('/')) p += 'index.html';
  const file = resolve(PUB, '.' + p);
  const ok = (file === PUB || file.startsWith(PUB + sep)) && TYPES[extname(file)] && !file.endsWith('_headers') && existsSync(file) && statSync(file).isFile();
  if (!ok) return send(404, readFileSync(join(PUB, '404.html')), TYPES['.html']);
  send(200, req.method === 'HEAD' ? '' : readFileSync(file), TYPES[extname(file)]);
}).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port));
