// 正確性：アプリが計算する全指標を、DB v3.2 の数式結果（分析ビュー・法人サマリー・README）と突合する
const { core, report } = require('./_load.cjs');
const exp = require('./expected.json');
const RK = core(), fails = []; let checks = 0;
const near = (a, b) => (a == null && b == null) || (a != null && b != null && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)));
const eq = (label, a, b) => { checks++; if (!(typeof b === 'string' || b === null && typeof a !== 'number' ? (a ?? null) === (b ?? null) : near(a, b))) fails.push(`${label}: アプリ=${a} DB=${b}`); };
const SZ = ['1_1,000坪未満', '2_1,000〜3,000坪', '3_3,000〜1万坪', '4_1万坪以上'], AG = ['1_10年未満', '2_10〜20年', '3_20〜30年', '4_30〜40年', '5_40年以上'];
// 1) 物件ごと（全物件×24項目）
if (RK.PROPS.length !== Object.keys(exp.view).length) fails.push('物件数が一致しません');
for (const p of RK.PROPS) {
  const e = exp.view[p.id]; if (!e) { fails.push(p.id + ' がDBにありません'); continue; }
  const mine = [p.ugr, p.chg, p.up, p.arev, p.anoi, p.yg, p.yn, p.yc, p.yna, p.mg, p.er, p.cx, p.rpt, p.c_out, p.c_ut, p.c_tx, p.c_rp, p.nce, p.dbj, p.bels];
  const names = ['含み損益率', '対取得価格騰落率', '鑑定単価', '年換算収入', '年換算NOI', '粗利回り', 'NOI利回り', 'NCF利回り', 'NOI利回り(取得)', 'NOIマージン', '経費率', 'CAPEX対NOI', '月坪収入単価', '外注委託費/㎡', '水道光熱費/㎡', '公租公課/㎡', '修繕費/㎡', '認証数', 'DBJ', 'BELS'];
  mine.forEach((v, i) => eq(p.id + ' ' + names[i], v, e[i]));
  eq(p.id + ' 規模帯', p.sizeB == null ? null : SZ[p.sizeB], e[20]); eq(p.id + ' 築年帯', p.ageB == null ? null : AG[p.ageB], e[21]);
  eq(p.id + ' CASBEE', p.cas, e[22]); eq(p.id + ' ZEB', p.zeb ? '有' : null, e[23]);
}
// 2) 法人ごと（法人サマリーと同じ定義）
const sn = ['物件数', '鑑定評価額合計', '1物件平均鑑定額', '賃貸可能面積合計', '都心5区比率', '東京圏比率', '稼働率', '粗利回り算定数', '粗利回り', 'NOI算定数', 'NOI利回り', '含み損益率', '認証保有率(件数)', '認証保有率(鑑定額)', 'PM判明数', 'スポンサー系PM比率'];
const row = (held, all) => { const a = RK.agg(held); return [a.n, a.av, a.avg, RK.sum(all, (p) => p.nla), a.c5, a.tk, a.occ, a.ygN, a.yg, a.ynN, a.yn, a.ugr, a.certN, a.certV, a.pmK, a.pmS]; };
for (const c of RK.CORPS) { const all = RK.PROPS.filter((p) => p.c === c.i); row(all.filter((p) => p.held), all).forEach((v, i) => eq(c.id + ' ' + sn[i], v, exp.summ[c.id][i])); }
row(RK.HELD, RK.PROPS).forEach((v, i) => eq('全体 ' + sn[i], v, exp.summ['全体'][i]));
// 3) READMEの総括値
eq('法人数', RK.CORPS.length, exp.readme.corps); eq('保有中の物件数', RK.HELD.length, exp.readme.held);
eq('鑑定評価額合計(兆円)', RK.sum(RK.PROPS, (p) => p.av) / 1e6, exp.readme.av);
eq('粗利回り算定物件', RK.PROPS.filter((p) => p.yg != null).length, exp.readme.gross);
eq('費用内訳まで開示', RK.PROPS.filter((p) => p.lv === 'A').length, exp.readme.a);
eq('環境認証の件数', RK.sum(RK.PROPS, (p) => p.nce), exp.readme.cert);
// 3') デベロッパー：マスタの数式（収録物件数・延床合計・帳簿価額合計・都心5区の物件数・含み益率）と、物件ごとの築年数・延床あたり帳簿価額
for (const d of RK.DEVS) { const l = RK.DPROPS.filter((p) => p.d === d.i), e = exp.dev[d.id], gfa = l.some((p) => p.gfa != null) ? RK.sum(l, (p) => p.gfa) : null;
  eq(d.id + ' 収録物件数', l.length, e[0]); eq(d.id + ' 延床面積合計', gfa, e[1]); eq(d.id + ' 帳簿価額合計', RK.sum(l, (p) => p.bk), e[2]); eq(d.id + ' 都心5区の物件数', l.filter((p) => p.ar === 0).length, e[3]); eq(d.id + ' 含み益率', d.ugr, e[4]);
  const s = RK.side(l); eq(d.id + ' 棟数(side)', s.n, e[0]); eq(d.id + ' 都心5区割合(side)', s.c5, e[3] / e[0]); }
if (RK.DPROPS.length !== Object.keys(exp.dprop).length) fails.push('デベロッパー物件数が一致しません');
for (const p of RK.DPROPS) { const e = exp.dprop[p.id]; eq(p.id + ' 築年数', p.age, e[0]); eq(p.id + ' 延床あたり帳簿価額', p.ppm, e[1]);
  checks += 3; if (p.lat == null || p.lat < 24 || p.lat > 46) fails.push(p.id + ' 座標なし'); if (!/^D-[A-Z]{3}-\d{2}$/.test(p.id)) fails.push(p.id + ' IDの形式'); if (p.dev.reit !== RK.CORP_BY.get(p.dev.reit.id)) fails.push(p.id + ' 関連REIT'); }
// 3'') 最寄り駅：記録された距離が座標から計算した距離と合い、もっと近い駅が他にないこと（1km以内）
{ const dist = (a, b, c, d) => Math.hypot((b - d) * 111320 * Math.cos(((a + c) / 2) * Math.PI / 180), (a - c) * 110940); let n = 0;
  for (const p of RK.PROPS.concat(RK.DPROPS)) { let best = null, bd = 1e9; for (const st of RK.STATIONS) { const m = dist(p.lat, p.lng, st.lat, st.lng); if (m < bd) { bd = m; best = st; } }
    checks += 2; if (p.sta) { n++; if (Math.abs(dist(p.lat, p.lng, p.sta.lat, p.sta.lng) - p.stad) > 20) fails.push(p.id + ' 最寄り駅までの距離'); if (bd < p.stad - 20) fails.push(p.id + ' もっと近い駅がある: ' + best.name); } else if (bd < 980) fails.push(p.id + ' 1km以内に駅があるのに未割当'); }
  eq('最寄り駅のある物件数', n, RK.PROPS.concat(RK.DPROPS).filter((p) => p.sta).length); eq('駅ごとのREIT棟数の合計', RK.STATIONS.reduce((a, st) => a + st.reit.length, 0), RK.HELD.filter((p) => p.sta).length); }
// 3''') GRESB：DBの数式結果（法人サマリー・分析ビューの「GRESB星数」、GRESB評価シートの「星数_前年差」）と突合する
{ const g = exp.gresb, G = RK.GRESB; eq('GRESBの行数', G.rows.length, g.n); eq('GRESBの行数（法人×2評価年）', G.rows.length, RK.CORPS.length * 2);
  for (const c of RK.CORPS) { eq(c.id + ' GRESB星数（法人サマリー）', c.gr.s, g.summ[c.id]); eq(c.id + ' 星数_前年差', c.gd, g.diff[c.id]);
    checks += 4; if (c.gr.y !== G.year || c.gp.y !== G.prev || c.gr.corp !== c) fails.push(c.id + ' GRESBの評価年・法人の対応');
    for (const o of [c.gr, c.gp]) { if (!(o.s === null || [1, 2, 3, 4, 5].includes(o.s))) fails.push(c.id + ' 星数の値域'); if (o.st === 4 && (o.s !== null || o.gs !== null || o.url !== null)) fails.push(c.id + ' 未確認の行に値がある'); if (o.gn !== null && o.gs === null) fails.push(c.id + ' グリーンスターの連続年数だけがある'); }
    if (c.gr.gn !== null && c.gp.gn !== null && c.gr.gn !== c.gp.gn + 1) fails.push(c.id + ' グリーンスターの連続年数が前年＋1でない'); }
  for (const p of RK.PROPS) eq(p.id + ' GRESB星数（分析ビュー）', p.corp.gr.s, g.view[p.id]); }
// 4) 値域と整合（単位の取り違え・添字ずれの検出）
for (const p of RK.PROPS) {
  checks += 5;
  if (p.occ != null && (p.occ < 0 || p.occ > 1)) fails.push(p.id + ' 稼働率が0〜1の外');
  if (p.yn != null && (p.yn < 0 || p.yn > 0.12)) fails.push(p.id + ' NOI利回りが想定外 ' + p.yn);
  if (p.lat == null || p.lat < 24 || p.lat > 46 || p.lng < 123 || p.lng > 146) fails.push(p.id + ' 座標が国内の外');
  if (!/^[A-Z]{3}-[A-Z0-9]{1,5}$/.test(p.id)) fails.push(p.id + ' IDの形式');
  if (p.anoi != null && p.arev != null && p.anoi > p.arev * 1.0001) fails.push(p.id + ' NOIが収入を超過');
}
report('正確性（DBの数式結果との突合）', fails, checks);
