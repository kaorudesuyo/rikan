'use strict';
/* 利瞰 RIKAN — 基盤（データ展開・指標計算・統計・DOM生成）
   指標の式はDB「分析ビュー」「法人サマリー」の数式と同一。tests/accuracy で全件を照合している。 */
const RK = (function () {
  const RAW = window.__DATA__;
  const nil = (v) => v === null || v === undefined;
  const div = (a, b) => (nil(a) || nil(b) || b === 0 ? null : a / b);

  /* ---------- 法人 ---------- */
  const CORPS = RAW.corps.map((a, i) => ({ i, id: a[0], code: a[1], name: a[2], type: a[3], sponsor: a[4], period: a[5], end: a[6], level: a[7], short: a[8] }));
  const CORP_BY = new Map(CORPS.map((c) => [c.id, c]));
  const AREAS = RAW.areas;
  const AGE_L = ['10年未満', '10〜20年', '20〜30年', '30〜40年', '40年以上'];
  const SIZE_L = ['1,000坪未満', '1,000〜3,000坪', '3,000〜1万坪', '1万坪以上'];
  const CAS_N = { S: 5, A: 4, 'B+': 3, 'B-': 2, C: 1 };

  /* ---------- 物件 ---------- */
  const K = RAW.keys, DI = RAW.dicts, CERT = DI.cn;
  const PROPS = RAW.rows.map((r) => {
    const o = {};
    for (let i = 0; i < K.length; i++) o[K[i]] = r[i] === undefined ? null : r[i];
    for (const k of ['pf', 'ci', 'ward', 'own', 'nr', 'pm', 'pmg']) o[k] = nil(o[k]) ? null : DI[k][o[k]];
    o.corp = CORPS[o.c];
    o.held = o.st === 0;
    o.tsubo = nil(o.nla) ? null : o.nla * 0.3025;
    o.up = nil(o.av) || nil(o.tsubo) ? null : (o.av * 100) / o.tsubo;          // 鑑定単価 万円/坪
    o.ugl = nil(o.av) || nil(o.bk) ? null : o.av - o.bk;                        // 含み損益 百万円
    o.ugr = nil(o.av) || nil(o.bk) || o.bk === 0 ? null : o.av / o.bk - 1;      // 含み損益率
    o.chg = nil(o.av) || nil(o.ap) || o.ap === 0 ? null : o.av / o.ap - 1;      // 対取得価格騰落率
    const has = !nil(o.lv), mo = 6, ann = has && o.ann === 1;
    o.ncf = nil(o.noi) || nil(o.cap) ? null : o.noi - o.cap;
    o.arev = ann && !nil(o.rev) ? (o.rev * 12) / mo / 1000 : null;              // 年換算 百万円
    o.anoi = ann && !nil(o.noi) ? (o.noi * 12) / mo / 1000 : null;
    o.ancf = ann && !nil(o.ncf) ? (o.ncf * 12) / mo / 1000 : null;
    o.yg = div(o.arev, o.av); o.yn = div(o.anoi, o.av); o.yc = div(o.ancf, o.av); o.yna = div(o.anoi, o.ap);
    o.mg = nil(o.noi) || !o.rev ? null : o.noi / o.rev;                         // NOIマージン
    o.er = nil(o.exp) || !o.rev ? null : o.exp / o.rev;                         // 経費率（償却込）
    o.cx = div(o.cap, o.noi);
    o.rpt = ann && !nil(o.rev) && o.tsubo ? (o.rev * 1000) / mo / o.tsubo : null; // 月坪収入単価 円
    const per = (x, zeroBlank) => (nil(x) || !ann || !o.nla || (zeroBlank && x === 0) ? null : (x * 1000 * 12) / mo / o.nla);
    o.c_out = per(o.x_out); o.c_ut = per(o.x_ut, true); o.c_tx = per(o.x_tx); o.c_rp = per(o.x_rp);
    o.c_ot = nil(o.x_ot) && nil(o.x_in) ? null : per((o.x_ot || 0) + (o.x_in || 0));
    o.sizeB = nil(o.tsubo) ? null : o.tsubo < 1000 ? 0 : o.tsubo < 3000 ? 1 : o.tsubo < 10000 ? 2 : 3;
    o.ageB = nil(o.age) ? null : o.age < 10 ? 0 : o.age < 20 ? 1 : o.age < 30 ? 2 : o.age < 40 ? 3 : 4;
    /* 認証は正式名称（CASBEE-不動産 など）で持つ。種別は名称の先頭で判定する */
    const ce = (o.ce || []).map((c) => ({ name: CERT[c[0]], t: CERT[c[0]].charAt(0), rank: c[1], rn: c[2], zeb: c[3], target: c[4], year: c[5] }));
    o.ce = ce; o.nce = ce.length;
    let cas = null, dbj = null, bels = null;
    for (const c of ce) {
      if (c.t === 'C' && c.rank && (cas === null || CAS_N[c.rank] > CAS_N[cas])) cas = c.rank;
      if (c.t === 'D' && c.rn && (dbj === null || c.rn > dbj)) dbj = c.rn;
      if (c.t === 'B' && c.rn && (bels === null || c.rn > bels)) bels = c.rn;
    }
    o.cas = cas; o.dbj = dbj; o.bels = bels; o.zeb = ce.some((c) => c.zeb);
    o.key = norm(o.n + ' ' + o.pf + o.ad);
    return o;
  });
  const PROP_BY = new Map(PROPS.map((p) => [p.id, p]));
  const HELD = PROPS.filter((p) => p.held);

  /* ---------- デベロッパー（スポンサー）と、その自社保有オフィス ----------
     物件別の時価・稼働率・収支は開示がないため、比べられるのは立地・築年数・階数・帳簿価額に限られる */
  const FL_L = ['9階以下', '10〜19階', '20〜29階', '30階以上'];
  const flBand = (fl) => (nil(fl) ? null : fl < 10 ? 0 : fl < 20 ? 1 : fl < 30 ? 2 : 3);
  const DEVS = RAW.devs.map((a, i) => ({ i, id: a[0], name: a[1], short: a[2], code: a[3], reit: CORP_BY.get(a[4]), period: a[5], end: a[6], fbk: a[7], fmv: a[8], ugr: a[7] ? a[8] / a[7] - 1 : null }));
  const DEV_BY = new Map(DEVS.map((d) => [d.id, d])), DEV_OF = new Map(DEVS.map((d) => [d.reit.id, d]));
  const DK = RAW.dkeys, DD = RAW.ddicts;
  const DPROPS = RAW.drows.map((r) => {
    const o = { isDev: true, held: true };
    for (let i = 0; i < DK.length; i++) o[DK[i]] = r[i] === undefined ? null : r[i];
    for (const k of ['pf', 'ci', 'ward', 'own', 'use', 'basis', 'hold']) o[k] = nil(o[k]) ? null : DD[k][o[k]];
    o.dev = DEVS[o.d];
    o.ppm = nil(o.bk) || !o.gfa ? null : (o.bk * 100) / o.gfa;                 // 延床あたり帳簿価額 万円/㎡（面積の基準が会社により異なる参考値）
    o.ageB = nil(o.age) ? null : o.age < 10 ? 0 : o.age < 20 ? 1 : o.age < 30 ? 2 : o.age < 40 ? 3 : 4;
    o.flB = flBand(o.fl);
    o.same = (o.same || []).map((id) => PROP_BY.get(id)).filter(Boolean);
    o.key = norm(o.n + ' ' + o.pf + o.ad + ' ' + o.dev.short);
    return o;
  });
  const DPROP_BY = new Map(DPROPS.map((p) => [p.id, p]));
  for (const p of PROPS) p.flB = flBand(p.fl);
  /* ---------- 駅と路線 ----------
     最寄り駅は、町丁目の代表点から直線で最も近い駅（1km以内）。番地の位置ではないため目安として扱う */
  const RL = window.__RAIL__;
  const LINES = RL.ln.map((a, i) => ({ i, name: a[0], color: a[1], segs: a[2], reit: [], dev: [] }));
  const STATIONS = RL.st.map((a, i) => ({ i, name: a[0].replace(/\(.+\)$/, ''), lat: a[1], lng: a[2], lines: a[3].map((j) => LINES[j]), reit: [], dev: [] }));
  for (const st of STATIONS) st.key = norm(st.name);
  for (const p of PROPS.concat(DPROPS)) {
    const m = Object.prototype.hasOwnProperty.call(RL.pm, p.id) ? RL.pm[p.id] : null;
    p.sta = m ? STATIONS[m[0]] : null; p.stad = m ? m[1] : null;
    if (p.sta && p.held) { const k = p.isDev ? 'dev' : 'reit'; p.sta[k].push(p); for (const l of p.sta.lines) l[k].push(p); }
  }
  const staText = (p) => (p.sta ? p.sta.name + '駅（約' + NF[0].format(p.stad) + 'm）' + (p.sta.lines.length ? '｜' + p.sta.lines.slice(0, 4).map((l) => l.name).join('・') + (p.sta.lines.length > 4 ? ' ほか' : '') : '') : '1km以内に駅なし');

  /* ---------- GRESB（投資法人×評価年） ----------
     投資法人のポートフォリオ全体に対する評価で、オフィスに限らない。点数は各社とも公表していないため持たない。
     出典URLは、ここに列挙した配信元の https のものだけをリンクにする（データが書き換えられても、他の行き先へは飛ばさない） */
  const SRC_HOSTS = new Set(['assets.minkabu.jp', 'f.irbank.net', 'starasia-reit.com', 'tokyu-reit.co.jp', 'tosei-reit.co.jp', 'uur-sustainability.com', 'www.activia-reit.co.jp', 'www.excellent-reit.co.jp', 'www.heiwa-re.co.jp', 'www.hulic-reit.co.jp', 'www.ichigo-office.co.jp', 'www.mori-hills-reit.co.jp', 'www.nbf-m.com', 'www.nre-mf.co.jp', 'www.tokyu-reit.co.jp']);
  function srcHost(u) {
    if (typeof u !== 'string' || u.length > 200 || !/^https:\/\/[a-z0-9.-]+\/[A-Za-z0-9._~:\/?#\[\]@!$&()*+,;=%-]*$/.test(u)) return null;
    const host = u.slice(8, u.indexOf('/', 8));
    return SRC_HOSTS.has(host) ? host : null;
  }
  const GR = RAW.gresb, GRESB = { year: GR.year, prev: GR.prev, asof: GR.asof, rows: [] };
  for (const r of GR.rows) {
    const o = {}; GR.keys.forEach((k, i) => { o[k] = r[i] === undefined ? null : r[i]; });
    o.corp = CORPS[o.c]; o.status = GR.st[o.st]; o.kind = nil(o.kd) ? null : GR.kd[o.kd];
    if (!srcHost(o.url)) o.url = null;
    /* 数値は範囲の内側だけを通す（星は1〜5、連続年数は1〜60の整数）。図はこの数だけ部品を描くので、想定外の値を描画に渡さない */
    const int = (v, hi) => (Number.isInteger(v) && v >= 1 && v <= hi ? v : null);
    o.s = int(o.s, 5); o.gn = int(o.gn, 60); o.dn = int(o.dn, 60);
    if (o.y === GR.year) o.corp.gr = o; else if (o.y === GR.prev) o.corp.gp = o;
    GRESB.rows.push(o);
  }
  for (const c of CORPS) c.gd = nil(c.gr.s) || nil(c.gp.s) ? null : c.gr.s - c.gp.s;   // 星の前年差（DBの「星数_前年差」と同じ定義）

  /* 片側（デベロッパー保有 または REIT保有）の要約。割合はすべて棟数ベース */
  function side(list) {
    const share = (f, among) => { const l = among ? list.filter(among) : list; return l.length ? l.filter(f).length / l.length : null; };
    const cnt = (f, k) => { const a = new Array(k).fill(0); let t = 0; for (const p of list) { const i = f(p); if (nil(i)) continue; a[i]++; t++; } return a.map((v) => (t ? v / t : 0)); };
    return { n: list.length, bk: sum(list, (p) => p.bk), bkMed: median(list, (p) => p.bk), c5: share((p) => p.ar === 0), age: median(list, (p) => p.age), old: share((p) => p.age >= 30, (p) => !nil(p.age)),
      fl: median(list, (p) => p.fl), tall: share((p) => p.fl >= 20, (p) => !nil(p.fl)), mixA: cnt((p) => p.ar, 6), mixG: cnt((p) => p.ageB, 5), mixF: cnt((p) => p.flB, 4) };
  }

  /* 指定した認証を持つか。持たなければ null、持てば最高ランクの数値（ランクの記載がなければ 0） */
  function certOf(p, name) { let v = null; for (const c of p.ce) if (c.name === name) v = Math.max(v === null ? 0 : v, c.rn || 0); return v; }

  /* ---------- 統計 ---------- */
  function vals(list, f) { const a = []; for (const p of list) { const v = f(p); if (!nil(v) && isFinite(v)) a.push(v); } return a.sort((x, y) => x - y); }
  function quant(sorted, q) {          // 線形補間（Excel QUARTILE.INC と同じ定義）
    if (!sorted.length) return null;
    const h = (sorted.length - 1) * q, lo = Math.floor(h), hi = Math.ceil(h);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (h - lo);
  }
  const median = (list, f) => quant(vals(list, f), 0.5);
  function sum(list, f) { let s = 0; for (const p of list) { const v = f(p); if (!nil(v)) s += v; } return s; }
  function ratio(list, fn, fd, cond) { // Σ分子÷Σ分母（両方が揃う物件のみ）
    let n = 0, d = 0, k = 0;
    for (const p of list) { const a = fn(p), b = fd(p); if (nil(a) || nil(b) || (cond && !cond(p))) continue; n += a; d += b; k++; }
    return { v: d ? n / d : null, n: k };
  }
  /* 法人サマリーと同じ定義の集計（list は保有中の物件） */
  function agg(list) {
    const av = sum(list, (p) => p.av), n = list.length;
    const occ = ratio(list, (p) => (nil(p.occ) ? null : p.nla * p.occ), (p) => (nil(p.occ) ? null : p.nla));
    const yg = ratio(list, (p) => p.arev, (p) => p.av, (p) => !nil(p.yg));
    const yn = ratio(list, (p) => p.anoi, (p) => p.av, (p) => !nil(p.yn));
    const ug = ratio(list, (p) => (p.bk > 0 ? p.av : null), (p) => (p.av > 0 ? p.bk : null));
    const pmK = list.filter((p) => p.pms === 'S' || p.pms === 'T');
    const cert = list.filter((p) => p.nce > 0);
    const ageW = ratio(list, (p) => (nil(p.age) ? null : p.age * p.av), (p) => (nil(p.age) ? null : p.av));
    return {
      n, av, avg: av / Math.max(1, list.filter((p) => p.av > 0).length), nla: sum(list, (p) => p.nla),
      c5: av ? sum(list, (p) => (p.ar === 0 ? p.av : 0)) / av : null,
      tk: av ? sum(list, (p) => (p.rg === 0 ? p.av : 0)) / av : null,
      occ: occ.v, yg: yg.v, ygN: yg.n, yn: yn.v, ynN: yn.n, ugr: nil(ug.v) ? null : ug.v - 1,
      certN: n ? cert.length / n : null, certV: av ? sum(cert, (p) => p.av) / av : null, certK: cert.length,
      pmK: pmK.length, pmS: pmK.length ? pmK.filter((p) => p.pms === 'S').length / pmK.length : null,
      age: ageW.v, old: av ? sum(list, (p) => (p.ageB >= 3 ? p.av : 0)) / av : null,
    };
  }
  /* 構成比（鑑定評価額ベース） */
  function mix(list, f, k) {
    const a = new Array(k).fill(0); let t = 0;
    for (const p of list) { const i = f(p); if (nil(i) || nil(p.av)) continue; a[i] += p.av; t += p.av; }
    return a.map((v) => (t ? v / t : 0));
  }

  /* ---------- 表記 ---------- */
  const ND = '—';
  const nf = (d) => new Intl.NumberFormat('ja-JP', { minimumFractionDigits: d, maximumFractionDigits: d });
  const NF = [nf(0), nf(1), nf(2)];
  const F = {
    n: (v, d) => (nil(v) ? ND : NF[d || 0].format(v)),
    pct: (v, d) => (nil(v) ? ND : NF[nil(d) ? 1 : d].format(v * 100) + '%'),
    spct: (v, d) => (nil(v) ? ND : (v > 0 ? '+' : v < 0 ? '−' : '±') + NF[nil(d) ? 1 : d].format(Math.abs(v) * 100) + '%'),
    oku: (mn) => (nil(mn) ? ND : mn >= 1e6 ? NF[2].format(mn / 1e6) + '兆円' : mn >= 1000 ? NF[0].format(mn / 100) + '億円' : NF[1].format(mn / 100) + '億円'),
    man: (v) => (nil(v) ? ND : NF[0].format(v) + '万円'),
    yen: (v) => (nil(v) ? ND : NF[0].format(v) + '円'),
    m2: (v) => (nil(v) ? ND : NF[0].format(v) + '㎡'),
    tsubo: (v) => (nil(v) ? ND : NF[0].format(v) + '坪'),
    age: (v) => (nil(v) ? ND : '築' + NF[0].format(Math.floor(v)) + '年'),
    ym: (s) => (nil(s) ? ND : s.slice(0, 4) + '年' + parseInt(s.slice(5), 10) + '月'),
    ymd: (s) => (nil(s) ? ND : s.slice(0, 4) + '年' + parseInt(s.slice(5, 7), 10) + '月' + parseInt(s.slice(8), 10) + '日'),
  };
  function norm(s) { return String(s).normalize('NFKC').toLowerCase().replace(/[\s　・･\-‐−ー]/g, ''); }

  /* ---------- DOM生成（HTML文字列の流し込みは一切使わない） ---------- */
  const SVGNS = 'http://www.w3.org/2000/svg';
  function build(e, attrs, kids) {
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (nil(v) || v === false) continue;
      if (k === 'class') e.setAttribute('class', v);
      else if (k === 'text') e.textContent = v;
      else if (k === 'css') { for (const p in v) e.style.setProperty(p, v[p]); }
      else if (k.charCodeAt(0) === 111 && k.charCodeAt(1) === 110) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : String(v));
    }
    const add = (c) => { if (nil(c) || c === false) return; if (Array.isArray(c)) c.forEach(add); else e.appendChild(c.nodeType ? c : document.createTextNode(String(c))); };
    kids.forEach(add);
    return e;
  }
  const h = (tag, attrs, ...kids) => build(document.createElement(tag), attrs, kids);
  /* 中身の差し替え。条件つきの子（false・null）は無視する。素の replaceChildren は false を文字として描いてしまうため、必ずこれを使う */
  const put = (el, ...kids) => { el.textContent = ''; return build(el, null, kids); };
  const s = (tag, attrs, ...kids) => build(document.createElementNS(SVGNS, tag), attrs, kids);
  const ICON = {
    search: 'M10.5 3a7.5 7.5 0 1 0 4.7 13.4l4.2 4.2 1.4-1.4-4.2-4.2A7.5 7.5 0 0 0 10.5 3Zm0 2a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11Z',
    chev: 'M9 5l7 7-7 7-1.4-1.4L13.2 12 7.6 6.4Z',
    back: 'M15 5l-7 7 7 7 1.4-1.4L10.8 12l5.6-5.6Z',
    x: 'M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6 10.6 12 5 6.4Z',
    home: 'M12 3 3 10.2V21h6.5v-6h5v6H21V10.2Zm0 2.6 7 5.6V19h-2.5v-6h-9v6H5v-7.8Z',
    map: 'M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7Zm0 2a5 5 0 0 1 5 5c0 3-3.4 7.7-5 9.8C10.400 16.700 7 12 7 9a5 5 0 0 1 5-5Zm0 2.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5Z',
    area: 'M3 3h8v8H3Zm2 2v4h4V5Zm8-2h8v8h-8Zm2 2v4h4V5ZM3 13h8v8H3Zm2 2v4h4v-4Zm8-2h8v8h-8Zm2 2v4h4v-4Z',
    reit: 'M4 21V7l8-4 8 4v14h-6v-5h-4v5Zm2-2h2v-5h8v5h2V8.200l-6-3-6 3ZM9 9h2v2H9Zm4 0h2v2h-2Z',
    group: 'M2 21V10h7v11Zm2-2h3v-7H4Zm7 2V3h11v18Zm2-2h7V5h-7Zm2-11h3v2h-3Zm0 4h3v2h-3Z',
    comps: 'M12 3 2 8l10 5 10-5Zm0 2.200L17.500 8 12 10.800 6.500 8ZM4 12.300l8 4 8-4v2.200l-8 4-8-4Zm0 4.400 8 4 8-4V19l-8 4-8-4Z',
  };
  /* 外部の資料へのリンク。許可した配信元の https だけを a 要素にし、それ以外は何も作らない。別タブで開き、開いた先からこの画面を操作できないようにする */
  const ext = (url, text) => { const host = srcHost(url); return host ? h('a', { class: 'ext', href: url, target: '_blank', rel: 'noopener noreferrer nofollow external', referrerpolicy: 'no-referrer' }, h('span', { class: 't' }, text), h('span', { class: 'host' }, host), h('span', { class: 'sr' }, '（別のタブで開きます）')) : null; };
  /* 5つの星（n個が灯る）。GRESBの星の数を、文字ではなく形で示す */
  const STAR = 'M12.00 2.60L14.53 9.12L21.51 9.51L16.09 13.93L17.88 20.69L12.00 16.90L6.12 20.69L7.91 13.93L2.49 9.51L9.47 9.12Z';
  const stars = (n, cls) => s('svg', { class: 'stars' + (cls ? ' ' + cls : ''), viewBox: '0 0 128 25', 'aria-hidden': 'true', focusable: 'false' }, [0, 1, 2, 3, 4].map((i) => s('g', { transform: 'translate(' + i * 26 + ',0)' }, s('path', { d: STAR, class: i < (n || 0) ? 'on' : null, css: { '--d': 120 + i * 95 + 'ms' } }))));
  const icon = (name) => s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' }, s('path', { d: ICON[name], fill: 'currentColor', 'fill-rule': 'evenodd' }));

  /* ---------- 色 ---------- */
  const RAMP = [[43, 38, 28], [107, 87, 48], [200, 163, 95], [241, 220, 174]];
  function ramp(t) {                    // 連続量：暗い金 → 明るい金（暗い背景では明るいほど値が大きい）
    t = Math.max(0, Math.min(1, t)) * (RAMP.length - 1);
    const i = Math.min(RAMP.length - 2, Math.floor(t)), f = t - i, a = RAMP[i], b = RAMP[i + 1];
    return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * f) + ',' + Math.round(a[1] + (b[1] - a[1]) * f) + ',' + Math.round(a[2] + (b[2] - a[2]) * f) + ')';
  }
  const ORD5 = ['#f1dcae', '#c8a35f', '#8f7340', '#5d4d2f', '#3a3122'];  // 順序のある区分（築浅→築古、都心→地方）
  const ORD6 = ['#f1dcae', '#d5b575', '#b08e50', '#86693a', '#5d4d2f', '#3a3122'];
  /* 輪（円グラフ）用の順序色：いちばん暗い段でも黒地の上で輪の形が読める明るさ（背景との比 3:1 以上）にとどめる */
  const RING5 = ['#f6e6bd', '#d9b876', '#b99556', '#927642', '#6b5a38'], RING6 = ['#f6e6bd', '#dfc283', '#c5a161', '#a88649', '#8a6f3f', '#6b5a38'];
  const CAT = ['#b98a2e', '#4d88d9', '#d0633d', '#2a9d78', '#8f84e6'];   // 識別用（検証済みの並び順）

  return { RAW, CORPS, CORP_BY, AREAS, AGE_L, SIZE_L, FL_L, PROPS, PROP_BY, HELD, DEVS, DEV_BY, DEV_OF, DPROPS, DPROP_BY, side, STATIONS, LINES, staText, nil, vals, quant, median, sum, ratio, agg, mix, F, ND, norm, h, s, put, icon, ramp, ORD5, ORD6, RING5, RING6, CAT, CERT, certOf, GRESB, srcHost, ext, stars, STAR };
})();
