// 画面固有の集計（相場マトリクス・市場比較・銘柄の構成比・費用）を書き出す。tools/crosscheck.py が Excel から独立に再計算して照合する
const { core } = require('./_load.cjs'); const RK = core(), H = RK.HELD, out = {};
const med = (l, f) => RK.quant(RK.vals(l, f), 0.5);
out.matrix = {}; for (const mk of ['rpt', 'up', 'yn']) for (let a = 0; a < 6; a++) for (let b = 0; b < 5; b++) { const l = H.filter((p) => p.ar === a && p.ageB === b), v = RK.vals(l, (p) => p[mk]); out.matrix[mk + a + b] = [v.length, v.length ? RK.quant(v, 0.5) : null]; }
out.occ = {}; for (let a = 0; a < 6; a++) { const r = RK.ratio(H.filter((p) => p.ar === a), (p) => (p.occ == null ? null : p.nla * p.occ), (p) => (p.occ == null ? null : p.nla)); out.occ[a] = r.v; }
const c5 = H.filter((p) => p.ar === 0); out.home = { occ5: RK.agg(c5).occ, rent5: med(c5, (p) => p.rpt), gain: RK.sum(H, (p) => p.ugl) };
out.city = {}; for (const ci of ['港区', '大阪市', '横浜市', '福岡市']) { const l = H.filter((p) => p.ci === ci); out.city[ci] = [l.length, med(l, (p) => p.rpt), med(l, (p) => p.yn), med(l, (p) => p.up)]; }
out.corp = {}; for (const c of RK.CORPS) { const l = H.filter((p) => p.c === c.i), a = RK.agg(l); out.corp[c.id] = { old: a.old, mixA: RK.mix(l, (p) => p.ar, 6), mixG: RK.mix(l, (p) => p.ageB, 5), mixS: RK.mix(l, (p) => p.sizeB, 4), cost: ['c_out', 'c_ut', 'c_tx', 'c_rp'].map((k) => { const v = RK.vals(l, (p) => p[k]); return v.length >= 3 ? RK.quant(v, 0.5) : null; }) }; }
// 系列画面：デベロッパー側とREIT側の要約（Excelから独立に再計算して照合する）
out.group = {}; for (const d of RK.DEVS) { const f = (x) => [x.n, x.bk, x.bkMed, x.c5, x.age, x.old, x.fl, x.tall].concat(x.mixA, x.mixG, x.mixF); out.group[d.id] = { reit: d.reit.id, dev: f(RK.side(RK.DPROPS.filter((p) => p.d === d.i))), re: f(RK.side(H.filter((p) => p.corp === d.reit))) }; }
// GRESB：星の段ごとの銘柄数、前年から変わった銘柄、グリーンスターの取得数（GRESB評価シートから独立に数え直して照合する）
{ const C = RK.CORPS, n = (f) => C.filter(f).length; out.gresb = { year: RK.GRESB.year, tiers: [5, 4, 3, 2, 1].map((s) => n((c) => c.gr.s === s)), unk: n((c) => c.gr.s == null), gs: n((c) => c.gr.gs), up: C.filter((c) => c.gd > 0).map((c) => c.id), dn: C.filter((c) => c.gd < 0).map((c) => c.id), same: n((c) => c.gd === 0), discA: n((c) => c.gr.d === 'A'), per: Object.fromEntries(C.map((c) => [c.id, [c.gr.s, c.gr.gn, c.gr.d, c.gr.dn, c.gp.s, c.gr.dt || null]])) }; }
// 座標の検査：各物件の点が、その市区町村の境界の内側（または境界から300m以内）にあること
const map = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'map.json'), 'utf8')).m;
const arcs = map.arcs.map((a) => { const o = []; let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; o.push([x * map.s[0] + map.t[0], y * map.s[1] + map.t[1]]); } return o; });
const rings = (g) => g.a.flatMap((poly) => poly.map((r) => r.flatMap((i) => (i < 0 ? arcs[~i].slice().reverse() : arcs[i]))));
const inside = (pt, rs) => { let c = false; for (const r of rs) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c; } return c; };
const distM = (pt, rs) => { let d = 1e9; const kx = 111320 * Math.cos(pt[1] * Math.PI / 180), ky = 110940; for (const r of rs) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const ax = (r[j][0] - pt[0]) * kx, ay = (r[j][1] - pt[1]) * ky, bx = (r[i][0] - pt[0]) * kx, by = (r[i][1] - pt[1]) * ky, dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0; d = Math.min(d, Math.hypot(ax + t * dx, ay + t * dy)); } return d; };
const G = new Map(map.g.map((g) => [g.p + g.n, rings(g)])); out.geo = { n: 0, inside: 0, near: 0, bad: [] };
for (const p of RK.PROPS.concat(RK.DPROPS)) { const rs = G.get(p.pf + p.ward); out.geo.n++; if (!rs) { out.geo.bad.push(p.id + ' 境界なし ' + p.ward); continue; } if (inside([p.lng, p.lat], rs)) out.geo.inside++; else { const d = distM([p.lng, p.lat], rs); if (d < 300) out.geo.near++; else out.geo.bad.push(p.id + ' ' + p.ward + ' から' + Math.round(d) + 'm外'); } }
require('fs').writeFileSync(require('path').join(__dirname, 'crosscheck.json'), JSON.stringify(out));
console.log(`${out.geo.bad.length ? 'NG' : 'OK'}  座標検査: ${out.geo.n}件中、市区町村の境界の内側 ${out.geo.inside}、境界から300m以内 ${out.geo.near}、外れ ${out.geo.bad.length}`); out.geo.bad.slice(0, 10).forEach((b) => console.log('   - ' + b)); if (out.geo.bad.length) process.exit(1);
