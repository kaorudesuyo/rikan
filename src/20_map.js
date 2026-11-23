'use strict';
/* 利瞰 RIKAN — 地図エンジン（外部タイル・外部通信なし。境界データを自前で描画する）
   座標系：X = 経度 − 137、Y = −(メルカトル緯度 − 基準)。数値を小さく保ち、拡大時の誤差を抑える。 */
RK.geo = (function () {
  const D = window.__MAP__, R = Math.PI / 180;
  const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * R) / 2)) / R;
  const M0 = merc(36);
  const wx = (lng) => lng - 137, wy = (lat) => -(merc(lat) - M0);
  const latOf = (y) => (2 * Math.atan(Math.exp((M0 - y) * R)) - Math.PI / 2) / R;
  function unpack(pk) {
    const arcs = pk.arcs.map((a) => {
      const out = new Float32Array(a.length); let x = 0, y = 0;
      for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; out[i] = wx(x * pk.s[0] + pk.t[0]); out[i + 1] = wy(y * pk.s[1] + pk.t[1]); }
      return out;
    });
    const all = new Path2D();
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
      return { n: g.n, p: g.p, path, b: [bx0, by0, bx1, by1], lx, ly };
    });
    return { geoms, all };
  }
  const muni = unpack(D.m), pref = unpack(D.p);
  const wardBy = new Map(muni.geoms.map((g) => [g.p + g.n, g]));
  const CITY = [['東京', 139.767, 35.681], ['大阪', 135.5, 34.69], ['名古屋', 136.9, 35.17], ['福岡', 130.4, 33.59], ['札幌', 141.35, 43.06], ['仙台', 140.87, 38.26], ['広島', 132.46, 34.39], ['横浜', 139.63, 35.45]];
  const PRESET = { 全国: [137.6, 37.4, 0], 東京都心: [139.745, 35.672, 2600], 横浜: [139.63, 35.455, 2400], 名古屋: [136.9, 35.172, 2600], 大阪: [135.5, 34.69, 2600], 福岡: [130.41, 33.59, 2800], 札幌: [141.352, 43.063, 2800], 仙台: [140.875, 38.262, 2800] };
  return { wx, wy, latOf, muni, pref, wardBy, CITY, PRESET };
})();

RK.MapView = function (canvas, opt) {
  const G = RK.geo, ctx = canvas.getContext('2d'), nil = RK.nil;
  opt = opt || {};
  let W = 0, H = 0, dpr = 1, raf = 0, anim = null, alive = true;
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const view = { x: 0.6, y: G.wy(37.4), k: 20 };
  let dots = [], colorOf = null, areaColor = null, selected = null, selWard = null;
  const KMIN = 12, KMAX = 42000, MUNI_K = 170;

  /* 光のにじみ（夜景の灯り）— 1枚だけ作って使い回す */
  const glow = document.createElement('canvas'); glow.width = glow.height = 64;
  (function () { const g = glow.getContext('2d'), rg = g.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, 'rgba(236,213,164,.30)'); rg.addColorStop(0.4, 'rgba(200,163,95,.09)'); rg.addColorStop(1, 'rgba(200,163,95,0)'); g.fillStyle = rg; g.fillRect(0, 0, 64, 64); })();

  /* デベロッパー保有ビルの灯りは、青白いにじみで区別する */
  const glowB = document.createElement('canvas'); glowB.width = glowB.height = 64;
  (function () { const g = glowB.getContext('2d'), rg = g.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, 'rgba(160,200,255,.30)'); rg.addColorStop(0.4, 'rgba(110,160,235,.09)'); rg.addColorStop(1, 'rgba(110,160,235,0)'); g.fillStyle = rg; g.fillRect(0, 0, 64, 64); })();
  const sizeOf = opt.size || ((p) => p.av);

  function setData(list) {
    dots = list.filter((p) => !nil(p.lat)).map((p) => ({ p, x: G.wx(p.lng), y: G.wy(p.lat), s: Math.sqrt((sizeOf(p) || 600) / 1000) }));
    dots.sort((a, b) => b.s - a.s); invalidate();
  }
  const sx = (x) => (x - view.x) * view.k + W / 2, sy = (y) => (y - view.y) * view.k + H / 2;
  const zf = () => Math.max(0.5, Math.min(2.4, 0.5 + Math.log10(view.k / 20) * 0.5));
  const rad = (d, z) => (1.15 + d.s * 0.5) * z;

  function draw() {
    raf = 0; if (!alive || !W) return;
    const k = view.k, z = zf();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#070708'; ctx.fillRect(0, 0, W, H);
    ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * (W / 2 - view.x * k), dpr * (H / 2 - view.y * k));
    ctx.fillStyle = '#121315'; ctx.fill(G.pref.all, 'evenodd');
    const vx0 = view.x - W / 2 / k, vx1 = view.x + W / 2 / k, vy0 = view.y - H / 2 / k, vy1 = view.y + H / 2 / k;
    const vis = (b) => b[2] >= vx0 && b[0] <= vx1 && b[3] >= vy0 && b[1] <= vy1;
    if (k > MUNI_K) {
      if (areaColor) { ctx.globalAlpha = 0.2; for (const g of G.muni.geoms) { const c = areaColor.get(g.p + g.n); if (c && vis(g.b)) { ctx.fillStyle = c; ctx.fill(g.path, 'evenodd'); } } ctx.globalAlpha = 1; }
      ctx.lineWidth = 1 / k; ctx.strokeStyle = '#2b2d32'; ctx.stroke(G.muni.all);
      if (selWard && vis(selWard.b)) { ctx.lineWidth = 2 / k; ctx.strokeStyle = '#ecd5a4'; ctx.stroke(selWard.path); }
    }
    ctx.lineWidth = (k > MUNI_K ? 1.4 : 0.8) / k; ctx.strokeStyle = k > MUNI_K ? '#44474e' : '#2b2d32'; ctx.stroke(G.pref.all);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    /* 地名 */
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (k > 420) {
      ctx.font = '11px -apple-system,BlinkMacSystemFont,"Hiragino Sans","Noto Sans JP",sans-serif'; ctx.fillStyle = opt.ambient ? 'rgba(138,143,152,.42)' : 'rgba(138,143,152,.82)';
      const used = [];
      for (const g of G.muni.geoms) {
        if (!vis(g.b) || g.n === '所属未定地') continue;
        const x = sx(g.lx), y = sy(g.ly), nm = g.n.replace(/^.+市(?=.+区$)/, ''), w = nm.length * 11 + 6;
        if ((g.b[2] - g.b[0]) * k < w * 0.8 || x < 0 || x > W || y < 0 || y > H) continue;
        if (used.some((u) => Math.abs(u[0] - x) < (u[2] + w) / 2 && Math.abs(u[1] - y) < 14)) continue;
        used.push([x, y, w]); ctx.fillText(nm, x, y);
      }
    } else if (!opt.ambient || k < 120) {
      ctx.font = '11px -apple-system,BlinkMacSystemFont,"Hiragino Sans","Noto Sans JP",sans-serif'; ctx.fillStyle = 'rgba(138,143,152,.7)';
      for (const c of G.CITY) { if (k < 60 && c[0] === '横浜') continue; ctx.fillText(c[0], sx(G.wx(c[1])), sy(G.wy(c[2])) - 12 - z * 4); }
    }

    /* 物件の灯り */
    ctx.globalCompositeOperation = 'lighter';
    for (const d of dots) { const x = sx(d.x), y = sy(d.y); if (x < -40 || x > W + 40 || y < -40 || y > H + 40) continue; const r = rad(d, z) * 3.4 + 3; ctx.drawImage(d.p.isDev ? glowB : glow, x - r, y - r, r * 2, r * 2); }
    ctx.globalCompositeOperation = 'source-over';
    for (const d of dots) {
      const x = sx(d.x), y = sy(d.y); if (x < -30 || x > W + 30 || y < -30 || y > H + 30) continue;
      const r = rad(d, z), c = colorOf ? colorOf(d.p) : '#c8a35f';
      ctx.beginPath();
      if (d.p.isDev) { const q = r * 1.18; ctx.moveTo(x, y - q); ctx.lineTo(x + q, y); ctx.lineTo(x, y + q); ctx.lineTo(x - q, y); ctx.closePath(); }   /* デベロッパー保有はひし形 */
      else ctx.arc(x, y, r, 0, 6.2832);
      if (c) { ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(7,7,8,.85)'; ctx.stroke(); }
      else { ctx.fillStyle = 'rgba(7,7,8,.7)'; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(138,143,152,.75)'; ctx.stroke(); }
    }
    if (selected) {
      const d = dots.find((q) => q.p === selected);
      if (d) {
        const x = sx(d.x), y = sy(d.y), r = rad(d, z), ph = still ? 0.35 : (performance.now() % 1900) / 1900;
        ctx.beginPath(); ctx.arc(x, y, r + 4.5, 0, 6.2832); ctx.lineWidth = 2; ctx.strokeStyle = '#ffffff'; ctx.stroke();
        ctx.beginPath(); ctx.arc(x, y, r + 6 + ph * 16, 0, 6.2832); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(236,213,164,' + (0.7 * (1 - ph)).toFixed(3) + ')'; ctx.stroke();
        if (!still && !anim) invalidate();
      }
    }
    if (opt.onMove) opt.onMove(view.x + 137, G.latOf(view.y), k);
  }
  function invalidate() { if (!raf && alive) raf = requestAnimationFrame(draw); }
  function resize() {
    const r = canvas.getBoundingClientRect(); if (!r.width || !r.height) return;
    W = r.width; H = r.height; dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); invalidate();
  }
  const clampK = (k) => Math.max(KMIN, Math.min(KMAX, k));
  function natK() { return clampK(Math.min(W / 17, H / 19)); }
  function to(lng, lat, k, ms) {
    const tx = G.wx(lng), ty = G.wy(lat), tk = clampK(k || natK());
    if (anim) cancelAnimationFrame(anim.id);
    if (!ms || still) { view.x = tx; view.y = ty; view.k = tk; anim = null; invalidate(); return; }
    const x0 = view.x, y0 = view.y, k0 = view.k, t0 = performance.now(), lk0 = Math.log(k0), lk1 = Math.log(tk);
    const dip = Math.max(0, Math.log(Math.min(k0, tk) / ((W * 0.5) / Math.max(1e-6, Math.hypot(tx - x0, ty - y0)))));
    anim = { id: 0 };
    const step = (t) => {
      if (!alive) return;
      let u = Math.min(1, (t - t0) / ms); const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      /* 画面上の移動が滑らかになるよう、位置は倍率の変化に合わせて補間する */
      let kk, f;
      if (dip > 0.3) { kk = Math.exp(lk0 + (lk1 - lk0) * e - dip * Math.sin(Math.PI * e)); f = e; }   /* 遠い場所へは、いったん引いてから寄る */
      else { kk = Math.exp(lk0 + (lk1 - lk0) * e); f = Math.abs(lk1 - lk0) < 1e-4 ? e : (1 / k0 - 1 / kk) / (1 / k0 - 1 / tk); }
      view.k = kk; view.x = x0 + (tx - x0) * f; view.y = y0 + (ty - y0) * f; draw();
      if (u < 1) anim.id = requestAnimationFrame(step); else anim = null;
    };
    anim.id = requestAnimationFrame(step);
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
  function hitWard(px, py) {
    if (view.k <= MUNI_K) return null;
    const k = view.k; ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * (W / 2 - view.x * k), dpr * (H / 2 - view.y * k));
    let f = null; for (const g of G.muni.geoms) if (ctx.isPointInPath(g.path, px * dpr, py * dpr, 'evenodd')) { f = g; break; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); return f;
  }
  function zoomAt(px, py, f) {
    const k1 = clampK(view.k * f), wxp = view.x + (px - W / 2) / view.k, wyp = view.y + (py - H / 2) / view.k;
    view.k = k1; view.x = wxp - (px - W / 2) / k1; view.y = wyp - (py - H / 2) / k1; invalidate();
  }

  /* 操作 */
  const ac = new AbortController(), sig = { signal: ac.signal };
  if (opt.lite) {      /* ページの途中に置く地図：スクロールを妨げないよう、選ぶ操作だけを受け付ける（移動・拡大はボタンで行う） */
    const pos = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }; let d0 = null;
    canvas.addEventListener('pointerdown', (e) => { d0 = { p: pos(e), t: performance.now() }; }, sig);
    canvas.addEventListener('pointerup', (e) => { if (!d0) return; const q = pos(e), near = Math.hypot(q[0] - d0.p[0], q[1] - d0.p[1]) < 8 && performance.now() - d0.t < 600; d0 = null; if (near) { const p = hit(q[0], q[1]); if (p && opt.onPick) opt.onPick(p); } }, sig);
    canvas.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; const q = pos(e), hp = hit(q[0], q[1]); canvas.style.setProperty('cursor', hp ? 'pointer' : ''); if (opt.onHover) opt.onHover(hp, q[0], q[1]); }, sig);
    canvas.addEventListener('pointerleave', () => { if (opt.onHover) opt.onHover(null); }, sig);
  } else if (!opt.ambient) {
    const pts = new Map(); let down = null, pinch = 0;
    const pos = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    canvas.addEventListener('pointerdown', (e) => { try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* 取り込めない環境でも操作は続行できる */ } const p = pos(e); pts.set(e.pointerId, p); if (anim) { cancelAnimationFrame(anim.id); anim = null; } if (pts.size === 1) down = { p, t: performance.now(), moved: false }; else { down = null; const a = [...pts.values()]; pinch = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); } }, sig);
    canvas.addEventListener('pointermove', (e) => {
      const prev = pts.get(e.pointerId);
      if (!prev) { if (e.pointerType === 'mouse') { const q = pos(e), hp = hit(q[0], q[1]); canvas.style.setProperty('cursor', hp ? 'pointer' : ''); if (opt.onHover) opt.onHover(hp, q[0], q[1]); } return; }
      const p = pos(e); pts.set(e.pointerId, p); if (opt.onHover) opt.onHover(null);
      if (pts.size === 1) { view.x -= (p[0] - prev[0]) / view.k; view.y -= (p[1] - prev[1]) / view.k; if (down && Math.hypot(p[0] - down.p[0], p[1] - down.p[1]) > 7) down.moved = true; invalidate(); }
      else if (pts.size === 2) { const a = [...pts.values()], d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); if (pinch > 0 && d > 0) zoomAt((a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2, d / pinch); pinch = d; }
    }, sig);
    const up = (e) => {
      const had = pts.delete(e.pointerId); if (!had) return;
      if (down && !down.moved && performance.now() - down.t < 500 && e.type === 'pointerup') { const p = hit(down.p[0], down.p[1]); if (p) { if (opt.onPick) opt.onPick(p); } else { const w = hitWard(down.p[0], down.p[1]); if (opt.onArea) opt.onArea(w); } }
      down = null; pinch = 0;
    };
    canvas.addEventListener('pointerup', up, sig); canvas.addEventListener('pointercancel', up, sig);
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); const p = pos(e); zoomAt(p[0], p[1], Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018))); }, { passive: false, signal: ac.signal });
    canvas.addEventListener('pointerleave', () => { if (opt.onHover) opt.onHover(null); }, sig);
    canvas.addEventListener('dblclick', (e) => { const p = pos(e); zoomAt(p[0], p[1], 2); }, sig);
    canvas.addEventListener('keydown', (e) => {
      const st = 60 / view.k, m = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
      if (m) { view.x += m[0]; view.y += m[1]; invalidate(); e.preventDefault(); }
      else if (e.key === '+' || e.key === '=') zoomAt(W / 2, H / 2, 1.5); else if (e.key === '-') zoomAt(W / 2, H / 2, 1 / 1.5);
    }, sig);
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas);
  resize(); view.k = natK();
  return {
    setData, to, fit, resize, invalidate,
    preset(name, ms) { const p = G.PRESET[name]; if (p) to(p[0], p[1], p[2] || natK(), ms); },
    setColor(fn, areaMap) { colorOf = fn; areaColor = areaMap || null; invalidate(); },
    select(p) { selected = p || null; invalidate(); },
    selectWard(g) { selWard = g || null; invalidate(); },
    zoom(f) { zoomAt(W / 2, H / 2, f); },
    get k() { return view.k; },
    destroy() { alive = false; ac.abort(); ro.disconnect(); if (raf) cancelAnimationFrame(raf); if (anim) cancelAnimationFrame(anim.id); },
  };
};
