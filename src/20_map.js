'use strict';
/* 利瞰 RIKAN — 地図エンジン（外部タイル・外部通信なし。境界データを自前で描画する）
   座標系：X = 経度 − 137、Y = −(メルカトル緯度 − 基準)。数値を小さく保ち、拡大時の誤差を抑える。 */
RK.geo = (function () {
  const D = window.__MAP__, R = Math.PI / 180;
  const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * R) / 2)) / R;
  const M0 = merc(36);
  const wx = (lng) => lng - 137, wy = (lat) => -(merc(lat) - M0);
  const latOf = (y) => (2 * Math.atan(Math.exp((M0 - y) * R)) - Math.PI / 2) / R;
  /* 細部の間引き。日本全体が入るほど引いた倍率では、1画素より細かい折れ曲がりを省いた形を使う（市区町村の線の点の数が約1/5〜1/2になる）。
     段階は倍率 30・60・120 まで用の3つ＋元の形。各段階の誤差は、その段階の上限の倍率でも 0.4 画素以内なので、段階が替わっても形は変わって見えない
     （元のデータがすでに粗いので、街まで寄った倍率では元の形をそのまま使う） */
  const LOD = [30, 60, 120], lodOf = (k) => (k <= LOD[0] ? 0 : k <= LOD[1] ? 1 : k <= LOD[2] ? 2 : 3);
  function simplify(a, tol) {
    const n = a.length / 2; if (n <= 2) return a;
    const keep = new Uint8Array(n), st = [0, n - 1], t2 = tol * tol; keep[0] = keep[n - 1] = 1;
    while (st.length) { const j = st.pop(), i = st.pop(); if (j - i < 2) continue;
      const ax = a[i * 2], ay = a[i * 2 + 1], bx = a[j * 2] - ax, by = a[j * 2 + 1] - ay, l2 = bx * bx + by * by; let md = -1, mi = -1;
      for (let q = i + 1; q < j; q++) { const px = a[q * 2] - ax, py = a[q * 2 + 1] - ay; let d; if (l2 === 0) d = px * px + py * py; else { const u = Math.max(0, Math.min(1, (px * bx + py * by) / l2)), ex = px - u * bx, ey = py - u * by; d = ex * ex + ey * ey; } if (d > md) { md = d; mi = q; } }
      if (md > t2) { keep[mi] = 1; st.push(i, mi, mi, j); } }
    let m = 0; for (let i = 0; i < n; i++) m += keep[i]; const out = new Float32Array(m * 2); let o = 0;
    for (let i = 0; i < n; i++) if (keep[i]) { out[o++] = a[i * 2]; out[o++] = a[i * 2 + 1]; } return out;
  }
  function unpack(pk) {
    const arcs = pk.arcs.map((a) => {
      const out = new Float32Array(a.length); let x = 0, y = 0;
      for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; out[i] = wx(x * pk.s[0] + pk.t[0]); out[i + 1] = wy(y * pk.s[1] + pk.t[1]); }
      return out;
    });
    const all = new Path2D();
    const tiers = LOD.map((kk) => arcs.map((a) => simplify(a, 0.4 / kk))).concat([arcs]);   /* 段階ごとの弧（最後が元の形） */
    /* 境界線は弧ごとに1回だけ引く（面ごとに引くと、隣り合う面の境を2回引くことになる） */
    const ab = arcs.map((a) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < a.length; i += 2) { if (a[i] < x0) x0 = a[i]; if (a[i] > x1) x1 = a[i]; if (a[i + 1] < y0) y0 = a[i + 1]; if (a[i + 1] > y1) y1 = a[i + 1]; } return [x0, y0, x1, y1]; });
    const lines = tiers.map((T) => T.map((a) => { const p = new Path2D(); p.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 2) p.lineTo(a[i], a[i + 1]); return p; }));
    const mesh = lines.map((L) => { const p = new Path2D(); for (const q of L) p.addPath(q); return p; });
    const ringTo = (path, T, ring) => { let first = true; for (const ai of ring) { const a = T[ai < 0 ? ~ai : ai], n = a.length / 2; for (let j = 0; j < n; j++) { const q = ai < 0 ? n - 1 - j : j; if (first) { path.moveTo(a[q * 2], a[q * 2 + 1]); first = false; } else path.lineTo(a[q * 2], a[q * 2 + 1]); } } path.closePath(); };
    const geoms = pk.g.map((g) => {
      const path = new Path2D(); let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9, best = 0, lx = 0, ly = 0;
      for (const poly of g.a) for (const ring of poly) {
        let first = true, rx0 = 1e9, ry0 = 1e9, rx1 = -1e9, ry1 = -1e9;
        for (const ai of ring) {
          const a = arcs[ai < 0 ? ~ai : ai], n = a.length / 2;
          for (let j = 0; j < n; j++) {
            const q = ai < 0 ? n - 1 - j : j, x = a[q * 2], y = a[q * 2 + 1];
            if (first) { path.moveTo(x, y); all.moveTo(x, y); first = false; } else { path.lineTo(x, y); all.lineTo(x, y); }
            if (x < rx0) rx0 = x; if (x > rx1) rx1 = x; if (y < ry0) ry0 = y; if (y > ry1) ry1 = y;
          }
        }
        path.closePath(); all.closePath();
        const ar = (rx1 - rx0) * (ry1 - ry0);
        if (ar > best) { best = ar; lx = (rx0 + rx1) / 2; ly = (ry0 + ry1) / 2; }
        if (rx0 < bx0) bx0 = rx0; if (rx1 > bx1) bx1 = rx1; if (ry0 < by0) by0 = ry0; if (ry1 > by1) by1 = ry1;
      }
      /* 段階ごとの面（塗り用）。元の形の面 path は、当たり判定と選択中の輪郭に使う */
      const lod = LOD.map((_, ti) => { const p = new Path2D(); for (const poly of g.a) for (const ring of poly) ringTo(p, tiers[ti], ring); return p; }).concat([path]);
      return { n: g.n, p: g.p, path, lod, b: [bx0, by0, bx1, by1], lx, ly };
    });
    return { geoms, all, lines, mesh, ab };
  }
  const muni = unpack(D.m), pref = unpack(D.p);
  const wardBy = new Map(muni.geoms.map((g) => [g.p + g.n, g]));
  const CITY = [['東京', 139.767, 35.681], ['大阪', 135.5, 34.69], ['名古屋', 136.9, 35.17], ['福岡', 130.4, 33.59], ['札幌', 141.35, 43.06], ['仙台', 140.87, 38.26], ['広島', 132.46, 34.39], ['横浜', 139.63, 35.45]];
  const PRESET = { 全国: [137.6, 37.4, 0], 東京都心: [139.745, 35.672, 2600], 横浜: [139.63, 35.455, 2400], 名古屋: [136.9, 35.172, 2600], 大阪: [135.5, 34.69, 2600], 福岡: [130.41, 33.59, 2800], 札幌: [141.352, 43.063, 2800], 仙台: [140.875, 38.262, 2800] };
  /* 路線（線）と駅（点）。路線の形状は差分で持っているので、世界座標の Path2D に展開しておく */
  const Q = window.__RAIL__.q;
  const rail = RK.LINES.map((l) => {
    const segs = l.segs.map((sg) => { const out = new Float32Array(sg.length); let qx = 0, qy = 0; for (let i = 0; i < sg.length; i += 2) { qx += sg[i]; qy += sg[i + 1]; out[i] = wx(qx / Q); out[i + 1] = wy(qy / Q); } return out; });
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const a of segs) for (let i = 0; i < a.length; i += 2) { if (a[i] < x0) x0 = a[i]; if (a[i] > x1) x1 = a[i]; if (a[i + 1] < y0) y0 = a[i + 1]; if (a[i + 1] > y1) y1 = a[i + 1]; }
    const mk = (S) => { const p = new Path2D(); for (const a of S) { p.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 2) p.lineTo(a[i], a[i + 1]); } return p; };
    const path = mk(segs), lod = LOD.map((kk) => mk(segs.map((a) => simplify(a, 0.4 / kk)))).concat([path]);
    return { path, lod, color: l.color, b: [x0, y0, x1, y1] };
  });
  for (const st of RK.STATIONS) { st.x = wx(st.lng); st.y = wy(st.lat); }
  return { wx, wy, latOf, muni, pref, wardBy, CITY, PRESET, rail, lodOf };
})();

RK.MapView = function (canvas, opt) {
  const G = RK.geo, nil = RK.nil; let ctx = canvas.getContext('2d');
  opt = opt || {};
  let W = 0, H = 0, dpr = 1, raf = 0, anim = null, alive = true;
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const view = { x: 0.6, y: G.wy(37.4), k: 20 };
  let dots = [], colorOf = null, areaColor = null, selected = null, selWard = null, selSta = null, railOn = true;
  const staN = opt.staCount || ((st) => st.reit.length);            /* その駅を最寄りとするビルの数（駅の印の大きさに使う） */
  const RAIL_K = 320, STA_K = opt.ambient ? 3500 : 1100;   /* 背景として流す地図では、駅の印は十分に寄ったときだけ出す */
  const KMIN = 12, KMAX = 42000, MUNI_K = 170;

  /* 光のにじみ（夜景の灯り）— 1枚だけ作って使い回す */
  const glow = document.createElement('canvas'); glow.width = glow.height = 64;
  (function () { const g = glow.getContext('2d'), rg = g.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, 'rgba(236,213,164,.30)'); rg.addColorStop(0.4, 'rgba(200,163,95,.09)'); rg.addColorStop(1, 'rgba(200,163,95,0)'); g.fillStyle = rg; g.fillRect(0, 0, 64, 64); })();

  /* デベロッパー保有ビルの灯りは、青白いにじみで区別する */
  const glowB = document.createElement('canvas'); glowB.width = glowB.height = 64;
  (function () { const g = glowB.getContext('2d'), rg = g.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, 'rgba(160,200,255,.30)'); rg.addColorStop(0.4, 'rgba(110,160,235,.09)'); rg.addColorStop(1, 'rgba(110,160,235,0)'); g.fillStyle = rg; g.fillRect(0, 0, 64, 64); })();
  /* にじみは、貼る大きさに近い絵を使う（大きな絵を小さく貼ると、動かしたときにちらつく） */
  const shrink = (src, n) => { const c = document.createElement('canvas'); c.width = c.height = n; c.getContext('2d').drawImage(src, 0, 0, n, n); return c; };
  const glows = [glow, shrink(glow, 32), shrink(glow, 16)], glowsB = [glowB, shrink(glowB, 32), shrink(glowB, 16)];
  const lbuf = document.createElement('canvas'), lctx = lbuf.getContext('2d'); let bs = 1;
  /* 丸（デベロッパー保有はひし形）の絵。色・大きさ（0.25px刻み）・形ごとに一度だけ作る */
  const sprites = new Map();
  function dotSprite(c, r, dev) {
    const q = Math.max(1, Math.round(r * 4)), key = (c || '') + '|' + q + (dev ? 'd' : ''); let sp = sprites.get(key);
    if (!sp) { const rr = q / 4, h = Math.ceil(rr * (dev ? 1.18 : 1) + 1.5), cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = cv.height = Math.ceil(h * 2 * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.beginPath(); if (dev) { const e = rr * 1.18; g.moveTo(h, h - e); g.lineTo(h + e, h); g.lineTo(h, h + e); g.lineTo(h - e, h); g.closePath(); } else g.arc(h, h, rr, 0, 6.2832);
      g.lineWidth = 1; if (c) { g.fillStyle = c; g.fill(); g.strokeStyle = 'rgba(7,7,8,.85)'; g.stroke(); } else { g.fillStyle = 'rgba(7,7,8,.7)'; g.fill(); g.strokeStyle = 'rgba(138,143,152,.75)'; g.stroke(); }
      if (sprites.size > 2600) sprites.clear(); cv.h = h; cv.rr = rr; sprites.set(key, sp = cv); }
    return sp;
  }
  const sizeOf = opt.size || ((p) => p.av);

  function setData(list) {
    dots = list.filter((p) => !nil(p.lat)).map((p) => ({ p, x: G.wx(p.lng), y: G.wy(p.lat), s: Math.sqrt((sizeOf(p) || 600) / 1000) }));
    dots.sort((a, b) => b.s - a.s); ver++; invalidate();
  }
  const sx = (x) => (x - view.x) * view.k + W / 2, sy = (y) => (y - view.y) * view.k + H / 2;
  const zf = () => Math.max(0.5, Math.min(2.4, 0.5 + Math.log10(view.k / 20) * 0.5));
  const rad = (d, z) => (1.15 + d.s * 0.5) * z;

  /* 倍率で出入りする層（市区町村の境界・路線・駅・地名）は、しきい値で急に切り替えず、倍率の幅の中でなだらかに濃くする。
     視点が街から街へ移るあいだに、線や文字が「ぱっと出る・消える」ことがなくなる */
  const fade = (a, b, v) => { const u = Math.max(0, Math.min(1, Math.log(v / a) / Math.log(b / a))); return u * u * (3 - 2 * u); };
  const mix = (a, b, u) => a + (b - a) * u, FONT = '-apple-system,BlinkMacSystemFont,"Hiragino Sans","Noto Sans JP",sans-serif';
  const RHO = 1.42;   /* 引き具合（大きいほど深く引いてから寄る） */
  /* 速さの配分：はじめの約1/3でなめらかに速さを上げ、中ほどは一定の速さで進み、終わりの約1/3でなめらかに落とす。
     速さの上げ下げは5次の曲線（加速度が0から始まり0で終わる）。山なりの配分より最高速が約2割低く、引きから寄りへ切り替わる中ほどが穏やかになる */
  const EA = 0.34, ramp = (x) => x * x * x * x * (x * x - 3 * x + 2.5);
  const ease = (u) => (u < EA ? EA * ramp(u / EA) : u > 1 - EA ? 1 - EA - EA * ramp((1 - u) / EA) : EA / 2 + (u - EA)) / (1 - EA);
  const sm = (v) => { const u = Math.max(0, Math.min(1, v)); return u * u * (3 - 2 * u); };
  let fl = 1;   /* 移動中に文字を沈める係数（1＝通常、0＝消す）。重なりを避けて置く文字は、動いているあいだ出たり消えたりして目につくため */
  let pad = 0;  /* 文字を置く範囲の内側の余白。下絵を画面より広く描くとき、画面の外に置いた文字が画面の中の文字を押しのけないようにする */
  let used = [], stas = [];

  /* 都市名（引いたときに出る）。置き場所が倍率によらず一定の高さなので、下絵には入れず、毎コマ描く */
  function cityNames(mul) {
    const k = view.k, aC = (opt.ambient ? 1 - fade(80, 170, k) : 1 - fade(300, 620, k)) * mul; if (aC <= 0.01) return;
    const z = zf(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '11px ' + FONT; ctx.fillStyle = 'rgb(138,143,152)';
    for (const c of G.CITY) { const a = 0.7 * aC * (c[0] === '横浜' ? fade(45, 80, k) : 1); if (a > 0.01) { ctx.globalAlpha = a; ctx.fillText(c[0], sx(G.wx(c[1])), sy(G.wy(c[2])) - 12 - z * 4); } }
    ctx.globalAlpha = 1;
  }

  /* 地図の「下の層」：陸地・境界・路線・地名・駅の印・灯りのにじみ。lab＝重なりを避けて置く文字の濃さ、city＝都市名を描くか */
  function* underG(lab, city) {
    const k = view.k, z = zf();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#070708'; ctx.fillRect(0, 0, W, H);
    ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * (W / 2 - view.x * k), dpr * (H / 2 - view.y * k));
    const vx0 = view.x - W / 2 / k, vx1 = view.x + W / 2 / k, vy0 = view.y - H / 2 / k, vy1 = view.y + H / 2 / k;
    const vis = (b) => b[2] >= vx0 && b[0] <= vx1 && b[3] >= vy0 && b[1] <= vy1;
    /* 陸地と境界は、画面に入っている都道府県・市区町村だけを描く */
    const aM = fade(MUNI_K * 0.62, MUNI_K * 1.65, k);
    const ti = G.lodOf(k);
    /* 線の本数が多いときは1本の道にまとめて引く。どちらで引くかは「画面の中」の本数で決める（余白つきの下絵でも、止まっているときと同じ引き方になる） */
    const ix0 = vx0 + pad / k, ix1 = vx1 - pad / k, iy0 = vy0 + pad / k, iy1 = vy1 - pad / k;
    const border = function* (S) { const seen = []; let m = 0; for (let i = 0; i < S.ab.length; i++) { const b = S.ab[i]; if (vis(b)) { seen.push(i); if (b[2] >= ix0 && b[0] <= ix1 && b[3] >= iy0 && b[1] <= iy1) m++; } } if (m > 520) ctx.stroke(S.mesh[ti]); else { const L = S.lines[ti]; for (let i = 0; i < seen.length; i++) { ctx.stroke(L[seen[i]]); if (i % 140 === 139) yield; } } yield; };
    ctx.fillStyle = '#121315'; for (const g of G.pref.geoms) if (vis(g.b)) ctx.fill(g.lod[ti], 'evenodd');
    yield;
    if (aM > 0.004) {
      if (areaColor) { let n = 0; ctx.globalAlpha = 0.2 * aM; for (const g of G.muni.geoms) { if (!vis(g.b)) continue; const c = areaColor.get(g.p + g.n); if (c) { ctx.fillStyle = c; ctx.fill(g.lod[ti], 'evenodd'); if (++n % 40 === 0) yield; } } yield; }
      ctx.globalAlpha = aM; ctx.lineWidth = 1 / k; ctx.strokeStyle = '#2b2d32'; yield* border(G.muni);
      ctx.globalAlpha = 1;
      if (selWard && vis(selWard.b)) { ctx.lineWidth = 2 / k; ctx.strokeStyle = '#ecd5a4'; ctx.stroke(selWard.path); }
    }
    ctx.lineWidth = mix(0.8, 1.4, aM) / k; ctx.strokeStyle = 'rgb(' + Math.round(mix(43, 68, aM)) + ',' + Math.round(mix(45, 71, aM)) + ',' + Math.round(mix(50, 78, aM)) + ')';
    yield* border(G.pref);
    const aR = railOn ? fade(RAIL_K * 0.6, RAIL_K * 1.7, k) : 0;
    if (aR > 0.004) {
      ctx.lineJoin = 'bevel'; ctx.lineWidth = mix(1.1, 1.6, fade(2000, 3400, k)) / k; ctx.globalAlpha = (opt.ambient ? 0.24 : 0.44) * aR;
      let nr = 0; for (const l of G.rail) { if (vis(l.b)) { ctx.strokeStyle = l.color; ctx.stroke(l.lod[ti]); if (++nr % 30 === 0) yield; } } yield;
      ctx.globalAlpha = 1;
      if (selSta) { ctx.lineWidth = 3.2 / k; for (const l of selSta.lines) { ctx.strokeStyle = G.rail[l.i].color; ctx.stroke(G.rail[l.i].path); } }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    /* 地名：寄ると市区町村名、引くと都市名。入れ替わりは重ねてなだらかに */
    used = []; const aW = fade(300, 620, k);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '11px ' + FONT;
    if (aW * lab > 0.01) {
      ctx.fillStyle = 'rgb(138,143,152)'; ctx.globalAlpha = (opt.ambient ? 0.42 : 0.82) * aW * lab;
      for (const g of G.muni.geoms) {
        if (!vis(g.b) || g.n === '所属未定地') continue;
        const x = sx(g.lx), y = sy(g.ly), nm = g.n.replace(/^.+市(?=.+区$)/, ''), w = nm.length * 11 + 6;
        if ((g.b[2] - g.b[0]) * k < w * 0.8 || x < pad || x > W - pad || y < pad || y > H - pad) continue;
        if (used.some((u) => Math.abs(u[0] - x) < (u[2] + w) / 2 && Math.abs(u[1] - y) < 14)) continue;
        used.push([x, y, w]); ctx.fillText(nm, x, y);
      }
      ctx.globalAlpha = 1;
    }
    if (city) cityNames(1);
    yield;

    /* 駅：四角い印。そこを最寄りとするビルが多いほど大きく、明るい */
    stas = [];
    const aS = railOn ? fade(STA_K * 0.72, STA_K * 1.35, k) : 0; ctx.globalAlpha = aS;
    if (aS > 0.004) {
      /* 同じ見た目の印は、1本の道にまとめて塗る・縁取る（駅ごとに描くと、寄ったときに数千回の描画になる） */
      const grp = [[], [], []];
      for (const st of RK.STATIONS) {
        const x = sx(st.x), y = sy(st.y); if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue;
        const n = staN(st), r = n ? 2.3 + Math.min(3.4, Math.sqrt(n) * 0.72) : 1.5;
        grp[st === selSta ? 2 : n ? 1 : 0].push(x - r, y - r, r * 2); stas.push([st, x, y, r, n]);
      }
      for (let i = 0; i < 3; i++) { const a = grp[i]; if (!a.length) continue; ctx.beginPath(); for (let j = 0; j < a.length; j += 3) ctx.rect(a[j], a[j + 1], a[j + 2], a[j + 2]);
        ctx.fillStyle = '#0a0a0a'; ctx.fill(); ctx.lineWidth = i ? 1.4 : 1; ctx.strokeStyle = i === 2 ? '#ffffff' : i ? 'rgba(232,230,225,.92)' : 'rgba(138,143,152,.5)'; ctx.stroke(); }
    }
    ctx.globalAlpha = 1; yield;
    /* 灯りのにじみ：粗い別のキャンバスにまとめて重ね、最後に1回だけ本体へ加算する（ぼけた光なので粗くても見た目は同じ。塗る画素は約1/4） */
    if (dots.length) {
      const L = LB, lc = L.c, bw = Math.max(1, Math.round(W * bs)), bh = Math.max(1, Math.round(H * bs));
      if (L.cv.width < bw || L.cv.height < bh) { L.cv.width = Math.max(L.cv.width, bw); L.cv.height = Math.max(L.cv.height, bh); L.x1 = 0; } else if (L.x1 > L.x0) lc.clearRect(L.x0, L.y0, L.x1 - L.x0, L.y1 - L.y0);   /* 前に描いた範囲だけを消す。大きさは足りないときだけ広げる */
      lc.globalCompositeOperation = 'lighter'; let a0 = 1e9, b0 = 1e9, a1 = -1e9, b1 = -1e9, ng = 0;
      for (const d of dots) { const x = sx(d.x), y = sy(d.y), r = rad(d, z) * 3.4 + 3; if (x < -r || x > W + r || y < -r || y > H + r) continue; if (++ng % 220 === 0) yield; const s = r * 2 * bs, set = d.p.isDev ? glowsB : glows, px = (x - r) * bs, py = (y - r) * bs;
        lc.drawImage(s > 40 ? set[0] : s > 20 ? set[1] : set[2], px, py, s, s); if (px < a0) a0 = px; if (py < b0) b0 = py; if (px + s > a1) a1 = px + s; if (py + s > b1) b1 = py + s; }
      L.x0 = Math.max(0, Math.floor(a0) - 1); L.y0 = Math.max(0, Math.floor(b0) - 1); L.x1 = Math.min(bw, Math.ceil(a1) + 1); L.y1 = Math.min(bh, Math.ceil(b1) + 1);
      if (L.x1 > L.x0 && L.y1 > L.y0) { ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(L.cv, L.x0, L.y0, L.x1 - L.x0, L.y1 - L.y0, L.x0 / bs, L.y0 / bs, (L.x1 - L.x0) / bs, (L.y1 - L.y0) / bs); ctx.globalCompositeOperation = 'source-over'; }   /* 灯りのある範囲だけを本体へ加算する */
    }
  }

  function under(lab, city) { const g = underG(lab, city); while (!g.next().done); }

  /* 灯りの丸：色と大きさごとに一度だけ描いた小さな絵を、貼るだけにする。
     soft＝動いている最中か。止まっているときは0.25px刻みの絵をそのまま貼る（くっきり）。動いているあいだは絵を伸び縮みさせて、大きさを切れ目なく変える（刻みの切り替わりでちらつかない） */
  function lights(soft) {
    if (!dots.length) return; const z = zf();
    for (const d of dots) {
      const x = sx(d.x), y = sy(d.y); if (x < -30 || x > W + 30 || y < -30 || y > H + 30) continue;
      const r = rad(d, z), c = colorOf ? colorOf(d.p) : '#c8a35f';
      if (soft) { const sp = dotSprite(c, Math.pow(2, Math.round(Math.log2(r) * 4) / 4), !!d.p.isDev), e = sp.h * r / sp.rr; ctx.drawImage(sp, x - e, y - e, e * 2, e * 2); }   /* 動いているあいだ：大きさを約19%刻みで用意した絵を、ちょうどの大きさに伸び縮みさせて貼る（絵を作り直さない） */
      else { const sp = dotSprite(c, r, !!d.p.isDev); ctx.drawImage(sp, x - sp.h, y - sp.h, sp.h * 2, sp.h * 2); }
    }
  }

  /* 「上の層」：選択中の印（毎コマ描く）と、駅名（灯りの上に重ねる） */
  function ring() {
    if (!selected) return;
    const d = dots.find((q) => q.p === selected); if (!d) return;
    const z = zf(), x = sx(d.x), y = sy(d.y), r = rad(d, z), ph = still ? 0.35 : (performance.now() % 1900) / 1900;
    ctx.beginPath(); ctx.arc(x, y, r + 4.5, 0, 6.2832); ctx.lineWidth = 2; ctx.strokeStyle = '#ffffff'; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r + 6 + ph * 16, 0, 6.2832); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(236,213,164,' + (0.7 * (1 - ph)).toFixed(3) + ')'; ctx.stroke();
    if (!still && !(anim && anim.run)) invalidate();
  }
  const staAlpha = (k) => { const kL = opt.ambient ? 4000 : 3000; return fade(kL * 0.8, kL * 1.3, k) * (railOn ? fade(STA_K * 0.72, STA_K * 1.35, k) : 0); };
  function staNames(mul) {
    const k = view.k, aL = staAlpha(k) * mul, aMinor = fade(7500, 11000, k); if (!stas.length || aL <= 0.01) return;
    ctx.font = '500 10.5px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    stas.sort((a, b) => b[4] - a[4]);
    for (const [st, x, y, r, n] of stas) {
      const al = aL * (n || st === selSta ? 1 : aMinor); if (al < 0.01) continue;   /* ビルのない駅の名前は、さらに寄ってから */
      if (pad && (x < pad - 20 || x > W - pad + 20 || y < pad - 20 || y > H - pad + 20)) continue;   /* 余白つきの絵でも、画面の中の駅名の選び方が変わらないように */
      const w = st.name.length * 10.5 + 8, ly = y - r - 9;
      if (used.some((u) => Math.abs(u[0] - x) < (u[2] + w) / 2 && Math.abs(u[1] - ly) < 13)) continue;
      used.push([x, ly, w]); ctx.globalAlpha = al; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(7,7,8,.9)'; ctx.strokeText(st.name, x, ly); ctx.fillStyle = st === selSta ? '#ffffff' : n ? 'rgba(232,230,225,.92)' : 'rgba(138,143,152,.8)'; ctx.fillText(st.name, x, ly);
    }
    ctx.globalAlpha = 1;
  }
  const moved = () => { if (opt.onMove) opt.onMove(view.x + 137, G.latOf(view.y), view.k); };
  /* 1コマをすべて描き直す（下絵が使えないときの描き方） */
  function drawLive() { under(fl, true); lights(0); ring(); staNames(fl); moved(); }

  const clampK = (k) => Math.max(KMIN, Math.min(KMAX, k));
  function natK() { return clampK(Math.min(W / 17, H / 19)); }

  /* ── 絵（下絵）──
     地図は、いったん別のキャンバスに描いた「絵」を画面に貼って見せる。
     ・止まっているとき：いまの視点で描いた1枚（文字入り・画面と同じ細かさ）を等倍で貼り、灯りの丸と選択の印を載せる
     ・動いているとき：手元の絵を拡大・縮小・移動して貼る。陸地・境界・路線を描き直さないので、1コマの手間が小さく、線や光が小数点以下の位置まで連続して動く
     ・絵が画面を覆えなくなった・伸ばしすぎたら描き直し、古い絵から新しい絵へ溶かして替える（ぱっと切り替えない） */
  const pool = [];
  const LBmain = { cv: lbuf, c: lctx, x0: 0, y0: 0, x1: 0, y1: 0 }, LBoff = (() => { const cv = document.createElement('canvas'); return { cv, c: cv.getContext('2d'), x0: 0, y0: 0, x1: 0, y1: 0 }; })();
  let LB = LBmain, film = null, ver = 0, played = 0, lived = 0, cur = null, xf = null, snap = true, lastMove = 0, lvw = [0, 0, 0], wake = 0, zm = null, ch = null, shots = 0, syncs = 0;
  const SC = document.createElement('canvas'), sc = SC.getContext('2d'), WC = document.createElement('canvas'); WC.width = WC.height = 300;
  const inUse = (b) => b === cur || (xf && xf.from === b) || (zm && zm.B === b) || (film && film.bufs.indexOf(b) >= 0);
  const drop = (b) => { if (!b || inUse(b) || (job && job.b === b)) return; for (const key of ['cv', 'lv']) if (b[key]) { give(b[key]); b[key] = null; } };
  const sigOf = () => [view.x, view.y, view.k, W, H, dpr, ver].join('|');
  /* 画面と同じ細かさ・文字入りの絵。まわりに余白をつける（余白×画素の倍率を偶数にして、画素の位置を画面と合わせる）。余白の縁はぼかして消す */
  function mkS(x, y, k, frac, fef) {
    const M = Math.ceil(Math.min(W, H) * frac * dpr / 2) * 2 / dpr, pw = Math.ceil((W + 2 * M) * dpr), ph = Math.ceil((H + 2 * M) * dpr);
    return { x: x - (W / 2 + M) / k, y: y - (H / 2 + M) / k, k, q: dpr, w: W + 2 * M, h: H + 2 * M, pw, ph, dw: pw / dpr, dh: ph / dpr, M, fe: fef ? Math.min(M, Math.min(W, H) * fef) : M, pad: 0 };
  }
  /* キャンバスの出し入れ。同じ大きさのものは、作り直さずにそのまま使う（確保と消去の手間を省く）。使い終えたものは4枚までそのまま取っておき、残りは大きさを0にして解放する */
  const take = (pw, ph) => { for (let i = pool.length - 1; i >= 0; i--) if (pool[i].width === pw && pool[i].height === ph) return pool.splice(i, 1)[0]; const c = pool.shift() || document.createElement('canvas'); c.width = pw; c.height = ph; return c; };
  const give = (c) => { let kept = 0; for (const p of pool) if (p.width) kept++; if (kept >= 4) c.width = c.height = 0; if (pool.length < 48) pool.push(c); };
  /* 1枚を描く：視点・大きさ・細かさを一時的に差し替えて、「下の層」を別のキャンバスへ。文字入りの絵は、駅名を別の1枚（灯りの上に重ねる層）に描く */
  const enter = (b, c, lb) => { const s = [ctx, W, H, dpr, bs, view.x, view.y, view.k, LB, pad, used, stas]; ctx = c; W = b.w; H = b.h; dpr = b.q; bs = Math.max(b.q / 2, Math.min(b.q, 0.5)); view.x = b.x + b.w / 2 / b.k; view.y = b.y + b.h / 2 / b.k; view.k = b.k; LB = lb; pad = b.pad || 0; return s; };
  const leave = (s) => { ctx = s[0]; W = s[1]; H = s[2]; dpr = s[3]; bs = s[4]; view.x = s[5]; view.y = s[6]; view.k = s[7]; LB = s[8]; pad = s[9]; used = s[10]; stas = s[11]; };
  const open = (b) => { const cv = b.cv = take(b.pw, b.ph), c = cv.getContext('2d'); if (!c || cv.width !== b.pw || cv.height !== b.ph) throw new Error('canvas'); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; shots++; return c; };
  /* 駅名の層（灯りの上に重ねる）。enter のあと、下の層を描き終えてから呼ぶ。namesA＝層を用意する、namesB＝文字を描く */
  const namesA = (b) => { if (!(b.M && stas.length && staAlpha(b.k) > 0.01)) return null; const lv = b.lv = take(b.pw, b.ph), lc = lv.getContext('2d'); if (!lc) return null; lc.setTransform(1, 0, 0, 1, 0, 0); lc.globalAlpha = 1; lc.globalCompositeOperation = 'source-over'; lc.clearRect(0, 0, b.pw, b.ph); return lc; };
  const namesB = (lc) => { if (!lc) return; ctx = lc; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); staNames(1); };
  /* 縁をぼかして消しておく（動いている最中に絵の端が画面に入っても、境目が線にならない）。掛けるのは縁の帯だけ */
  const feather = (b, g) => {
    if (!g) return; const fw = Math.max(1, Math.min(Math.floor(Math.min(b.pw, b.ph) * 0.49), Math.round(b.fe * b.q)));
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in';
    for (const [x0, y0, x1, y1, rx, ry, rw, rh] of [[0, 0, fw, 0, 0, 0, fw, b.ph], [b.pw, 0, b.pw - fw, 0, b.pw - fw, 0, fw, b.ph], [0, 0, 0, fw, 0, 0, b.pw, fw], [0, b.ph, 0, b.ph - fw, 0, b.ph - fw, b.pw, fw]]) { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, '#000'); g.save(); g.beginPath(); g.rect(rx, ry, rw, rh); g.clip(); g.fillStyle = gr; g.fillRect(rx, ry, rw, rh); g.restore(); }   /* この重ね方は、塗った形の外側も消す決まりなので、帯の中だけに切り抜いてから塗る */
    g.globalCompositeOperation = 'source-over';
  };
  const flush = (cv) => { if (cv) WC.getContext('2d').drawImage(cv, 0, 0, 4, 4); };   /* いままでの描画を、いま仕上げさせる（描画をためておく方式のブラウザでも、あとでまとめて待たされない） */
  /* 一度に描く（止まっているとき・動き出す前） */
  function shot(b) { syncs++; const c = open(b), s = enter(b, c, LBoff); let lc = null; try { under(b.M ? 1 : 0, !!b.M); lc = namesA(b); namesB(lc); } finally { leave(s); } feather(b, c); feather(b, lc); flush(b.cv); flush(b.lv); b.done = true; return b; }
  /* 時間を分けて描く（動いている最中）。1コマにつき1区切りずつ、画面を描いたあとの空き時間に進める。描いているあいだも、画面は手元の絵で動き続ける */
  const LBjob = (() => { const cv = document.createElement('canvas'); return { cv, c: cv.getContext('2d'), x0: 0, y0: 0, x1: 0, y1: 0 }; })();
  let job = null, jraf = 0;
  function stopJob() { const j = job; job = null; if (j) drop(j.b); }
  function build(b, cb, key) { stopJob(); let c; try { c = open(b); } catch (e) { cb(null); return; } job = { b, c, it: null, ph: 0, lc: null, used: [], stas: [], cb, key }; kick(); }
  function kick() { if (jraf || !job || !alive) return; jraf = requestAnimationFrame(() => { jraf = 0; setTimeout(work, 0); }); }
  function work() {
    /* 1区切り描くごとに、その分をすぐ仕上げさせて（flush）、かかった時間を測る。軽い区切りが続くときだけ、同じコマでもう1区切り進める（合計で約4ミリ秒まで） */
    const t0 = performance.now();
    while (job && alive) {
      const j = job, b = j.b; let bad = false, fin = false;
      const s = enter(b, j.c, LBjob); used = j.used; stas = j.stas;
      try {
        if (j.ph === 0) { if (!j.it) j.it = underG(b.M ? 1 : 0, !!b.M); if (j.it.next().done) j.ph = 1; }
        else if (j.ph === 1) { j.lc = namesA(b); j.ph = j.lc ? 2 : 3; }
        else if (j.ph === 2) { namesB(j.lc); j.ph = 3; }
        else if (j.ph === 3) { feather(b, j.c); j.ph = j.lc ? 4 : 5; }
        else if (j.ph === 4) { feather(b, j.lc); j.ph = 5; }
        else fin = true;
      } catch (e) { bad = true; }
      j.used = used; j.stas = stas; leave(s);
      if (bad) { if (job === j) job = null; drop(b); j.cb(null); break; }
      flush(b.cv); if (j.ph > 2) flush(b.lv);
      if (fin) { if (job === j) job = null; b.done = true; j.cb(b); break; }
      if (performance.now() - t0 > 4) break;
    }
    kick();
  }
  const stamp = (b, x, y, k, v) => { if (v === undefined) v = ver; b.sig = [x, y, k, W, H, dpr, v].join('|'); b.ver = v; b.wh = W + '|' + H + '|' + dpr; return b; };
  /* 余白の取り方。操作する地図は、動かし始めてすぐに描き直しが入らないよう、まわりを広く（短辺の18%まで。うち外側5%をぼかす）描いておく。
     画素が多くなりすぎる大きな画面では余白を詰める。背景として流す地図（冒頭の夜景）は、画面の5%だけ */
  const margin = () => { if (opt.ambient) return [0.05, 0]; const m = Math.min(W, H), px = W * H * dpr * dpr; let f = 0.18; while (f > 0.07 && px * (1 + 2 * f * m / W) * (1 + 2 * f * m / H) > 6.5e6) f -= 0.02; return [f, 0.05]; };
  const still1 = (x, y, k) => { const g = margin(), b = mkS(x, y, k, g[0], g[1]); b.pad = b.M; return b; };
  const sharp = (x, y, k) => stamp(shot(still1(x, y, k)), x, y, k);
  /* 動いている最中に描き直す絵。引いている最中なら、いまより広い範囲を（その分粗く）描いておき、続けて引いても描き直さずに済むようにする */
  function roughB() {
    const dk = Math.log(view.k / (lvw[2] || view.k)), kc = clampK(view.k * (dk < -0.0015 ? 0.6 : 1)), g = margin(), b = mkS(view.x, view.y, kc, Math.max(0.14, g[0]), 0.05), lim = (b.M - b.fe) * 0.6 / kc, ax = (view.x - lvw[0]) * 12, ay = (view.y - lvw[1]) * 12;
    b.x += Math.max(-lim, Math.min(lim, ax)); b.y += Math.max(-lim, Math.min(lim, ay));   /* 動いている向きへ少し先回りする */
    b.sig = null; b.ver = ver; b.wh = W + '|' + H + '|' + dpr; return b;
  }
  const rough = () => shot(roughB());
  function swap(b, ms) { const old = cur, f = xf && xf.from; xf = null; cur = b; if (old && old !== b && ms && !still) xf = { from: old, t0: -1, ms }; drop(f); drop(old); }
  /* その絵の「ぼかしていない部分」が、いまの画面を覆っているか */
  const lead = (b) => { const s = view.k / b.k, e = b.fe * s, l = (b.x - view.x) * view.k + W / 2, t = (b.y - view.y) * view.k + H / 2; return Math.min(-(l + e), -(t + e), l + b.w * s - e - W, t + b.h * s - e - H); };   /* 画面の端から、絵の「ぼかしていない部分」の端までの余裕（負＝覆えていない） */
  const covers = (b) => lead(b) >= -0.5;
  const usable = (b) => { const s = view.k / b.k; return s <= 2.4 && s >= 0.42 && covers(b); };
  /* 「拡大・縮小しながら半透明で貼る」と、同じ色どうしでも色が1段ずれる描画方式かどうかを、小さな試し描きで一度だけ調べる（GPUで描く環境ではずれない） */
  const biased = () => {
    if (RK.MapView.biased === undefined) { let r = false; try { const mk = () => { const c = document.createElement('canvas'); c.width = c.height = 300; return c; }, a = mk(), b = mk(), ga = a.getContext('2d'), gb = b.getContext('2d');
      ga.fillStyle = gb.fillStyle = 'rgb(18,19,21)'; ga.fillRect(0, 0, 300, 300); gb.fillRect(0, 0, 300, 300); for (const al of [0.9, 0.5, 0.1]) { gb.globalAlpha = al; gb.drawImage(a, -10.3, -7.7, 390, 390); }
      const p = gb.getImageData(150, 150, 1, 1).data; r = p[0] !== 18 || p[1] !== 19 || p[2] !== 21; a.width = a.height = b.width = b.height = 0; } catch (e) { r = false; } RK.MapView.biased = r; }
    return RK.MapView.biased;
  };
  let twoOff = false;   /* 2段に分けて重ねる方式が、この端末では1コマに収まらなかった → 以後は使わない */
  const two = () => !twoOff && (opt.two !== undefined ? !!opt.two : biased() && W * H * dpr * dpr <= 1.3e6);
  /* 1コマを組み立てる：絵を下から順に貼り、都市名・灯りの丸・選択の印・駅名の層を載せる。L＝[[絵, 濃さ], …]
     濃さを変えて重ねる絵の貼り方は2通り。ふつうは、濃さを指定してそのまま貼る（いちばん軽い）。
     色が1段ずれる描画方式（上の biased）の端末では、重ね始めと重ね終わりに全体の明るさがわずかに跳ねるので、いったん画面と同じ大きさの下敷きに「そのままの濃さ」で貼り、それを等倍で重ねる（同じ色どうしを重ねた結果が、必ず同じ色になる） */
  function compose(L, soft, city, two2) {
    const k = view.k, blit = (c, cv, b) => { const s = k / b.k; c.drawImage(cv, (b.x - view.x) * k + W / 2, (b.y - view.y) * k + H / 2, b.dw * s, b.dh * s); };
    const over1 = (b, a) => { ctx.globalAlpha = a; blit(ctx, b.cv, b); ctx.globalAlpha = 1; };
    const over2 = (b, a) => { if (SC.width !== canvas.width || SC.height !== canvas.height) { SC.width = canvas.width; SC.height = canvas.height; } else { sc.setTransform(1, 0, 0, 1, 0, 0); sc.clearRect(0, 0, SC.width, SC.height); }
      sc.setTransform(dpr, 0, 0, dpr, 0, 0); blit(sc, b.cv, b); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = a; ctx.drawImage(SC, 0, 0); ctx.globalAlpha = 1; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    L = L.filter((x) => x[0] && x[0].done);
    let i0 = 0; for (let i = L.length - 1; i > 0; i--) if (L[i][1] >= 0.997 && covers(L[i][0])) { i0 = i; break; }   /* 全面を覆う絵より下は描かない */
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = '#070708'; ctx.fillRect(0, 0, W, H);
    for (let i = i0; i < L.length; i++) { const b = L[i][0], a = L[i][1]; if (a <= 0.003 || !b.cv) continue; if (a >= 0.997) blit(ctx, b.cv, b); else (two2 ? over2 : over1)(b, a); }
    if (city > 0.01) cityNames(city);
    lights(soft); ring();
    for (let i = 0; i < L.length; i++) { const b = L[i][0], a = L[i][1]; if (b.lv && a > 0.003) { ctx.globalAlpha = Math.min(1, a); blit(ctx, b.lv, b); } }
    ctx.globalAlpha = 1; moved();
  }
  const SETTLE = 130;
  /* いまの視点（または行き先）の絵を、時間を分けて描いてもらう。描き上がったら、手元の絵から溶かして替える */
  function want(x, y, k, fade) {
    const v0 = ver, key = [x, y, k, v0].join('|'); if (job && job.key === key) return;
    build(still1(x, y, k), (b) => { if (!b) { snap = true; invalidate(); return; } stamp(b, x, y, k, v0); if (usable(b) && !(anim && anim.run)) swap(b, fade); else drop(b); invalidate(); }, key);
  }
  function wantRough() {
    if (job && job.key === 'r') return;
    build(roughB(), (b) => { if (!b) return; if (!(anim && anim.run) && (usable(b) || !cur || lead(b) > lead(cur))) swap(b, 110); else drop(b); invalidate(); }, 'r');
  }
  function draw(t) {
    raf = 0; if (!alive || !W || (anim && anim.run)) return;
    const now = typeof t === 'number' ? t : performance.now(), sig = sigOf(), wh = W + '|' + H + '|' + dpr;
    try {
      if (!cur || snap || cur.wh !== wh) { stopJob(); swap(sharp(view.x, view.y, view.k), 0); snap = false; }
      else if (cur.sig !== sig) {
        if (view.x !== lvw[0] || view.y !== lvw[1] || view.k !== lvw[2]) lastMove = now;
        const s = view.k / cur.k, ld = lead(cur), m = Math.min(W, H);
        if (cur.ver !== ver) want(view.x, view.y, view.k, 160);                             /* 色分けや選択が変わった：描き上がったら溶かして替える */
        else if (now - lastMove >= SETTLE && !ch) want(view.x, view.y, view.k, 150);        /* 動きが止まった：くっきりした絵を描いて、溶かして替える */
        else {
          if (ld < -0.3 * m || s > 3.4 || s < 0.3) { stopJob(); swap(rough(), 110); }       /* 手元の絵が大きく外れた：その場で描き直す */
          else if (ld < 0.06 * m || s > 2.1 || s < 0.62 || (view.k < lvw[2] * 0.9985 && cur.k > view.k * 0.8)) wantRough();   /* 引き始めたら、すぐに広い範囲の絵を描き始める */                       /* 外れそう・伸ばしすぎになりそう：先に次の絵を描き始める */
          clearTimeout(wake); wake = setTimeout(invalidate, Math.max(16, SETTLE + 8 - (now - lastMove)));
        }
      }
    } catch (e) { cur = null; drawLive(); return; }   /* キャンバスを確保できないときは、これまでどおり描く */
    lvw = [view.x, view.y, view.k];
    let L = [[cur, 1]], mov = cur.sig !== sig;
    if (xf) { if (xf.t0 < 0) xf.t0 = now; const p = sm((now - xf.t0) / xf.ms); if (p >= 1) { const f = xf.from; xf = null; drop(f); } else { L = [[xf.from, 1], [cur, p]]; mov = true; invalidate(); } }
    compose(L, mov ? 1 : 0, 0, L.length > 1 && two());
  }
  function invalidate() { if (!raf && alive) raf = requestAnimationFrame(draw); }
  const drawNow = (t) => { if (raf) { cancelAnimationFrame(raf); raf = 0; } draw(t); };
  function resize() {
    const r = canvas.getBoundingClientRect(); if (!r.width || !r.height) return;
    if (film && (r.width !== W || r.height !== H)) freeFilm(film);   /* 大きさが変わったら、用意した下絵は使えない */
    W = r.width; H = r.height; const d0 = dpr; dpr = Math.min(2, window.devicePixelRatio || 1); bs = dpr / 2; if (dpr !== d0) { sprites.clear(); freeFilm(film); }
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); invalidate();
  }
  /* 進行中の動きを止める（指で触れた・別の動きが始まった） */
  function halt() {
    if (anim) cancelAnimationFrame(anim.id); anim = null; fl = 1;
    if (zm) { const b = zm.B; zm = null; drop(b); }
    if (ch) { cancelAnimationFrame(ch.id); ch = null; }
    if (film && !opt.ambient) freeFilm(film);
  }

  /* 視点の移動。
     道筋：van Wijk & Nuij「Smooth and efficient zooming and panning」の最適な道筋。遠い場所へは、いったん引いてから寄る。
           引き具合と横の動きがつり合うので、画面の上で景色が流れる速さが、移動のあいだほぼ一定になる（途中で急に流れない）
     速さ　：はじめと終わりの約1/3でなめらかに上げ下げし、中ほどは一定（上の ease）。動き出しと止まる瞬間に「かくっ」とならない
     時間　：ms に true を渡すと、道のりの長さから決める（近い街は短く、遠い街は長く）
     途切れ：描画が一瞬遅れたときは、その分だけ時計を止める。遅れを取り戻そうとして視点が飛ぶことがない */
  function route(x0, y0, k0, tx, ty, tk) {
    const m = (W + H) / 2, w0 = m / k0, w1 = m / tk, dx = tx - x0, dy = ty - y0, d2 = dx * dx + dy * dy, d1 = Math.sqrt(d2);
    let S, at;
    if (d1 * Math.min(k0, tk) < 0.5) {   /* 同じ場所：倍率だけを変える */
      const L = Math.log(w1 / w0); S = Math.abs(L) / 1.42; at = (u) => [x0 + dx * u, y0 + dy * u, m / (w0 * Math.exp(L * u))];
    } else {
      /* 引きすぎない：日本全体が入る倍率より外へは出ない。そうなる道筋では、引く度合い（rho）を弱めて横の動きを増やす */
      const floorK = natK() * 0.92; let rho = opt.rho || RHO, r0, r1, ch0;
      for (let i = 0; i < 14; i++) { const r2 = rho * rho, r4 = r2 * r2, b0 = (w1 * w1 - w0 * w0 + r4 * d2) / (2 * w0 * r2 * d1), b1 = (w1 * w1 - w0 * w0 - r4 * d2) / (2 * w1 * r2 * d1);
        r0 = -Math.asinh(b0); r1 = -Math.asinh(b1); ch0 = Math.cosh(r0);   /* log(√(b²+1)−b) と同じ値。桁落ちしない形 */
        const wMax = r0 < 0 && r1 > 0 ? w0 * ch0 : Math.max(w0, w1); if (m / wMax >= floorK || rho < 0.5) break; rho *= 0.9; }
      const r2 = rho * rho, sh0 = Math.sinh(r0), R = r1 - r0; S = R / rho;
      at = (u) => { const q = R * u + r0, f = w0 / (r2 * d1) * (ch0 * Math.tanh(q) - sh0); return [x0 + f * dx, y0 + f * dy, m * Math.cosh(q) / (w0 * ch0)]; };
    }
    return Number.isFinite(S) ? { S, at } : null;
  }
  const autoMs = (S) => Math.max(1800, Math.min(6800, 1400 + S * 700));

  /* ── 遠くへの移動の絵（フィルム）──
     街から街への移動は、動き出す前に、道筋の上の何か所かで「下の層」を描いておく（冒頭の夜景は、街にとどまっているあいだに描く）。
     移動中の1コマは、前後2枚を重ねて貼り（引いているほうを下に全面、寄っているほうを上に）、灯りの丸を載せるだけ。
     出発と到着の瞬間は、文字入り・実寸の絵（止まっているときに貼っている絵そのもの）から入り・その絵で終える。
     絵が用意できない（大きさが変わった・キャンバスを確保できない）ときは、毎コマ描き直して進む */
  function freeFilm(f) {
    if (!f || f.freed) return; f.freed = true; if (film === f) film = null;
    for (const b of f.bufs) drop(b);
    const c = f.cbs; f.cbs = []; for (const cb of c) cb(null);
  }
  function planFilm(key, tx, ty, tk) {
    const r = route(view.x, view.y, view.k, tx, ty, tk); if (!r || r.S < 0.05) return null;
    /* 道筋を細かく刻み、絵を置く場所を決める。冒頭の夜景は細かく（倍率の差1.7倍・横の動きは短辺の35%まで）。
       操作する地図は、待たせないよう枚数を減らす（倍率の差2.6倍・横の動きは短辺の60%まで） */
    const N = 480, V = []; for (let j = 0; j <= N; j++) { const p = r.at(j / N); V.push([p[0], p[1], clampK(p[2])]); }
    const ks = [0], RZ = opt.ambient ? 1.7 : 2.6, PAN = (opt.ambient ? 0.35 : 0.6) * Math.min(W, H);
    for (let j0 = 0; j0 < N;) { let j = j0 + 1, mn = Math.min(V[j0][2], V[j][2]), mx = Math.max(V[j0][2], V[j][2]);
      while (j < N) { const v = V[j + 1], a = Math.min(mn, v[2]), b = Math.max(mx, v[2]); if (b / a > RZ || Math.hypot(v[0] - V[j0][0], v[1] - V[j0][1]) * a > PAN) break; mn = a; mx = b; j++; }
      ks.push(j); j0 = j; }
    const n = ks.length, es = ks.map((j) => j / N), vmax = 1 / (1 - EA), K = [], low = [];
    const inv = (e) => { let a = 0, b = 1; for (let i = 0; i < 28; i++) { const c = (a + b) / 2; if (ease(c) < e) a = c; else b = c; } return (a + b) / 2; };
    const speed = (u) => { const a = Math.max(0, u - 0.002), b = Math.min(1, u + 0.002); return (ease(b) - ease(a)) / (b - a); };
    /* となり合う2枚のうち、引いているほう（粗いほう）を下に全面に貼り、寄っているほう（細かいほう）を上に重ねる。
       下になる絵は、その区間の視点をすべて覆う。上になる絵は自分の位置の画面ぶんだけあればよく、縁はぼかしてあるので、画面の中に縁が入っても境目が見えない */
    for (let i = 0; i < n - 1; i++) low.push(V[ks[i]][2] <= V[ks[i + 1]][2] ? i : i + 1);
    const FE = Math.max(12, Math.round(Math.min(W, H) * 0.07));   /* 縁をぼかす幅（その絵の倍率での画素） */
    for (let i = 0; i < n; i++) {
      const kr = V[ks[i]][2]; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      const add = (lo, hi) => { for (let j = lo; j <= hi; j++) { const v = V[j], hw = W / 2 / v[2], hh = H / 2 / v[2]; if (v[0] - hw < x0) x0 = v[0] - hw; if (v[0] + hw > x1) x1 = v[0] + hw; if (v[1] - hh < y0) y0 = v[1] - hh; if (v[1] + hh > y1) y1 = v[1] + hh; } };
      add(ks[i], ks[i]); if (i > 0 && low[i - 1] === i) add(ks[i - 1], ks[i]); if (i < n - 1 && low[i] === i) add(ks[i], ks[i + 1]);
      const mg = FE + 2;
      K.push({ x: x0 - mg / kr, y: y0 - mg / kr, k: kr, w: (x1 - x0) * kr + mg * 2, h: (y1 - y0) * kr + mg * 2, fe: FE, g: 1 - 0.3 * Math.min(1, speed(inv(es[i])) / vmax) });   /* g：速く流れるところほど粗く描いてよい */
    }
    /* 細かさは、使う画素の合計が上限に収まるように決める（長い移動ほど枚数が多いので、1枚を粗くする）。止まり際に近い絵ほど細かい */
    const scr = W * H * dpr * dpr, budget = opt.ambient ? Math.max(9e6, Math.min(20e6, 9 * scr)) : Math.max(4e6, Math.min(9e6, 4 * scr)), cost = (q) => K.reduce((s, b) => { const e = Math.min(dpr, q * b.g); return s + b.w * b.h * e * e; }, 0);
    let q = dpr * 2; if (cost(q) > budget) { let a = 0.3, b = q; for (let i = 0; i < 24; i++) { const c = (a + b) / 2; if (cost(c) > budget) b = c; else a = c; } q = a; }
    for (const b of K) { b.q = Math.min(dpr, q * b.g); b.pw = Math.ceil(b.w * b.q); b.ph = Math.ceil(b.h * b.q); b.w = b.pw / b.q; b.h = b.ph / b.q; b.dw = b.w; b.dh = b.h; }
    /* 出発の絵は、いま貼っている絵をそのまま使う。到着の絵は、着いたあともそのまま貼り続ける */
    const S0 = cur && cur.sig === sigOf() && cur.cv ? cur : still1(view.x, view.y, view.k), S1 = still1(tx, ty, tk), bufs = K.concat([S0, S1]);
    return { key, r, K, es, low, S0, S1, bufs, tx, ty, tk, ver, two: two(), todo: bufs.filter((b) => !b.done && (opt.ambient || b !== S1)).reverse(), i: 0, ready: false, busy: false, urgent: false, cbs: [], px: bufs.reduce((s, b) => s + b.pw * b.ph, 0) };
  }
  /* 絵を1枚ずつ、手の空いたときに描く。出発を待たせているとき（urgent）は続けて描く */
  const later = (fn, urgent) => { if (urgent || !window.requestIdleCallback) setTimeout(fn, urgent ? 0 : 24); else window.requestIdleCallback(fn, { timeout: 160 }); };
  function pump(f) {
    if (f.busy) return; f.busy = true;
    later(function run() {
      f.busy = false; if (f !== film || !alive) return;
      const b = f.todo.pop(); if (b) { try { shot(b); } catch (e) { freeFilm(f); return; } }
      if (f.todo.length) { f.busy = true; later(run, f.urgent); } else { f.ready = true; const c = f.cbs; f.cbs = []; for (const cb of c) cb(f); }
    }, f.urgent);
  }
  function makeFilm(tx, ty, tk, cb, urgent) {
    const key = [view.x, view.y, view.k, tx, ty, tk, W, H, dpr, ver].join('|');
    if (!film || film.key !== key) { freeFilm(film); let f = null; try { f = planFilm(key, tx, ty, tk); } catch (e) { f = null; } if (!f) { if (cb) cb(null); return; } film = f; }
    const f = film; if (urgent) f.urgent = true;
    if (f.ready) { if (cb) cb(f); return; }
    if (cb) f.cbs.push(cb); pump(f);
  }
  /* 移動中の1コマ */
  function play(f, e, u, T0, T1) {
    const K = f.K, es = f.es; let i = f.i; while (i < K.length - 2 && es[i + 1] <= e) i++; f.i = i;
    const t = Math.max(0, Math.min(1, (e - es[i]) / (es[i + 1] - es[i]))), a0 = 1 - sm(u / T0), a1 = sm((u - 1 + T1) / T1);
    const lo = f.low[i], hi = lo === i ? i + 1 : i, ah = hi === i ? 1 - t : t, soft = 1 - Math.max(a0, a1);
    compose([[K[lo], 1], [K[hi], ah], [f.S0, Math.min(1, a0 / 0.997)], [f.S1, Math.min(1, a1 / 0.997)]], soft, soft, f.two && !twoOff);
  }
  function to(lng, lat, k, ms, done) {
    const tx = G.wx(lng), ty = G.wy(lat), tk = clampK(k || natK());
    halt();
    const end = () => { view.x = tx; view.y = ty; view.k = tk; fl = 1; anim = null; };
    if (!Number.isFinite(tx + ty + tk)) { if (done) done(); return; }   /* 行き先が数でなければ動かない */
    if (!ms || still || !W) { end(); snap = true; invalidate(); if (done) done(); return; }
    const me = anim = { id: 0, run: false };
    const go = (f) => {
      if (anim !== me || !alive) return;
      const r = f ? f.r : route(view.x, view.y, view.k, tx, ty, tk);
      if (!r) { end(); snap = true; invalidate(); if (done) done(); return; }
      const dur = ms === true ? autoMs(r.S) : ms, hide = r.S > 0.9 && dur > 700, T0 = Math.max(0.08, Math.min(0.2, 450 / dur)), T1 = Math.max(0.12, Math.min(0.3, 700 / dur));
      let t0 = -1, last = 0, first = 0, nf = 0; me.run = true; if (xf) { const o = xf.from; xf = null; drop(o); }
      if (f && !f.S1.done) build(f.S1, () => {}, 'film');   /* 到着の絵は、飛んでいるあいだに時間を分けて描く（動き出しを待たせない） */
      else if (job && job.key !== 'film') stopJob();
      const step = (t) => {
        if (!alive || anim !== me) return;
        if (t0 < 0) t0 = first = t; else if (t - last > 70) t0 += t - last - 17;   /* 描画が遅れた分は、時計を止める */
        last = t; nf++;
        const u = Math.min(1, (t - t0) / dur), e = ease(u);
        if (u >= 1) {
          if (f && f.two && nf > 30 && (t - first) / (nf - 1) > 19.5) twoOff = true;
          end();
          if (job && job.key === 'film') { const j = job; job = null; if (f && j.b === f.S1) { j.b.cv = null; give(j.c.canvas); } }   /* 到着の絵が間に合わなかった：その場で描く */
          if (f && f === film && f.ver === ver && f.S1.done) { swap(stamp(f.S1, tx, ty, tk), 0); freeFilm(f); } else { freeFilm(f); snap = true; }   /* 到着の絵を、そのまま貼り続ける */
          drawNow(t); if (done) done(); return;
        }
        const p = r.at(e); view.x = p[0]; view.y = p[1]; view.k = clampK(p[2]);
        if (f && f === film) { played++; RK.MapView.played = (RK.MapView.played || 0) + 1; play(f, e, u, T0, T1); }
        else { lived++; if (opt.film) RK.MapView.lived = (RK.MapView.lived || 0) + 1; fl = hide ? Math.max(1 - Math.min(1, u / 0.1), Math.max(0, (u - 0.8) / 0.2)) : 1; fl = fl * fl * (3 - 2 * fl); drawLive(); }
        me.id = requestAnimationFrame(step);
      };
      me.id = requestAnimationFrame(step);
    };
    if (opt.film !== false && (ms === true || ms >= 400)) makeFilm(tx, ty, tk, go, true); else go(null);
  }
  /* 次の移動の下絵を、先に用意しておく（cb は用意ができたとき。下絵を使わない地図・設定ではすぐ呼ぶ） */
  function prepare(lng, lat, k, cb) {
    const tx = G.wx(lng), ty = G.wy(lat), tk = clampK(k || natK());
    if (opt.film === false || still || !W || anim || !Number.isFinite(tx + ty + tk)) { if (cb) cb(); return; }
    makeFilm(tx, ty, tk, cb ? () => cb() : null, false);
  }

  /* ── 拡大・縮小 ──
     倍率は、目標に向かって「ばね」で引かれるように動かす（行き過ぎないように最も強く減衰させたばね）。
     ・止まった状態から、速さ0でなめらかに動き出し、目標の手前でなめらかに止まる
     ・動いている最中に目標が変わっても（続けて押す・回し続ける）、速さを保ったまま向きを変える。刻みごとに跳ばず、ひとつながりの動きになる
     ボタン・ダブルクリック・キー：行き先の倍率が決まっているので、行き先の絵（文字入り・実寸）を描き、いまの絵から溶かして替える。着いたときには、くっきりした絵になっている
     ホイール・トラックパッド：回した分だけ目標の倍率を進める。止まったら、くっきりした絵を描いて溶かして替える
     どれも、指している場所（ボタンとキーは画面の中央）が動かないように拡大・縮小する */
  const zoomSet = (px, py, k1) => { const wxp = view.x + (px - W / 2) / view.k, wyp = view.y + (py - H / 2) / view.k; view.k = k1; view.x = wxp - (px - W / 2) / k1; view.y = wyp - (py - H / 2) / k1; };
  function zoomAt(px, py, f) { zoomSet(px, py, clampK(view.k * f)); invalidate(); }
  /* ばねを1コマ進める。z＝いまの値、zt＝目標、v＝速さ、om＝強さ（1秒あたり）、dt＝ミリ秒。厳密な解なので、コマの間隔が乱れても暴れない */
  const spring = (o, zt, om, dt) => { const w = om / 1000, d = o.z - zt, e = Math.exp(-w * dt), tmp = (o.v + w * d) * dt; o.z = zt + (d + tmp) * e; o.v = (o.v - w * tmp) * e; };
  function glide(px, py, f) {
    if (!(f > 0) || !Number.isFinite(f + px + py)) return;   /* 数でない・0以下の倍率は受け付けない */
    const cont = zm, kt = clampK((cont ? cont.k1 : view.k) * f); if (Math.abs(Math.log(kt / view.k)) < 1e-4 && !cont) return;
    if (still || !W || !cur) { halt(); zoomSet(px, py, kt); snap = true; invalidate(); return; }
    if (!cont) halt();
    const me = cont || (zm = anim = { id: 0, run: true, B: null, tB: 0, v: 0, last: 0, A: cur });
    /* 目標を置き直す（動いている最中に重ねて押されたときは、いまの位置と速さから続ける） */
    me.px = px; me.py = py; me.wx = view.x + (px - W / 2) / view.k; me.wy = view.y + (py - H / 2) / view.k; me.k1 = kt; me.x1 = me.wx - (px - W / 2) / kt; me.y1 = me.wy - (py - H / 2) / kt; me.z0 = Math.log(view.k); me.v0 = ver;
    if (me.B) { const b = me.B; me.B = null; drop(b); }
    if (xf) { const o = xf.from; xf = null; drop(o); }
    /* 行き先の絵。縮小し始めるとき：いまの絵では外側が足りなくなるので、先に描いてから動き出す（縁が欠けたまま動かない）。
       それ以外：動きながら時間を分けて描き、描き上がりしだい溶かして重ねる（すぐ動き出せる） */
    const x1 = me.x1, y1 = me.y1, v0 = me.v0;
    if (!cont && f < 1) { try { me.B = stamp(shot(still1(x1, y1, kt)), x1, y1, kt, v0); me.tB = -1e9; } catch (e) { me.B = null; } }
    if (!me.B) build(still1(x1, y1, kt), (b) => { if (!b) return; stamp(b, x1, y1, kt, v0); if (zm === me && me.k1 === kt) { me.B = b; me.tB = me.last; } else if (!(anim && anim.run) && usable(b)) { swap(b, 150); invalidate(); } else drop(b); }, [x1, y1, kt, v0].join('|'));
    if (cont) return;
    const o = { z: me.z0, v: 0 };
    const step = (t) => {
      if (!alive || anim !== me) return;
      const dt = me.last ? Math.min(34, t - me.last) : 16.7, zt = Math.log(me.k1); me.last = t; spring(o, zt, 17, dt);
      const tot = Math.abs(zt - me.z0) || 1, p = 1 - Math.min(1, Math.abs(zt - o.z) / tot), aB = me.B ? Math.min(sm(p * 1.15), sm((t - me.tB) / 140)) : 0;
      if (Math.abs(zt - o.z) < 0.0012 && Math.abs(o.v) < 2e-5 && (!me.B || aB >= 0.99)) {
        view.x = me.x1; view.y = me.y1; view.k = me.k1; const B = me.B; anim = zm = null;
        if (B && B.ver === ver) swap(B, 0); else if (B) drop(B);   /* 行き先の絵がまだなら、手元の絵を伸ばしたまま待ち、描き上がったら溶かして替える */
        drawNow(t); return;
      }
      const k = clampK(Math.exp(o.z)); view.k = k; view.x = me.wx - (me.px - W / 2) / k; view.y = me.wy - (me.py - H / 2) / k;
      compose(me.B ? [[me.A, 1], [me.B, aB]] : [[me.A, 1]], 1, 0, two()); me.id = requestAnimationFrame(step);
    };
    me.id = requestAnimationFrame(step);
  }
  /* 目標を追いかける動き（ホイールの拡大・縮小、矢印キーの移動）。om＝ばねの強さ（大きいほど指の動きに近い） */
  function chase(px, py, f, om, ox, oy) {
    if (!(f > 0) || !Number.isFinite(f + px + py + (ox || 0) + (oy || 0))) return;
    if (zm) { if (f !== 1) glide(px, py, f); return; } if (anim) halt();
    if (still || !W) { if (f !== 1) zoomSet(px, py, clampK(view.k * f)); view.x += ox || 0; view.y += oy || 0; invalidate(); return; }
    if (ch) { ch.tk = clampK(ch.tk * f); ch.px = px; ch.py = py; ch.om = om; ch.ox += ox || 0; ch.oy += oy || 0; return; }
    const me = ch = { tk: clampK(view.k * f), px, py, om, ox: ox || 0, oy: oy || 0, id: 0 }, o = { z: Math.log(view.k), v: 0 }; let last = 0;
    const step = (t) => {
      if (!alive || ch !== me) return;
      const dt = last ? Math.min(34, t - last) : 16.7, zt = Math.log(me.tk), a = 1 - Math.exp(-dt / 80), rest = Math.hypot(me.ox, me.oy) * view.k; last = t; o.z = Math.log(view.k); spring(o, zt, me.om, dt);
      if (Math.abs(zt - o.z) < 0.0012 && Math.abs(o.v) < 2e-5 && rest < 0.3) { zoomSet(me.px, me.py, me.tk); view.x += me.ox; view.y += me.oy; ch = null; }
      else { zoomSet(me.px, me.py, clampK(Math.exp(o.z))); view.x += me.ox * a; view.y += me.oy * a; me.ox -= me.ox * a; me.oy -= me.oy * a; }
      drawNow(t); if (ch === me) me.id = requestAnimationFrame(step); else invalidate();
    };
    me.id = requestAnimationFrame(step);
  }
  function fit(list, ms, maxK) {
    const pts = list.filter((p) => !nil(p.lat)); if (!pts.length) return;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, a0 = 1e9, a1 = -1e9, o0 = 1e9, o1 = -1e9;
    for (const p of pts) { const x = G.wx(p.lng), y = G.wy(p.lat); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (p.lat < a0) a0 = p.lat; if (p.lat > a1) a1 = p.lat; if (p.lng < o0) o0 = p.lng; if (p.lng > o1) o1 = p.lng; }
    const k = Math.min((W * 0.72) / Math.max(1e-4, x1 - x0), (H * 0.6) / Math.max(1e-4, y1 - y0), maxK || 9000);
    to((o0 + o1) / 2, G.latOf((y0 + y1) / 2), k, ms);
  }
  function hit(px, py) {
    const z = zf(); let best = null, bd = 1e9;
    for (let i = dots.length - 1; i >= 0; i--) { const d = dots[i], dx = sx(d.x) - px, dy = sy(d.y) - py, r = Math.max(rad(d, z) + 5, 15), q = dx * dx + dy * dy; if (q <= r * r && q < bd) { bd = q; best = d.p; } }
    return best;
  }
  function hitSta(px, py) {
    if (!railOn || view.k <= STA_K) return null; let best = null, bd = 15 * 15;
    for (const st of RK.STATIONS) { const dx = sx(st.x) - px, dy = sy(st.y) - py, q = dx * dx + dy * dy; if (q < bd) { bd = q; best = st; } }
    return best;
  }
  function hitWard(px, py) {
    if (view.k <= MUNI_K) return null;
    const k = view.k; ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * (W / 2 - view.x * k), dpr * (H / 2 - view.y * k));
    let f = null; for (const g of G.muni.geoms) if (ctx.isPointInPath(g.path, px * dpr, py * dpr, 'evenodd')) { f = g; break; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); return f;
  }

  /* 操作 */
  const wheelPx = (e) => Math.max(-240, Math.min(240, e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 240 : 1)));   /* 行単位・ページ単位で届く環境をそろえ、1回の量に上限を置く */
  const ac = new AbortController(), sig = { signal: ac.signal };
  if (opt.lite) {      /* ページの途中に置く地図。1本指はページのスクロールに譲り、2本指でピンチ（拡大・縮小）と移動を行う。PCはドラッグと、Ctrl（⌘）＋ホイール */
    const pos = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const pts = new Map(); let d0 = null, pinch = 0, mid = null;
    const two = () => { const a = [...pts.values()]; return { d: Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]), m: [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2] }; };
    canvas.addEventListener('pointerdown', (e) => {
      const p = pos(e); pts.set(e.pointerId, p); halt();
      if (e.pointerType === 'mouse') { try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* 取り込めなくても続行できる */ } }
      if (pts.size === 1) d0 = { p, t: performance.now(), moved: false }; else { d0 = null; const t = two(); pinch = t.d; mid = t.m; }
    }, sig);
    canvas.addEventListener('pointermove', (e) => {
      const prev = pts.get(e.pointerId), p = pos(e);
      if (!prev) { if (e.pointerType === 'mouse') { const hp = hit(p[0], p[1]); canvas.style.setProperty('cursor', hp ? 'pointer' : 'grab'); if (opt.onHover) opt.onHover(hp, p[0], p[1]); } return; }
      pts.set(e.pointerId, p);
      if (pts.size >= 2) { const t = two(); if (pinch > 0 && t.d > 0) zoomAt(t.m[0], t.m[1], t.d / pinch); view.x -= (t.m[0] - mid[0]) / view.k; view.y -= (t.m[1] - mid[1]) / view.k; pinch = t.d; mid = t.m; invalidate(); }
      else if (e.pointerType === 'mouse') { view.x -= (p[0] - prev[0]) / view.k; view.y -= (p[1] - prev[1]) / view.k; if (d0 && Math.hypot(p[0] - d0.p[0], p[1] - d0.p[1]) > 6) d0.moved = true; if (opt.onHover) opt.onHover(null); invalidate(); }
      else if (d0 && Math.hypot(p[0] - d0.p[0], p[1] - d0.p[1]) > 12) { if (!d0.moved && opt.onHint) opt.onHint('touch'); d0.moved = true; }
    }, sig);
    const up = (e) => {
      if (!pts.delete(e.pointerId)) return;
      if (d0 && !d0.moved && e.type === 'pointerup' && performance.now() - d0.t < 600) { const p = hit(d0.p[0], d0.p[1]); if (p) { if (opt.onPick) opt.onPick(p); } else { const st = opt.onStation ? hitSta(d0.p[0], d0.p[1]) : null; if (opt.onStation) opt.onStation(st); } }
      d0 = null; pinch = 0;
    };
    canvas.addEventListener('pointerup', up, sig); canvas.addEventListener('pointercancel', up, sig);
    canvas.addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); const p = pos(e); chase(p[0], p[1], Math.exp(-wheelPx(e) * 0.01), 36); } else if (opt.onHint) opt.onHint('wheel'); }, { passive: false, signal: ac.signal });
    canvas.addEventListener('dblclick', (e) => { const p = pos(e); glide(p[0], p[1], 2); }, sig);
    canvas.addEventListener('pointerleave', () => { if (opt.onHover) opt.onHover(null); }, sig);
    /* 2本指のあいだは、ブラウザによるページ全体の拡大を止める（地図だけが拡大・縮小する） */
    canvas.addEventListener('touchmove', (e) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false, signal: ac.signal });
    for (const g of ['gesturestart', 'gesturechange']) canvas.addEventListener(g, (e) => e.preventDefault(), { passive: false, signal: ac.signal });
  } else if (!opt.ambient) {
    const pts = new Map(); let down = null, pinch = 0;
    const pos = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    canvas.addEventListener('pointerdown', (e) => { try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* 取り込めない環境でも操作は続行できる */ } const p = pos(e); pts.set(e.pointerId, p); halt(); if (pts.size === 1) down = { p, t: performance.now(), moved: false }; else { down = null; const a = [...pts.values()]; pinch = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); } }, sig);
    canvas.addEventListener('pointermove', (e) => {
      const prev = pts.get(e.pointerId);
      if (!prev) { if (e.pointerType === 'mouse') { const q = pos(e), hp = hit(q[0], q[1]); canvas.style.setProperty('cursor', hp ? 'pointer' : ''); if (opt.onHover) opt.onHover(hp, q[0], q[1]); } return; }
      const p = pos(e); pts.set(e.pointerId, p); if (opt.onHover) opt.onHover(null);
      if (pts.size === 1) { view.x -= (p[0] - prev[0]) / view.k; view.y -= (p[1] - prev[1]) / view.k; if (down && Math.hypot(p[0] - down.p[0], p[1] - down.p[1]) > 7) down.moved = true; invalidate(); }
      else if (pts.size === 2) { const a = [...pts.values()], d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); if (pinch > 0 && d > 0) zoomAt((a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2, d / pinch); pinch = d; }
    }, sig);
    const up = (e) => {
      const had = pts.delete(e.pointerId); if (!had) return;
      if (down && !down.moved && performance.now() - down.t < 500 && e.type === 'pointerup') { const p = hit(down.p[0], down.p[1]); if (p) { if (opt.onPick) opt.onPick(p); } else { const st = opt.onStation ? hitSta(down.p[0], down.p[1]) : null; if (st) opt.onStation(st); else { const w = hitWard(down.p[0], down.p[1]); if (opt.onArea) opt.onArea(w); } } }
      down = null; pinch = 0;
    };
    canvas.addEventListener('pointerup', up, sig); canvas.addEventListener('pointercancel', up, sig);
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); const p = pos(e); chase(p[0], p[1], Math.exp(-wheelPx(e) * (e.ctrlKey ? 0.01 : 0.0018)), e.ctrlKey ? 36 : 15); }, { passive: false, signal: ac.signal });
    canvas.addEventListener('pointerleave', () => { if (opt.onHover) opt.onHover(null); }, sig);
    canvas.addEventListener('dblclick', (e) => { const p = pos(e); glide(p[0], p[1], 2); }, sig);
    canvas.addEventListener('keydown', (e) => {
      const st = 60 / view.k, m = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
      if (m) { chase(W / 2, H / 2, 1, 20, m[0], m[1]); e.preventDefault(); }
      else if (e.key === '+' || e.key === '=') glide(W / 2, H / 2, 1.5); else if (e.key === '-') glide(W / 2, H / 2, 1 / 1.5);
    }, sig);
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas);
  resize(); view.k = natK();
  return {
    setData, to, fit, resize, invalidate, prepare,
    get stat() { return { played, lived, shots, syncs, twoOff, biased: RK.MapView.biased, sharp: !!(cur && cur.sig === sigOf()), busy: !!(xf || zm || ch || job || (anim && anim.run)), view: [view.x, view.y, view.k], film: film ? { ready: film.ready, two: film.two, n: film.K.length, px: film.px, q: film.K.map((b) => +b.q.toFixed(2)) } : null }; },
    preset(name, ms, done) { const p = G.PRESET[name]; if (p) to(p[0], p[1], p[2] || natK(), ms, done); },
    setColor(fn, areaMap) { colorOf = fn; areaColor = areaMap || null; ver++; invalidate(); },
    select(p) { selected = p || null; invalidate(); },
    selectWard(g) { if (selWard !== (g || null)) ver++; selWard = g || null; invalidate(); },
    selectStation(st) { if (selSta !== (st || null)) ver++; selSta = st || null; invalidate(); },
    setRail(on) { railOn = !!on; ver++; invalidate(); },
    zoom(f) { glide(W / 2, H / 2, f); },
    get k() { return view.k; },
    destroy() { alive = false; ac.abort(); ro.disconnect(); if (raf) cancelAnimationFrame(raf); if (anim) cancelAnimationFrame(anim.id); clearTimeout(wake); if (jraf) cancelAnimationFrame(jraf); stopJob(); if (ch) cancelAnimationFrame(ch.id); const fm = film; film = null; if (fm) { for (const b of fm.bufs) drop(b); } const o = [cur, xf && xf.from, zm && zm.B]; cur = xf = zm = ch = null; o.forEach(drop); for (const c of pool) c.width = c.height = 0; pool.length = 0; SC.width = SC.height = WC.width = WC.height = 0; },
  };
};
