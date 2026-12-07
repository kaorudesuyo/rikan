// 動きの試験：OSの「視差効果を減らす」を使わない設定（動きあり）で全画面を通し、
// 動きが終わったあとの文字と位置が、動きなしの場合と同じであること・途中で止まったままの部品がないことを確かめる
const { start } = require('./_browser.cjs'), { core, report } = require('./_load.cjs');
let S;
(async () => {
  const RK = core(); S = await start(8793); const fails = []; let checks = 0;
  const ok = (c, m) => { checks++; if (!c) fails.push(m); };
  const VIEWS = [['俯瞰', '#/'], ['相場', '#/area'], ['銘柄一覧', '#/reit'], ['銘柄一覧（GRESB）', '#/reit/gresb'], ['銘柄 NBF', '#/reit/NBF'], ['系列', '#/group/MFR'], ['査定', '#/comps'], ['物件カード', '#/reit/JRE~JRE-001']];
  const settle = async (page) => { /* 上から下まで送り、すべての節を画面に入れてから、動きが終わるのを待つ */
    await page.waitForTimeout(1900);
    for (let i = 0; i < 40; i++) { const done = await page.evaluate(() => { const b = document.querySelector('#psheet .sheet-b'); if (b) { const y = b.scrollTop; b.scrollTo({ top: y + b.clientHeight * 0.7, behavior: 'instant' }); return b.scrollTop === y; } const y = scrollY; scrollTo({ top: y + innerHeight * 0.7, behavior: 'instant' }); return scrollY === y; }); await page.waitForTimeout(140); if (done) break; }
    await page.waitForTimeout(2100); await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await page.waitForTimeout(250); };
  const snap = (page) => page.evaluate(() => { const root = document.querySelector('#psheet .sheet') || document.getElementById('main'), R = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top + scrollY), Math.round(r.width), Math.round(r.height)].join(','); };
    return { text: root.innerText.replace(/\d+\.\d+°[NE]/g, '').replace(/たとえば「[^」]*」/, 'ビル名・エリア・銘柄で探す').replace(/\s+/g, ' '), boxes: [...root.querySelectorAll('h2, h3, .kv > div, .dnt, .rows > button, .rank button, .tier, .gcard, .mr, .du, table.mx, .qs li')].map(R).join('|'),
      wait: root.querySelectorAll('.wait').length, hidden: [...root.querySelectorAll('.sec > *, .sheet-b > *')].filter((e) => getComputedStyle(e).opacity !== '1').length, named: [...document.querySelectorAll('[style]')].filter((e) => e.style.viewTransitionName).length, sw: document.documentElement.scrollWidth, W: innerWidth }; });
  for (const [w, h] of [[390, 844], [1280, 800]]) { const tag = `[${w}px] `, res = {};
    for (const mode of ['reduce', 'no-preference']) { const ctx = await S.browser.newContext({ viewport: { width: w, height: h }, reducedMotion: mode, hasTouch: w < 800, isMobile: w < 800 }), page = await ctx.newPage(), log = [];
      page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') log.push(m.text()); }); page.on('pageerror', (e) => log.push(e.message));
      await page.goto(S.base + '/'); await page.waitForTimeout(mode === 'reduce' ? 500 : 1700);
      for (const [name, hash] of VIEWS) { await page.evaluate((x) => { location.hash = x; }, hash); if (hash.includes('~')) await page.waitForSelector('#psheet .sheet'); await settle(page); res[mode + name] = await snap(page);
        if (hash.includes('~')) { await page.keyboard.press('Escape'); await page.waitForSelector('#psheet', { state: 'detached' }); } }
      if (mode === 'no-preference') {
        /* いまいる画面の印：選んだタブの真下にある */
        for (const v of ['area', 'comps', 'reit']) { await page.evaluate((x) => { location.hash = '#/' + x; }, v); await page.waitForTimeout(1100);
          const d = await page.evaluate((id) => { const nav = document.getElementById(id), cur = nav.querySelector('[aria-current=page]').getBoundingClientRect(), i = nav.querySelector('.ind').getBoundingClientRect(); return [Math.abs((i.left + i.width / 2) - (cur.left + cur.width / 2)), i.width, getComputedStyle(nav.querySelector('.ind')).opacity]; }, w < 900 ? 'tabs' : 'desk');
          ok(d[0] < 1 && d[1] > 10 && d[2] === '1', tag + '印が選んだ画面の真下にある（' + v + '） ' + JSON.stringify(d)); }
        /* 一覧で選んだ名前が見出しへ移る：終わったあとに、引き継ぎ用の名前が残らない。見出しは正しい銘柄 */
        await page.click('.rank button:has-text("KDX不動産")'); await page.waitForTimeout(1500);
        const c = await page.evaluate(() => [location.hash, document.querySelector('.view h2').textContent, [...document.querySelectorAll('[style]')].filter((e) => e.style.viewTransitionName).length]);
        ok(c[0] === '#/reit/KDX' && c[1].includes('不動産投資法人') && c[2] === 0, tag + '一覧から銘柄へ：見出しが正しく、引き継ぎ用の名前が残らない ' + JSON.stringify(c));
        /* 数字の立ち上げ：途中は元の値より小さく、終わりは元の文字列に戻る。桁区切りと小数の桁数は途中も保つ */
        const cu = await page.evaluate(() => new Promise((res) => { const e = document.createElement('p'); e.textContent = '鑑定 1,234.50億円（+25.8%）'; document.body.appendChild(e); RK.ui.count(e, 400); const seen = []; const t = setInterval(() => seen.push(e.textContent), 40); setTimeout(() => { clearInterval(t); const out = [seen, e.textContent]; e.remove(); res(out); }, 700); }));
        ok(cu[1] === '鑑定 1,234.50億円（+25.8%）' && cu[0].some((x) => x !== cu[1]) && cu[0].every((x) => /^鑑定 [\d,]+\.\d\d億円（\+\d+\.\d%）$/.test(x)), tag + '数字の立ち上げは、形を保ったまま元の文字列で終わる ' + JSON.stringify([cu[0].slice(0, 3), cu[1]]));
        /* 俯瞰：映している街へ地図で降りる。探す欄は、例を出していても押せば検索が開く */
        await page.evaluate(() => { location.hash = '#/'; }); await page.waitForTimeout(2400);
        const hb = await page.evaluate(() => { const b = document.querySelector('.hud-b'), r = b.getBoundingClientRect(); return [b.getAttribute('aria-label'), r.height, getComputedStyle(document.querySelector('.hud')).opacity]; });
        ok(/を地図で見る（[\d,]+棟、/.test(hb[0]) && hb[1] >= 36 && hb[2] === '1', tag + '俯瞰：映している街の名前と数字が、地図への入口になっている ' + JSON.stringify(hb));
        await page.click('.hud-b'); await page.waitForTimeout(2300); ok((await page.evaluate(() => location.hash)) === '#/map' && (await page.locator('.mapv canvas').count()) === 1, tag + '俯瞰：街の名前を押すと地図が開く');
        await page.evaluate(() => { location.hash = '#/'; }); await page.waitForTimeout(5600);
        const ask = await page.evaluate(() => { const a = document.querySelector('.ask'), s = a.querySelector('span'); return [a.getAttribute('aria-label'), s.textContent, s.scrollWidth <= s.clientWidth + 1 || getComputedStyle(s).textOverflow === 'ellipsis']; });
        ok(ask[0] === 'ビル名・エリア・銘柄で探す' && ask[1].length > 3 && ask[2], tag + '俯瞰：探す欄の例は、読み上げ用の名前を変えずに枠の中で入れ替わる ' + JSON.stringify(ask));
        await page.click('.ask'); await page.waitForTimeout(400); ok((await page.locator('.find input').count()) === 1, tag + '俯瞰：探す欄を押すと検索が開く'); await page.keyboard.press('Escape');
      }
      if (mode === 'no-preference') {
        /* 街から街への視点の移動：毎秒60コマの時計を試験側で進め、1コマごとの視点を記録する（実行環境の速さに左右されない）。
           ①動き出しと止まり際がゆるやか ②景色の流れる速さの山が1つ ③隣り合うコマで速さが急に変わらない ④引きすぎない ⑤目的地でぴたりと止まる、を確かめる */
        await page.evaluate(() => { location.hash = '#/area'; }); await page.waitForTimeout(900);
        for (const [a, z] of [['東京都心', '横浜'], ['横浜', '名古屋'], ['名古屋', '大阪'], ['大阪', '福岡'], ['福岡', '札幌'], ['仙台', '東京都心'], ['全国', '東京都心']]) {
          const r = await page.evaluate(([a, z]) => { const cv = document.createElement('canvas'), box = document.createElement('div'); document.body.appendChild(box); box.appendChild(cv);
            for (const [k, v] of [['position', 'fixed'], ['left', '0'], ['top', '0'], ['width', Math.min(innerWidth, 900) + 'px'], ['height', '600px'], ['z-index', '999']]) box.style.setProperty(k, v); cv.style.setProperty('width', '100%'); cv.style.setProperty('height', '100%');
            const raf = window.requestAnimationFrame, caf = window.cancelAnimationFrame; let q = [], now = 1000; window.requestAnimationFrame = (f) => { q.push(f); return q.length; }; window.cancelAnimationFrame = () => {};
            const pump = () => { const c = q; q = []; now += 1000 / 60; for (const f of c) f(now); };
            const log = []; let done = false; const map = RK.MapView(cv, { ambient: true, film: false, onMove: (lng, lat, k) => log.push([now, lng - 137, RK.geo.wy(lat), k]) }); map.setData(RK.HELD); map.resize(); pump();
            map.preset(a, 0); pump(); log.length = 0; map.preset(z, true, () => { done = true; }); let guard = 0; while (!done && guard++ < 3000) pump();
            const P = RK.geo.PRESET[z], cw = cv.clientWidth, nat = Math.min(cw / 17, 600 / 19); map.destroy(); box.remove(); window.requestAnimationFrame = raf; window.cancelAnimationFrame = caf;
            return { log, done, tx: P[0] - 137, ty: RK.geo.wy(P[1]), tk: P[2] || Math.max(12, nat), nat, W: cw }; }, [a, z]);
          const L = r.log, n = L.length, T = L[n - 1][0] - L[0][0], v = [], c = [];
          for (let i = 1; i < n; i++) { const kk = Math.sqrt(L[i][3] * L[i - 1][3]), px = (L[i][1] - L[i - 1][1]) * kk, py = (L[i][2] - L[i - 1][2]) * kk, pz = Math.log(L[i][3] / L[i - 1][3]) * r.W / 2; c.push([px, py, pz]); v.push(Math.hypot(px, py, pz) / (1000 / 60)); }   /* 景色の流れる速さ（px/ms）＝横の動きと、拡大縮小で画面の端の点が動く速さ */
          const peak = Math.max(...v), m = v.length, mid = v.slice(Math.floor(m * 0.25), Math.ceil(m * 0.75)), last = L[n - 1];
          const jerk = Math.max(...c.slice(1).map((x, i) => Math.hypot(x[0] - c[i][0], x[1] - c[i][1], x[2] - c[i][2]))) / (1000 / 60) / peak;   /* 隣り合うコマのあいだの、速さと向きの変化（山の速さに対する割合） */
          let turns = 0, sg = 0; for (const x of c) { const s = Math.abs(x[2]) < 1e-6 ? 0 : Math.sign(x[2]); if (s && sg && s !== sg) turns++; if (s) sg = s; }
          ok(r.done && T >= 1750 && T <= 6900, tag + '視点の移動 ' + a + '→' + z + '：時間が道のりに応じた範囲にある ' + Math.round(T) + 'ms');
          ok(v[0] < peak * 0.02 && v[m - 1] < peak * 0.02 && v[Math.floor(m * 0.08)] < peak * 0.25 && v[Math.floor(m * 0.92)] < peak * 0.25, tag + '視点の移動 ' + a + '→' + z + '：動き出しと止まり際がゆるやか ' + [v[0], v[Math.floor(m * 0.08)], peak, v[Math.floor(m * 0.92)], v[m - 1]].map((x) => x.toFixed(3)).join(' '));
          ok(Math.min(...mid) > peak * 0.6, tag + '視点の移動 ' + a + '→' + z + '：途中で止まりかけない（中ほどの最小は山の ' + (Math.min(...mid) / peak * 100).toFixed(0) + '%）');
          ok(jerk < 0.055, tag + '視点の移動 ' + a + '→' + z + '：隣り合うコマで速さと向きが急に変わらない（最大の変化は山の ' + (jerk * 100).toFixed(1) + '%）');
          ok(turns <= 1, tag + '視点の移動 ' + a + '→' + z + '：引く・寄るの切り替えは多くて1回（' + turns + '回）');
          ok(peak < r.W * 0.002, tag + '視点の移動 ' + a + '→' + z + '：流れが速すぎない（最大 ' + (peak * 1000 / r.W).toFixed(2) + ' 画面幅/秒）');
          ok(Math.min(...L.map((x) => x[3])) >= r.nat * 0.9, tag + '視点の移動 ' + a + '→' + z + '：日本全体が入る倍率より外へ引かない ' + Math.min(...L.map((x) => x[3])).toFixed(1) + ' / ' + r.nat.toFixed(1));
          ok(Math.abs(last[1] - r.tx) < 1e-4 && Math.abs(last[2] - r.ty) < 1e-4 && Math.abs(last[3] - r.tk) < 1e-3, tag + '視点の移動 ' + a + '→' + z + '：目的地でぴたりと止まる'); }
        /* 端の場合：ごくわずかな横移動＋大きな倍率の変化（計算が桁落ちしやすい組み合わせ）、同じ場所での倍率だけの変化、数でない行き先 */
        const edge = await page.evaluate(() => { const cv = document.createElement('canvas'), box = document.createElement('div'); document.body.appendChild(box); box.appendChild(cv);
          for (const [k, v] of [['position', 'fixed'], ['left', '0'], ['top', '0'], ['width', '390px'], ['height', '600px'], ['z-index', '999']]) box.style.setProperty(k, v); cv.style.setProperty('width', '100%'); cv.style.setProperty('height', '100%');
          const raf = window.requestAnimationFrame, caf = window.cancelAnimationFrame; let q = [], now = 1000; window.requestAnimationFrame = (f) => { q.push(f); return q.length; }; window.cancelAnimationFrame = () => {};
          const pump = () => { const c = q; q = []; now += 1000 / 60; for (const f of c) f(now); };
          const log = []; const map = RK.MapView(cv, { ambient: true, film: false, onMove: (lng, lat, k) => log.push([lng, lat, k]) }); map.setData(RK.HELD); map.resize(); pump();
          const run = (from, to) => { map.to(from[0], from[1], from[2], 0); pump(); log.length = 0; let done = false, g = 0; map.to(to[0], to[1], to[2], true, () => { done = true; }); while (!done && g++ < 3000) pump(); const bad = log.filter((x) => !x.every(Number.isFinite)).length, l = log[log.length - 1] || from; return { done, n: log.length, bad, end: l }; };
          const out = [];
          for (const d of [0.1, 0.02, 1e-3, 1e-7]) out.push(['わずかな横移動 ' + d + '度＋最大から全国へ', run([139.76, 35.68, 11000], [139.76 + d, 35.68, 0]), [139.76 + d, 35.68]]);
          out.push(['同じ場所で寄る', run([139.76, 35.68, 40], [139.76, 35.68, 9000]), [139.76, 35.68]]);
          out.push(['同じ場所・同じ倍率', run([139.76, 35.68, 900], [139.76, 35.68, 900]), [139.76, 35.68]]);
          const before = run([135.5, 34.7, 900], [135.5, 34.7, 900]).end; log.length = 0; let called = 0; map.to(NaN, 35, 900, true, () => { called++; }); map.to(139, Infinity, 900, true, () => { called++; }); map.to(139, 35, NaN, 800, () => { called++; }); for (let i = 0; i < 400; i++) pump();
          const stay = { called, bad: log.filter((x) => !x.every(Number.isFinite)).length };
          map.destroy(); box.remove(); window.requestAnimationFrame = raf; window.cancelAnimationFrame = caf; return { out, stay }; });
        for (const [name, r, to] of edge.out) ok(r.done && r.bad === 0 && Math.abs(r.end[0] - to[0]) < 1e-6 && Math.abs(r.end[1] - to[1]) < 1e-6, tag + '視点の移動（端の場合）' + name + '：数でない値を出さずに、行き先へ着く ' + JSON.stringify([r.done, r.n, r.bad, r.end]));
        ok(edge.stay.called === 3 && edge.stay.bad === 0, tag + '視点の移動（端の場合）数でない行き先・倍率：画面を壊さず、完了の合図は返す ' + JSON.stringify(edge.stay));
        /* 下絵を貼る移動（冒頭の夜景で使う方式）：あらかじめ描いた絵を貼って進む。毎コマ地図を描き直す方式（正解）と、同じ時刻・同じ視点で比べる。
           ①すべてのコマを下絵で描く ②出発の1コマ目と到着後が、止まっているときの表示と同じ ③途中の絵が正解と同じ位置にある（ずれていない） ④コマからコマへの変化に段差がない（絵の切り替わりで跳ねない） ⑤使った絵を片づける */
        for (const [a, z] of [['全国', '東京都心'], ['東京都心', '横浜'], ['横浜', '名古屋'], ['福岡', '札幌']]) {
          const r = await page.evaluate(async ([a, z]) => { const G = RK.geo, w = Math.min(innerWidth, 900), h = 560;
            const mk = (film, two) => { const cv = document.createElement('canvas'), box = document.createElement('div'); document.body.appendChild(box); box.appendChild(cv); for (const [k, v] of [['position', 'fixed'], ['left', '0'], ['top', '0'], ['width', w + 'px'], ['height', h + 'px'], ['z-index', '999']]) box.style.setProperty(k, v); cv.style.setProperty('width', '100%'); cv.style.setProperty('height', '100%'); const map = RK.MapView(cv, { ambient: true, film, two }); map.setData(RK.HELD); map.resize(); return { cv, box, map }; };
            const raf = window.requestAnimationFrame, caf = window.cancelAnimationFrame; let q = [], now = 1000; window.requestAnimationFrame = (f) => { q.push(f); return q.length; }; window.cancelAnimationFrame = () => {};
            const pump = () => { const c = q; q = []; now += 1000 / 60; for (const f of c) f(now); };
            const ST = { 東京都心: 1, 横浜: 1.5, 名古屋: 1.7, 大阪: 1.6, 福岡: 1.8, 札幌: 1.8, 仙台: 1.8 };
            const aim = (n) => { if (n === '全国') return [137.6, 37.4, 0]; const pr = G.PRESET[n], k = Math.max(520, Math.min(1500, w * 1.15)) * ST[n]; return [pr[0] - (w >= 900 ? (w * 0.13) / k : 0), G.latOf(G.wy(pr[1]) + (h * 0.14) / k), k]; };
            /* 画素を読むのは、読み取り用のキャンバスへ写してから（地図のキャンバスを直接読まない） */
            const rd = (W2, H2) => { const c = document.createElement('canvas'); c.width = W2; c.height = H2; const g = c.getContext('2d', { willReadFrequently: true }); return (cv, dx, dy) => { g.clearRect(0, 0, W2, H2); g.drawImage(cv, dx || 0, dy || 0, W2, H2); return g.getImageData(0, 0, W2, H2).data; }; };
            const A = mk(true, true), B = mk(false), C = mk(false), D = mk(true, false), full = rd(A.cv.width, A.cv.height), small = rd(200, Math.round(200 * h / w));
            const mad = (x, y) => { let s = 0; for (let i = 0; i < x.length; i += 4) s += Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]); return s / (x.length / 4) / 3; };
            const far = (x, y) => { let n = 0; for (let i = 0; i < x.length; i += 4) if (Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]) > 24) n++; return n / (x.length / 4); };
            const from = aim(a), t = aim(z); for (const m of [A, B, C, D]) m.map.to(from[0], from[1], from[2], 0); pump(); pump();
            const rest = full(A.cv).slice(); const p0 = RK.MapView.played || 0, l0 = A.map.stat.lived;
            await new Promise((ok) => A.map.prepare(t[0], t[1], t[2], ok)); const st = A.map.stat.film; await new Promise((ok) => D.map.prepare(t[0], t[1], t[2], ok)); const stD = D.map.stat.film, lD = D.map.stat.played;
            let dA = false, dB = false, dD = false; A.map.to(t[0], t[1], t[2], true, () => { dA = true; }); B.map.to(t[0], t[1], t[2], true, () => { dB = true; }); D.map.to(t[0], t[1], t[2], true, () => { dD = true; });
            let n = 0, first = null, prev = null; const ds = [], reg = [];
            while (!(dA && dB) && n < 2000) { pump(); n++; if (n === 1) first = [mad(rest, full(A.cv)), far(rest, full(A.cv))];
              const cur = small(A.cv).slice(); if (prev && !dA) ds.push(mad(prev, cur)); prev = cur;
              if (!dA && n % 23 === 11) { const b0 = small(B.cv).slice(); reg.push([mad(cur, b0), Math.min(mad(cur, small(B.cv, 2, 0)), mad(cur, small(B.cv, -2, 0)), mad(cur, small(B.cv, 0, 2)), mad(cur, small(B.cv, 0, -2)))]); } }
            C.map.to(t[0], t[1], t[2], 0); pump(); pump(); const end = [mad(full(C.cv).slice(), full(A.cv)), far(full(C.cv).slice(), full(A.cv))];
            const out = { n, st, first, end, ds, reg, played: A.map.stat.played, lived: A.map.stat.lived - l0, after: A.map.stat.film, direct: [dD, stD && stD.two === false, D.map.stat.played - lD, D.map.stat.lived, mad(full(C.cv).slice(), full(D.cv))] };
            /* 移動の途中で大きさが変わっても、止まらずに着く */
            A.map.to(from[0], from[1], from[2], 0); pump(); await new Promise((ok) => A.map.prepare(t[0], t[1], t[2], ok)); let dR = false; const l1 = A.map.stat.lived; A.map.to(t[0], t[1], t[2], true, () => { dR = true; }); for (let i = 0; i < 40; i++) pump();
            A.box.style.setProperty('width', (w - 30) + 'px'); A.map.resize(); let g = 0; while (!dR && g++ < 2000) pump(); out.resized = [dR, A.map.stat.lived - l1 > 0, A.map.stat.film === null];
            for (const m of [A, B, C, D]) { m.map.destroy(); m.box.remove(); } window.requestAnimationFrame = raf; window.cancelAnimationFrame = caf; return out; }, [a, z]);
          const nm = tag + '下絵を貼る移動 ' + a + '→' + z + '：', mx = Math.max(...r.ds); let step = 0; for (let i = 1; i < r.ds.length - 1; i++) step = Math.max(step, Math.abs(r.ds[i] - (r.ds[i - 1] + r.ds[i + 1]) / 2) / mx);
          ok(r.st && r.st.ready && r.st.n >= 2 && r.st.px > 0 && r.st.px < 36e6 && r.st.q.every((x) => x >= 0.3 && x <= 2), nm + '絵が用意できる（枚数・画素の合計・細かさが範囲内）' + JSON.stringify(r.st));
          ok(r.played === r.n - 1 && r.lived === 0, nm + 'すべてのコマを下絵で描く（下絵 ' + r.played + '、描き直し ' + r.lived + '、全 ' + r.n + '）');
          ok(r.first[0] < 0.25 && r.first[1] < 0.004, nm + '出発の1コマ目が、止まっているときの表示と同じ ' + JSON.stringify(r.first));
          ok(r.end[0] < 0.25 && r.end[1] < 0.004, nm + '到着後の表示が、はじめからその場所を描いた表示と同じ ' + JSON.stringify(r.end));
          ok(r.reg.length >= 3 && r.reg.every((x) => x[0] < 4 && x[0] < x[1]), nm + '途中の絵が、毎コマ描き直した絵と同じ位置にある（ずらすと差が増える）' + JSON.stringify(r.reg.map((x) => x.map((v) => +v.toFixed(2)))));
          ok(step < 0.08, nm + 'コマからコマへの変化に段差がない（最大 ' + (step * 100).toFixed(1) + '%）');
          ok(r.after === null, nm + '着いたら、使った絵を片づける');
          ok(r.st.two === true && r.direct[0] && r.direct[1] && r.direct[2] === r.n - 1 && r.direct[3] === 0 && r.direct[4] < 0.25, nm + 'もう一方の貼り方（濃さを指定してそのまま貼る）でも、すべてのコマを下絵で描いて同じ場所に着く ' + JSON.stringify(r.direct));
          ok(r.resized[0] && r.resized[1] && r.resized[2], nm + '途中で大きさが変わっても、描き直しに切り替えて着く ' + JSON.stringify(r.resized)); }
        /* 地図の拡大・縮小（操作する地図）。1コマずつ時計を進めて、視点と画面を記録する。
           ボタン：すぐ動き出す・跳ばない・指した場所が動かない・ちょうどの倍率で止まる・止まったあとの画面が、はじめからその倍率で描いた画面と同じ
           ホイール：刻みごとに跳ばず、目標へなめらかに近づく。ドラッグ：動かしているあいだ、地図を描き直さない */
        {
          const r = await page.evaluate(async () => { const G = RK.geo, w = Math.min(innerWidth, 900), h = 560, sleep = () => new Promise((ok) => setTimeout(ok, 0));
            const am = new Map(); for (const g of G.muni.geoms) am.set(g.p + g.n, RK.ramp(((g.lx * 7) % 1 + 1) % 1));
            const mk = () => { const cv = document.createElement('canvas'), box = document.createElement('div'), log = []; document.body.appendChild(box); box.appendChild(cv); for (const [k, v] of [['position', 'fixed'], ['left', '0'], ['top', '0'], ['width', w + 'px'], ['height', h + 'px'], ['z-index', '999']]) box.style.setProperty(k, v); cv.style.setProperty('width', '100%'); cv.style.setProperty('height', '100%');
              const map = RK.MapView(cv, { onMove: (lng, lat, k) => log.push([lng - 137, G.wy(lat), k]) }); map.setData(RK.HELD); map.setColor((p) => RK.ramp(Math.round((((p.av || 0) % 97) / 97) * 40) / 40), am); map.resize(); return { cv, box, map, log }; };
            const raf = window.requestAnimationFrame, caf = window.cancelAnimationFrame, pnow = performance.now; let q = [], now = 1000; window.requestAnimationFrame = (f) => { q.push(f); return q.length; }; window.cancelAnimationFrame = () => {}; performance.now = () => now;   /* 時計も試験側で進める（溶かして替える時間・止まったと見なす時間が、実行環境の速さに左右されない） */
            const pump = async () => { const c = q; q = []; now += 1000 / 60; for (const f of c) f(now); await sleep(); await sleep(); };
            const rd = (W2, H2) => { const c = document.createElement('canvas'); c.width = W2; c.height = H2; const g = c.getContext('2d', { willReadFrequently: true }); return (cv) => { g.clearRect(0, 0, W2, H2); g.drawImage(cv, 0, 0, W2, H2); return g.getImageData(0, 0, W2, H2).data.slice(); }; };
            const mad = (x, y) => { let s = 0; for (let i = 0; i < x.length; i += 4) s += Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]); return s / (x.length / 4) / 3; };
            const A = mk(), C = mk(), full = rd(A.cv.width, A.cv.height), small = rd(200, Math.round(200 * h / w)), out = {};
            const rest = async (m) => { let g = 0; do { await pump(); } while ((m.map.stat.busy || !m.map.stat.sharp) && g++ < 600); await pump(); };
            const home = async (k) => { for (const m of [A, C]) m.map.to(139.745, 35.672, k, 0); await rest(A); await rest(C); };
            /* ボタン（拡大・縮小・続けて3回） */
            for (const [name, fs] of [['in', [1.8]], ['out', [1 / 1.8]], ['in3', [1.8, 1.8, 1.8]]]) { await home(2600); A.log.length = 0; const v0 = A.map.stat.view.slice(), s0 = A.map.stat.syncs; let prev = small(A.cv), n = 0; const ks = [], ds = [], dx = [];
              for (const f of fs) A.map.zoom(f); const tk = v0[2] * fs.reduce((p, x) => p * x, 1);
              while (n < 400) { await pump(); n++; const v = A.map.stat.view; ks.push(v[2]); dx.push(Math.hypot(v[0] - v0[0], v[1] - v0[1]) * v[2]); const cur = small(A.cv); ds.push(mad(prev, cur)); prev = cur; if (Math.abs(v[2] - tk) < 1e-9 && n > 3) break; }
              const moveFrames = n; await rest(A); C.map.to(G.latOf ? v0[0] + 137 : 0, G.latOf(v0[1]), tk, 0); await rest(C);
              out[name] = { n: moveFrames, k0: v0[2], tk, ks, drift: Math.max(...dx), ds, syncs: A.map.stat.syncs - s0, end: mad(full(A.cv), full(C.cv)), endK: A.map.stat.view[2] }; }
            /* ホイール：3刻み（1刻み＝100）を、少しずつ間をあけて送る。指している場所は画面の右下寄り */
            { await home(2600); const R = A.cv.getBoundingClientRect(), px = Math.round(R.width * 0.7), py = Math.round(R.height * 0.62), v0 = A.map.stat.view.slice(), wx0 = v0[0] + (px - R.width / 2) / v0[2], wy0 = v0[1] + (py - R.height / 2) / v0[2], ks = [], an = []; let n = 0;
              const tk = v0[2] * Math.exp(100 * 0.0018 * 3), ev = () => A.cv.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, clientX: R.left + px, clientY: R.top + py, bubbles: true, cancelable: true }));
              while (n < 300) { if (n === 0 || n === 5 || n === 10) ev(); await pump(); n++; const v = A.map.stat.view; ks.push(v[2]); an.push(Math.hypot(v[0] + (px - R.width / 2) / v[2] - wx0, v[1] + (py - R.height / 2) / v[2] - wy0) * v[2]); if (n > 12 && Math.abs(v[2] - tk) < 1e-9) break; }
              await rest(A); out.wheel = { n, k0: v0[2], tk, ks, anchor: Math.max(...an), an: an.filter((x, i) => i % 6 === 0).map((x) => +x.toFixed(3)), sharp: A.map.stat.sharp }; }
            /* 極端な量・数でない倍率を渡しても、視点が壊れない */
            { await home(2600); const R = A.cv.getBoundingClientRect(), bad = []; for (const dy of [1e9, -1e9, 1e300, -1e300]) { A.cv.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, clientX: Math.round(R.left + 100), clientY: Math.round(R.top + 100), bubbles: true, cancelable: true })); await pump(); await pump(); bad.push(A.map.stat.view.every(Number.isFinite)); }
              await rest(A); const k1 = A.map.stat.view[2]; for (const f of [NaN, 0, -2, Infinity, -Infinity]) { A.map.zoom(f); await pump(); await pump(); } await rest(A); out.guard = { fin: bad.every(Boolean) && A.map.stat.view.every(Number.isFinite), same: A.map.stat.view[2] === k1, k: k1 }; }
            /* ドラッグ：画面の幅の5%ぶん、マウスで動かす */
            { await home(2600); const R = A.cv.getBoundingClientRect(), s0 = A.map.stat.syncs, sh0 = A.map.stat.shots, v0 = A.map.stat.view.slice(), pe = (t, x, y) => A.cv.dispatchEvent(new PointerEvent(t, { pointerId: 7, pointerType: 'mouse', clientX: R.left + x, clientY: R.top + y, bubbles: true, cancelable: true, buttons: 1 }));
              pe('pointerdown', 300, 300); let n = 0; for (let i = 1; i <= 20; i++) { pe('pointermove', 300 - i * (R.width * 0.0025), 300); await pump(); n++; } const mid = A.map.stat; pe('pointerup', 300 - R.width * 0.05, 300); await rest(A);
              out.drag = { moved: (A.map.stat.view[0] - v0[0]) * v0[2], want: R.width * 0.05, syncs: mid.syncs - s0, shots: mid.shots - sh0, sharp: A.map.stat.sharp }; }
            for (const m of [A, C]) { m.map.destroy(); m.box.remove(); } window.requestAnimationFrame = raf; window.cancelAnimationFrame = caf; performance.now = pnow; return out; });
          for (const [name, label, dir] of [['in', '拡大ボタン', 1], ['out', '縮小ボタン', -1], ['in3', '拡大ボタンを続けて3回', 1]]) { const z = r[name], nm = tag + '地図の' + label + '：', st = z.ks.map((k, i) => Math.log(k / (i ? z.ks[i - 1] : z.k0)) * dir), tot = Math.abs(Math.log(z.tk / z.k0)), mx = Math.max(...z.ds); let step = 0; for (let i = 1; i < z.ds.length - 1; i++) step = Math.max(step, Math.abs(z.ds[i] - (z.ds[i - 1] + z.ds[i + 1]) / 2) / mx);
            ok(st[0] > 0 && st[0] < st[1] && st[1] < st[2], nm + '押した次のコマから動き出し、速さは0からなめらかに上がる ' + st.slice(0, 3).map((x) => x.toFixed(4)).join(' '));
            ok(st.every((x) => x > -1e-9) && Math.max(...st) < tot * 0.2, nm + '行き過ぎ・後戻りがなく、1コマで全体の2割以上は跳ばない（最大 ' + (Math.max(...st) / tot * 100).toFixed(1) + '%）');
            ok(z.n >= 15 && z.n <= 110, nm + '0.25〜1.8秒かけて動く（' + z.n + 'コマ）');
            ok(z.drift < 0.01, nm + '画面の中央が動かない（ずれ ' + z.drift.toFixed(4) + 'px）');
            ok(Math.abs(z.endK - z.tk) < 1e-9, nm + 'ちょうどの倍率で止まる');
            ok(z.end < 0.3, nm + '止まったあとの画面が、はじめからその倍率で描いた画面と同じ（差 ' + z.end.toFixed(3) + '）');
            ok(step < 0.2, nm + 'コマからコマへの変化に大きな段差がない（最大 ' + (step * 100).toFixed(1) + '%）' + JSON.stringify(z.ds.slice(0, 30).map((x) => +x.toFixed(2))));
            ok(dir > 0 ? z.syncs === 0 : z.syncs <= 1, nm + '動いているあいだ、地図をその場で描き直さない（' + z.syncs + '回）'); }
          { const z = r.wheel, nm = tag + '地図のホイール拡大：', st = z.ks.map((k, i) => Math.log(k / (i ? z.ks[i - 1] : z.k0))), tot = Math.log(z.tk / z.k0);
            ok(st[0] > 0 && st[0] < st[1], nm + '回した次のコマから、速さ0からなめらかに動き出す'); ok(st.every((x) => x > -1e-9) && Math.max(...st) < tot * 0.12, nm + '刻みごとに跳ばない（1コマの最大 ' + (Math.max(...st) / tot * 100).toFixed(1) + '%。3刻みを一度に跳ぶと33%）');
            ok(z.n > 20 && z.n < 200 && Math.abs(z.ks[z.ks.length - 1] - z.tk) < 1e-9, nm + '目標の倍率にちょうど着く（' + z.n + 'コマ）'); ok(z.anchor < 0.01, nm + '指している場所が動かない（ずれ ' + z.anchor.toFixed(4) + 'px）' + JSON.stringify(z.an)); ok(z.sharp, nm + '止まったあと、くっきりした絵に替わる'); }
          ok(r.guard.fin && r.guard.same && r.guard.k >= 12 && r.guard.k <= 42000, tag + '地図の拡大・縮小：極端な量のホイール・数でない倍率を渡しても、視点が数のまま保たれ、倍率は上限・下限の中に収まる ' + JSON.stringify(r.guard));
          { const z = r.drag, nm = tag + '地図のドラッグ：'; ok(Math.abs(z.moved - z.want) < 0.5, nm + '動かした分だけ動く（' + z.moved.toFixed(1) + ' / ' + z.want.toFixed(1) + 'px）'); ok(z.syncs === 0, nm + '動かしているあいだ、その場での描き直しをしない（手元の絵を動かす。次の絵は裏で描く）' + JSON.stringify([z.syncs, z.shots])); ok(z.sharp, nm + '離したあと、くっきりした絵に替わる'); }
        }
        /* 冒頭の画面：街に着いてから次の街へ出発する（移動の途中で次の移動が始まらない） */
        const use0 = await page.evaluate(() => [RK.MapView.played || 0, RK.MapView.lived || 0]);
        await page.evaluate(() => { location.hash = '#/'; }); await page.waitForTimeout(600);
        const seq = await page.evaluate(() => new Promise((res) => { const out = []; let last = '', moving = false, still = 0, name = ''; const t0 = performance.now(); const tick = () => { const e = document.querySelector('.hud .num'), b = document.querySelector('.hud-b'); if (!e || !b) { requestAnimationFrame(tick); return; } const s = e.textContent, nm = b.getAttribute('aria-label'), t = performance.now() - t0;
          if (nm !== name) { out.push(['name', t, moving]); name = nm; } if (s !== last) { if (!moving) { moving = true; out.push(['go', t]); } still = 0; } else if (moving && ++still > 20) { moving = false; out.push(['stop', t]); } last = s; if (t < 15000) requestAnimationFrame(tick); else res(out); }; requestAnimationFrame(tick); }));
        const names = seq.filter((x) => x[0] === 'name'), stops = seq.filter((x) => x[0] === 'stop'), goes = seq.filter((x) => x[0] === 'go');
        const use = await page.evaluate(() => [RK.MapView.played || 0, RK.MapView.lived || 0]);
        ok(use[0] - use0[0] > 100 && use[1] === use0[1], tag + '俯瞰：街から街への移動は、すべてのコマを下絵で描いている（下絵 ' + (use[0] - use0[0]) + '、描き直し ' + (use[1] - use0[1]) + '）');
        ok(names.length >= 2 && goes.length >= 2 && stops.length >= 1 && goes[1][1] - stops[0][1] > 3500, tag + '俯瞰：街に着いて止まってから、次の街へ向かう ' + JSON.stringify(seq.map((x) => [x[0], Math.round(x[1])])));
      }
      ok(log.length === 0, tag + '（' + mode + '）コンソールに警告・エラー：' + log.slice(0, 3).join(' | ')); await ctx.close(); }
    for (const [name] of VIEWS) { const a = res['reduce' + name], b = res['no-preference' + name];
      ok(a.text === b.text, tag + name + '：動きが終わったあとの文字が、動きなしの場合と同じ ' + (() => { let i = 0; while (i < a.text.length && a.text[i] === b.text[i]) i++; return JSON.stringify([a.text.slice(Math.max(0, i - 12), i + 20), b.text.slice(Math.max(0, i - 12), i + 20)]); })());
      ok(a.boxes === b.boxes, tag + name + '：動きが終わったあとの位置と大きさが、動きなしの場合と同じ');
      ok(b.wait === 0 && b.hidden === 0 && b.named === 0, tag + name + '：現れないままの部品・残った引き継ぎ名がない ' + JSON.stringify([b.wait, b.hidden, b.named]));
      ok(b.sw <= b.W, tag + name + '：動きありでも横にはみ出さない'); } }
  await S.stop(); report('動きの試験（動きあり × 2画面幅）', fails, checks);
})().catch(async (e) => { console.error(e); try { if (S) await S.stop(); } catch { } process.exit(1); });
