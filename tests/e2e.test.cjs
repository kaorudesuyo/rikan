// 操作試験：4つの利用シーンを、スマホ幅とPC幅で実際に操作する。表示される数字はDBの期待値と照合する
const { start, open } = require('./_browser.cjs'), { core, report } = require('./_load.cjs');
const exp = require('./expected.json');
let S;
(async () => {
  const RK = core(); S = await start(8791); const fails = []; let checks = 0;
  const ok = (c, m) => { checks++; if (!c) fails.push(m); };
  const pct = (v, d) => (v * 100).toLocaleString('ja-JP', { minimumFractionDigits: d, maximumFractionDigits: d }) + '%';
  for (const [w, h] of [[390, 844], [360, 640], [1280, 800]]) {
    const tag = `[${w}px] `, { ctx, page, log } = await open(S.browser, S.base, w, h, '');
    const text = () => page.evaluate(() => document.getElementById('main').innerText);
    const noOverflow = async (name) => { await page.waitForTimeout(120); { const junk = await page.evaluate(() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), bad = []; for (let n; (n = w.nextNode());) { if (n.parentNode.closest('script,style,noscript')) continue; const m = /(^|[^A-Za-z])(false|true|undefined|null|NaN|Infinity|\[object Object\])([^A-Za-z]|$)/.exec(n.nodeValue); if (m) bad.push(n.nodeValue.trim().slice(0, 30)); } return bad; }); ok(junk.length === 0, tag + name + '：意図しない文字が表示されている「' + junk.join('｜') + '」'); } const o = await page.evaluate((W) => { const bad = []; /* スマホでは、はみ出すとブラウザが表示領域を広げてしまうため、端末の幅そのものと比べる */ if (document.scrollingElement.scrollWidth > W + 1) bad.push('横スクロールが発生（' + document.scrollingElement.scrollWidth + 'px）'); for (const e of document.querySelectorAll('#main *, .sheet *, .top *, .tabs *')) { if (e.closest('.chips,.mxwrap,canvas,svg')) continue; const r = e.getBoundingClientRect(); if (r.width && (r.right > W + 1 || r.left < -1) && getComputedStyle(e).position !== 'fixed' && !e.closest('.mapv')) { bad.push('はみ出し: ' + e.tagName + '.' + e.className + ' ' + (e.textContent || '').slice(0, 20)); break; } } for (const b of document.querySelectorAll('button:not([hidden])')) { const r = b.getBoundingClientRect(); if (r.width && r.height && (r.height < 35.5 || r.width < 35.5) && !b.closest('.mx')) { bad.push('押しにくい大きさ: ' + (b.textContent || b.getAttribute('aria-label')).slice(0, 16) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); break; } if (!(b.textContent.trim() || b.getAttribute('aria-label'))) { bad.push('名前のないボタン'); break; } } return bad; }, w); o.forEach((m) => ok(false, tag + name + '：' + m)); checks += 3; };
    const nav = async (v) => { await page.click((w < 900 ? '#tabs' : '#desk') + ` button[data-v="${v}"]`); await page.waitForTimeout(250); };

    // ── 俯瞰
    let t = await text();
    ok(t.includes(RK.HELD.length + '棟') && t.includes(RK.CORPS.length + 'の投資法人'), tag + '俯瞰：棟数・法人数の表示');
    ok(!/市場のいま|募集賃料|期待利回り|三鬼商事/.test(t), tag + '俯瞰：市場比較の欄が残っている');
    ok((await page.locator('.qs .qv').count()) === 5 && (await page.locator(w < 900 ? '#tabs button' : '#desk button').count()) === 6 && (await page.locator('.hud').innerText()).includes('棟'), tag + '俯瞰：4つの問いの予告図と現在地の表示');
    await noOverflow('俯瞰');
    ok(await page.evaluate(() => document.querySelectorAll('h1').length === 1), tag + '俯瞰：h1は1つ');

    // ── 利用者①：銘柄
    /* 輪（円グラフ）の検査用：画面にある内訳の輪を、区分ごとの角度（1周＝1）と凡例の文字に分解して返す。角度は描かれた線の長さから逆算する */
    const donuts = (root) => page.evaluate((root) => [...document.querySelectorAll(root + ' .dnt:not(.bare)')].map((d) => ({
      rings: [...d.querySelectorAll('g[data-r]')].map((g) => { const r = +g.dataset.r, C = 2 * Math.PI * r, o = {}; for (const e of g.querySelectorAll('.dn-s')) { const L = e.tagName === 'circle' ? C : e.getTotalLength(); o[e.dataset.i] = e.tagName === 'circle' ? 1 : L >= 2.9333 ? (L + 4.4) / C : L / (0.4 * C); } return o; }),
      rows: [...d.querySelectorAll('.dn-l li[data-i]')].map((li) => ({ k: li.querySelector('span').textContent, v: [...li.querySelectorAll('b')].map((b) => [...b.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('')) })),
      center: [...d.querySelectorAll('.dn-c > *')].map((e) => e.textContent), fits: (() => { const c = d.querySelector('.dn-c b'), g = d.querySelector('.dn-g').getBoundingClientRect(), b = c.getBoundingClientRect(); return c.scrollWidth <= c.clientWidth + 1 && b.width <= g.width * 0.62; })(),
      box: (() => { const g = d.querySelector('.dn-g').getBoundingClientRect(); return [g.width, g.height]; })(), title: (d.parentElement.querySelector('h3') || { textContent: '' }).textContent })), root);
    const ringOf = (sel) => page.evaluate((sel) => [...document.querySelectorAll(sel)].map((e) => { const r = +e.getAttribute('r'), a = parseFloat(e.style.strokeDasharray); return a / (2 * Math.PI * r); }), sel);
    const near = (a, b, d) => Math.abs(a - b) <= (d || 0.004);
    const sameMix = (ring, mix) => mix.every((v, i) => (v > 0.0005 ? near(ring[i] || 0, v) : ring[i] === undefined));
    await page.click('.qs li:nth-child(1) button'); await page.waitForTimeout(250);
    ok((await page.locator('.rank button').count()) === RK.CORPS.length, tag + '銘柄：全銘柄が並ぶ');
    ok((await page.locator('.rank button').first().innerText()).includes('日本ビルファンド'), tag + '銘柄：資産規模の首位');
    await noOverflow('銘柄一覧');
    /* 割合の物差し（5つ）は輪のタイル、それ以外は棒の行。輪の弧の長さ・全体の印の位置が、表示している数字と一致する */
    for (const [k, pie, dg] of [['含み益率', 0], ['都心5区比率', 1, 0], ['築30年以上の比率', 1, 0], ['NOI利回り', 0], ['稼働率', 1, 1], ['環境認証の比率', 1, 0], ['スポンサー系PM', 1, 0]]) {
      await page.click(`.chip:has-text("${k}")`); await page.waitForTimeout(900); ok((await page.locator('.rank button').count()) === RK.CORPS.length, tag + '銘柄：' + k + 'で並べ替え');
      const st = await page.evaluate(() => { const C = 2 * Math.PI * 18, rank = document.querySelector('.rank'); return { pie: rank.classList.contains('pie'), note: document.querySelector('.rank + .note').textContent,
        rows: [...rank.querySelectorAll('button')].map((b) => { const rg = b.querySelector('.rg'), k = rg.querySelector('.rg-k'), R = b.getBoundingClientRect(), G = rg.getBoundingClientRect(), V = b.querySelector('.v').getBoundingClientRect(), N = b.querySelector('.nm');
          return { na: b.classList.contains('na'), v: b.querySelector('.v').textContent, f: parseFloat(rg.querySelector('.rg-v').style.strokeDasharray) / C, ring: getComputedStyle(rg).display !== 'none', bar: getComputedStyle(b.querySelector('.tr')).display !== 'none', tick: k.getAttribute('visibility') === 'hidden' ? null : parseFloat((k.style.transform.match(/rotate\(([\d.]+)deg/) || [0, NaN])[1]) / 360,
            l: R.left, r: R.right, t: R.top, b: R.bottom, inRing: V.left >= G.left && V.right <= G.right && V.top >= G.top && V.bottom <= G.bottom, vw: V.width, gw: G.width, nameFits: N.scrollWidth <= N.clientWidth + 1 && N.getBoundingClientRect().bottom <= R.bottom + 0.5 }; }) }; });
      ok(st.pie === !!pie && st.rows.every((x) => x.ring === !!pie && x.bar === !pie), tag + '銘柄：' + k + ' は' + (pie ? '輪のタイル' : '棒の行') + 'で並ぶ');
      if (pie) { const all = parseFloat((st.note.match(/全体の値（([\d.]+)%）/) || [0, NaN])[1]) / 100, num = (x) => parseFloat(x.v) / 100, live = st.rows.filter((x) => !x.na), half = dg ? 0.0006 : 0.0051;
        ok(live.length > 15 && live.every((x) => near(x.f, num(x), half)) && st.rows.filter((x) => x.na).every((x) => x.f === 0 && x.v === '収録なし' && x.tick === null), tag + '銘柄：' + k + ' の輪の長さが数字と一致 ' + JSON.stringify(live.filter((x) => !near(x.f, num(x), half)).slice(0, 3)));
        ok(live.every((x, i) => i === 0 || num(live[i - 1]) >= num(x)) && live.every((x) => near(x.tick, all, half)), tag + '銘柄：' + k + ' は大きい順に並び、全体の印が注記の値の位置にある ' + all);
        ok(st.rows.every((x) => x.inRing && x.vw <= x.gw * 0.74 && x.nameFits), tag + '銘柄：' + k + ' の数字が輪の内側に収まり、銘柄名が欠けない ' + JSON.stringify(st.rows.filter((x) => !(x.inRing && x.vw <= x.gw * 0.74 && x.nameFits)).slice(0, 2)));
        { let hit = 0; const R = st.rows; for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) if (R[i].l < R[j].r - 0.5 && R[j].l < R[i].r - 0.5 && R[i].t < R[j].b - 0.5 && R[j].t < R[i].b - 0.5) hit++; ok(hit === 0 && R.every((x) => x.l >= -0.5 && x.r <= w + 0.5), tag + '銘柄：' + k + ' のタイルが重なっている・はみ出している（' + hit + '組）'); }
        await noOverflow('銘柄一覧（' + k + '・輪）'); } }
    ok((await page.locator('.rank button.na').count()) === RK.CORPS.filter((c) => exp.summ[c.id][15] == null).length, tag + '銘柄：PM未収録の銘柄は「収録なし」');
    await page.click('.rank button:has-text("日本ビルファンド")'); await page.waitForTimeout(250);
    t = await text(); const e = exp.summ.NBF;
    ok(t.includes(e[0] + '棟') && t.includes('1.76兆円') && t.includes('+' + pct(e[11], 1)) && t.includes(pct(e[10], 2)) && t.includes(pct(e[6], 1)) && t.includes(pct(e[8], 2)), tag + '銘柄：NBFの主要数字がDBと一致');
    ok(t.includes(pct(e[4], 0)) && t.includes('スポンサー系') && t.includes('CASBEE-不動産') && !/CASBEE(?!-)/.test(t), tag + '銘柄：立地・PM・認証の表示（CASBEEは種別つき）');
    /* 内訳の輪：立地・築年数・規模は、外側の輪＝この銘柄、内側の輪＝全体。角度がDBから独立に計算した構成比と一致し、凡例の文字とも一致する */
    { const nbf = RK.HELD.filter((p) => p.corp.id === 'NBF'), D = await donuts('.view'), P0 = (v) => pct(v, 0);
      const want = [['立地', RK.mix(nbf, (p) => p.ar, 6), RK.mix(RK.HELD, (p) => p.ar, 6), RK.AREAS], ['築年数', RK.mix(nbf, (p) => p.ageB, 5), RK.mix(RK.HELD, (p) => p.ageB, 5), RK.AGE_L], ['ビルの規模', RK.mix(nbf, (p) => p.sizeB, 4), RK.mix(RK.HELD, (p) => p.sizeB, 4), RK.SIZE_L]];
      ok(D.length === 5, tag + '銘柄：内訳の輪が5つ（立地・築年数・規模・PM会社・費用。GRESBの輪は別に数える） ' + D.length);
      want.forEach(([name, m, all, labels], i) => { const d = D[i], top = m.indexOf(Math.max(...m));
        ok(d && d.title.startsWith(name) && d.rings.length === 2 && sameMix(d.rings[0], m) && sameMix(d.rings[1], all), tag + '銘柄：' + name + 'の輪の角度が構成比と一致 ' + JSON.stringify(d && d.rings[0]));
        ok(d && d.rows.length === labels.length && d.rows.every((r, j) => r.k === labels[j] && r.v[0] === P0(m[j]) && r.v[1] === P0(all[j])), tag + '銘柄：' + name + 'の凡例がこの銘柄・全体の構成比と一致');
        ok(d && d.center[0] === labels[top] && d.center[1] === P0(m[top]) && d.center[2] === '全体 ' + P0(all[top]) && d.fits && near(d.box[0], d.box[1], 0.6), tag + '銘柄：' + name + 'の輪の中央は、いちばん大きい区分 ' + JSON.stringify(d && d.center)); });
      const pm = D[3], cost = D[4], yen = (s) => (/円$/.test(s) ? +s.replace(/[^\d]/g, '') : 0);
      ok(pm && near(pm.rings[0][0], e[15]) && near(pm.rings[0][1], 1 - e[15]) && pm.rows[0].v[0] === P0(e[15]) && pm.center[1] === P0(e[15]) && pm.fits, tag + '銘柄：PM会社の輪（スポンサー系の割合）がDBと一致 ' + JSON.stringify(pm && [pm.rings[0], pm.rows[0]]));
      { const a = cost.rows.map((r) => yen(r.v[0])), b = cost.rows.map((r) => yen(r.v[1])), sa = a.reduce((x, y) => x + y, 0), sb = b.reduce((x, y) => x + y, 0);
        ok(cost.rows.length === 5 && sa > 0 && sameMix(cost.rings[0], a.map((v) => v / sa)) && sameMix(cost.rings[1], b.map((v) => v / sb)) && yen(cost.center[1]) === sa && cost.fits, tag + '銘柄：費用の輪の角度が、凡例の金額の比と一致 ' + JSON.stringify([a, cost.rings[0], cost.center])); }
      /* 輪に触れると、その区分が中央に出る。離すと元に戻る */
      const li = '.view .dnt >> nth=0 >> .dn-l li[data-i="1"]'; await page.locator(li).scrollIntoViewIfNeeded();
      if (w >= 900) await page.hover(li); else await page.tap(li); await page.waitForTimeout(80);
      { const d = (await donuts('.view'))[0], m = want[0][1], all = want[0][2]; ok(d.center[0] === RK.AREAS[1] && d.center[1] === P0(m[1]) && d.center[2] === '全体 ' + P0(all[1]) && (await page.locator('.view .dnt >> nth=0').getAttribute('class')).includes('hot') && (await page.locator('.view .dnt >> nth=0 >> .dn-s.on').count()) === 2, tag + '銘柄：凡例に触れると、その区分の割合が中央に出る ' + JSON.stringify(d.center)); }
      if (w >= 900) await page.mouse.move(4, 300); else await page.tap(li); await page.waitForTimeout(80); ok((await donuts('.view'))[0].center[0] === RK.AREAS[want[0][1].indexOf(Math.max(...want[0][1]))], tag + '銘柄：輪から離れる（指はもう一度触れる）と中央が元に戻る');
      /* 割合ひとつの輪：稼働率・上位5棟への集中・環境認証 */
      const kr = await ringOf('.kv .rg .rg-v'), cr = await ringOf('.cring .rg .rg-v'), top5 = nbf.slice().sort((x, y) => (y.av || 0) - (x.av || 0)).slice(0, 5).reduce((s, p) => s + p.av, 0) / nbf.reduce((s, p) => s + (p.av || 0), 0);
      ok(kr.length === 2 && near(kr[0], e[6], 0.0006) && near(kr[1], top5, 0.0006), tag + '銘柄：稼働率と上位5棟への集中の輪が数字と一致 ' + JSON.stringify(kr));
      ok(cr.length === 1 && t.includes('認証のあるビル') && near(cr[0], parseFloat((await page.locator('.cring b').innerText())) / 100, 0.0051), tag + '銘柄：環境認証の輪が数字と一致 ' + JSON.stringify(cr)); }
    await noOverflow('銘柄プロフィール');
    await page.click('.chip:has-text("築年数")'); ok((await page.locator('.rows button').first().innerText()).length > 0, tag + '銘柄：保有ビルの並び替え');
    // ── 物件カード
    await page.click('.sec:last-child .rows button >> nth=0'); await page.waitForSelector('#psheet .sheet');
    ok(/~[A-Z]{3}-/.test(page.url()), tag + '物件カード：URLに反映');
    ok((await page.locator('#psheet .met > div').count()) === 5 && (await page.locator('#psheet canvas').count()) === 1, tag + '物件カード：指標と位置図');
    { const D = await donuts('#psheet'), num = (s) => (/百万円$/.test(s) ? +s.replace(/[^\d]/g, '') : 0); if (D.length) { const a = D[0].rows.map((r) => num(r.v[0])), sa = a.reduce((x, y) => x + y, 0);
        ok(D[0].rows.length === 5 && D[0].rings.length === 1 && sa > 0 && a.every((v, i) => (v > 0 ? near(D[0].rings[0][i] || 0, v / sa, 0.02) : true)) && D[0].fits, tag + '物件カード：費用の内訳の輪が、凡例の金額の比と合う ' + JSON.stringify([a, D[0].rings[0], D[0].center])); } else ok((await page.locator('#psheet').innerText()).includes('収支'), tag + '物件カード：費用の内訳がない物件'); }
    ok(!/CASBEE(?!-)/.test(await page.locator('#psheet').innerText()), tag + '物件カード：「CASBEE」単独の表記がある');
    await noOverflow('物件カード');
    await page.keyboard.press('Escape'); await page.waitForSelector('#psheet', { state: 'detached' });
    ok(!page.url().includes('~'), tag + '物件カード：Escで閉じる');

    // ── 利用者②：相場
    await nav('area');
    ok((await page.locator('.mx tbody tr').count()) === 6, tag + '相場：エリア6区分');
    const c0 = RK.HELD.filter((p) => p.ar === 0 && p.ageB === 0 && p.rpt != null).map((p) => p.rpt).sort((a, b) => a - b);
    ok((await page.locator('.mx tbody tr:first-child td:first-of-type').innerText()).includes(c0.length + '棟'), tag + '相場：マスの棟数');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await noOverflow('相場');
    await page.click('.mx tbody tr:first-child td:first-of-type button'); await page.waitForSelector('#lsheet .sheet');
    ok((await page.locator('#lsheet .rows > button').count()) === Math.min(40, RK.HELD.filter((p) => p.ar === 0 && p.ageB === 0).length), tag + '相場：マスから一覧');
    await page.click('#lsheet .rows > button >> nth=0'); await page.waitForSelector('#psheet .sheet'); await page.click('#psheet .x'); await page.waitForSelector('#psheet', { state: 'detached' });
    ok((await page.locator('#lsheet').count()) === 1, tag + '相場：物件カードを閉じると一覧に戻る');
    await page.click('#lsheet .x');
    for (const k of ['評価単価', 'NOI利回り', '稼働率', '賃料水準']) { await page.click(`.chip:has-text("${k}")`); ok((await page.locator('.mx tbody tr').count()) === 6, tag + '相場：' + k); }
    await page.click('.seg button:has-text("市・区")'); ok((await page.locator('.mx tbody tr').count()) > 15, tag + '相場：市・区の切り口');
    t = await text(); ok(!/市場と重ねる|期待利回り|三鬼商事|不動産投資家調査/.test(t), tag + '相場：市場比較の欄が残っている');
    await noOverflow('相場（市・区）');

    // ── 系列：デベロッパーの自社保有と、グループREITの比較
    await nav('group'); t = await text();
    ok((await page.locator('.ctl .chip').count()) === RK.DEVS.length && (await page.locator('.mirror .mr').count()) === 6 && (await page.locator('.duos .du').count()) === 3, tag + '系列：デベロッパー7社と、比較9項目（割合3つは輪、ほか6つは帯）');
    for (const d of RK.DEVS) {
      await page.click(`.ctl .chip:text-is("${d.short}")`); await page.waitForTimeout(220); t = await text();
      const L = RK.DPROPS.filter((p) => p.d === d.i), R = RK.HELD.filter((p) => p.corp === d.reit), a = RK.side(L), b = RK.side(R), e = exp.dev[d.id];
      const mt = (await page.locator('.mirror').innerText()) + '\n' + (await page.locator('.duos').innerText());
      ok(page.url().endsWith('#/group/' + d.id) && mt.includes(e[0] + '棟') && mt.includes(R.length + '棟') && mt.includes(pct(e[3] / e[0], 0)) && mt.includes(pct(b.c5, 0)) && mt.includes('+' + pct(e[4], 0)) && mt.includes('+' + pct(exp.summ[d.reit.id][11], 0)), tag + '系列：' + d.short + '×' + d.reit.short + ' の数字がDBと一致');
      ok(mt.includes(Math.round(a.age) + '年') && mt.includes(Math.round(a.fl) + '階') && t.includes(d.short) && t.includes(d.reit.short), tag + '系列：' + d.short + ' の築年・階数');
      { const ra = await ringOf('.duos .rg-v.a'), rb = await ringOf('.duos .rg-v.b'), D = await donuts('.view'), P0 = (v) => pct(v, 0);
        ok(ra.length === 3 && [a.c5, a.old, a.tall].every((v, i) => near(ra[i], v || 0, 0.0006)) && [b.c5, b.old, b.tall].every((v, i) => near(rb[i], v || 0, 0.0006)), tag + '系列：' + d.short + ' の割合の輪（外側＝デベロッパー、内側＝REIT）が数字と一致');
        ok(D.length === 3 && [[a.mixA, b.mixA, RK.AREAS], [a.mixG, b.mixG, RK.AGE_L], [a.mixF, b.mixF, RK.FL_L]].every(([ma, mb, L], i) => sameMix(D[i].rings[0], ma) && sameMix(D[i].rings[1], mb) && D[i].rows.every((r, j) => r.k === L[j] && r.v[0] === P0(ma[j]) && r.v[1] === P0(mb[j])) && D[i].fits), tag + '系列：' + d.short + ' の中身の分布の輪が構成比と一致'); }
    }
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await noOverflow('系列');
    const lit2 = await page.evaluate(() => { const c = document.querySelector('.gmap canvas'), dd = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let g = 0, bl = 0; for (let i = 0; i < dd.length; i += 16) { if (dd[i] > 180 && dd[i + 1] > 150 && dd[i + 2] < 200) g++; if (dd[i + 2] > 200 && dd[i] < 190) bl++; } return [g, bl]; });
    ok(lit2[0] > 5 && lit2[1] > 5, tag + '系列：地図に金（REIT）と青（デベロッパー）の灯り ' + lit2);
    await page.click('.two > div:first-child .rows button >> nth=0'); await page.waitForSelector('#psheet .sheet');
    const ds = await page.locator('#psheet').innerText();
    ok(/~D-[A-Z]{3}-\d\d$/.test(page.url()) && ds.includes('の自社保有') && ds.includes('帳簿価額') && ds.includes('有価証券報告書') && !/鑑定評価額の坪単価|NOI利回り/.test(ds), tag + '系列：デベロッパー保有ビルのカード');
    await noOverflow('デベロッパー保有ビルのカード'); await page.keyboard.press('Escape'); await page.waitForSelector('#psheet', { state: 'detached' });
    await page.goto(S.base + '/#/group/MOR~D-MOR-07'); await page.waitForSelector('#psheet .sheet');
    ok((await page.locator('#psheet').innerText()).includes('六本木ヒルズ森タワー'), tag + '系列：同じ名前のREIT保有ビルへの案内');
    await page.click('#psheet .rows button >> nth=0'); await page.waitForTimeout(250);
    ok(page.url().endsWith('~MHR-01') && (await page.locator('#psheet').innerText()).includes('同じ名前のデベロッパー保有ビル'), tag + '系列：REIT側のカードからも相互に辿れる');
    await page.click('#psheet button:has-text("スポンサーの森ビルと比べる")'); await page.waitForTimeout(250); ok(page.url().includes('#/group/MOR'), tag + '物件カード→系列');
    await page.goto(S.base + '/#/reit/NBF'); await page.waitForTimeout(250); await page.click('button:has-text("スポンサーの三井不動産の自社保有と比べる")'); await page.waitForTimeout(250); ok(page.url().endsWith('#/group/MFR'), tag + '銘柄→系列');
    await page.click('#sbtn'); await page.fill('.find input', '三菱地所'); ok((await page.locator('.find-b').innerText()).includes('デベロッパー'), tag + '検索：デベロッパー名');
    await page.fill('.find input', '丸の内ビル'); ok((await page.locator('.find .rows button:has-text("自社保有")').count()) >= 1, tag + '検索：デベロッパー保有ビル'); await page.keyboard.press('Escape');

    // ── 駅と路線
    { const top = RK.STATIONS.slice().sort((a, b) => b.reit.length - a.reit.length)[0], ote = RK.STATIONS.find((x) => x.name === '大手町');
      await page.goto(S.base + '/#/area'); await page.waitForTimeout(200); await page.click('.seg button:has-text("駅")'); await page.waitForTimeout(150);
      const r1 = await page.locator('.mx tbody tr').first().innerText();
      ok((await page.locator('.mx tbody tr').count()) === Math.min(24, RK.STATIONS.filter((x) => x.reit.length >= 5).length) && r1.includes(top.name + '駅') && r1.includes(top.reit.length + '棟'), tag + '相場：駅ごとの表（首位 ' + top.name + '駅 ' + top.reit.length + '棟）');
      await page.click('.seg button:has-text("路線")'); await page.waitForTimeout(150); ok((await page.locator('.mx tbody tr').count()) >= 10 && (await text()).includes('複数の路線'), tag + '相場：路線ごとの表'); await noOverflow('相場（路線）');
      await page.click('.seg button:has-text("エリア区分")');
      await page.click('#sbtn'); await page.fill('.find input', '大手町'); await page.click('.find .rows button:has-text("大手町駅")'); await page.waitForSelector('.map-card');
      const mc = await page.locator('.map-card').innerText();
      ok(mc.includes('大手町駅') && mc.includes(ote.reit.length + '棟') && mc.includes('東京メトロ'), tag + '地図：駅のカード（大手町駅 ' + ote.reit.length + '棟）');
      await page.click('.map-card .go'); await page.waitForSelector('#lsheet .sheet'); ok((await page.locator('#lsheet .rows > button').count()) === Math.min(40, ote.reit.length), tag + '地図：駅が最寄りのビルの一覧'); await page.click('#lsheet .x');
      const rb = page.locator('.map-zoom button[aria-label="駅と路線を表示"]'); await page.click('.map-card .x'); await rb.click(); ok((await rb.getAttribute('aria-pressed')) === 'false', tag + '地図：駅の表示を切り替え'); await rb.click();
      await page.goto(S.base + '/#/map~NBF-01'); await page.waitForSelector('#psheet .sheet'); ok(/最寄り駅（目安）[\s\S]{0,40}駅（約[\d,]+m）/.test(await page.locator('#psheet').innerText()), tag + '物件カード：最寄り駅'); await page.keyboard.press('Escape');
      // 系列の地図：ピンチ（スマホ）／Ctrl＋ホイール（PC）で拡大でき、ページ全体は拡大しない
      await page.goto(S.base + '/#/group/MEC'); await page.waitForTimeout(500);
      const snap = () => page.evaluate(() => document.querySelector('.gmap canvas').toDataURL().length), b0 = await snap(), bx = await page.locator('.gmap canvas').boundingBox(), cx = bx.x + bx.width / 2, cy = bx.y + bx.height / 2;
      if (w < 800) {   // 合成したタッチ操作はブラウザの入力状態に残るため、専用の画面を開いて試す
        const T = await open(S.browser, S.base, w, h, '#/group/MEC'), pg = T.page; await pg.waitForTimeout(500); await pg.evaluate(() => { const g = document.querySelector('.gmap'); window.scrollTo(0, g.getBoundingClientRect().top + scrollY - 120); }); await pg.waitForTimeout(200);
        const snap2 = () => pg.evaluate(() => document.querySelector('.gmap canvas').toDataURL().length), c0 = await snap2(), q = await pg.locator('.gmap canvas').boundingBox(), mx = q.x + q.width / 2, my = q.y + q.height / 2;
        const cdp = await T.ctx.newCDPSession(pg), tp = (d) => [{ x: mx - d, y: my, id: 1 }, { x: mx + d, y: my, id: 2 }];
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: tp(30) }); for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: tp(30 + i * 12) }); await pg.waitForTimeout(25); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await pg.waitForTimeout(300);
        ok((await snap2()) !== c0 && (await pg.evaluate(() => visualViewport.scale)) === 1, tag + '系列：ピンチで地図が拡大し、ページ全体は拡大しない');
        const y0 = await pg.evaluate(() => scrollY); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: mx, y: my + 80, id: 1 }] }); for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: mx, y: my + 80 - i * 22, id: 1 }] }); await pg.waitForTimeout(20); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await pg.waitForTimeout(400);
        ok((await pg.evaluate(() => scrollY)) > y0 + 50, tag + '系列：1本指の縦スワイプはページがスクロールする'); ok(T.log.length === 0, tag + '系列（タッチ）：コンソールに警告 ' + T.log.slice(0, 2).join('|')); await T.ctx.close();
      } else { await page.mouse.move(cx, cy); await page.mouse.wheel(0, -200); await page.waitForTimeout(150); ok((await page.locator('.gmap-h').innerText()).includes('Ctrl'), tag + '系列：ホイールだけのときは操作を案内');
        await page.evaluate(() => window.scrollTo(0, 0)); const b1 = await snap(); await page.keyboard.down('Control'); await page.mouse.wheel(0, -300); await page.keyboard.up('Control'); await page.waitForTimeout(200); ok((await snap()) !== b1, tag + '系列：Ctrl＋ホイールで地図が拡大'); } }

    // ── 利用者③：査定
    await nav('comps');
    ok((await page.locator('.est .big').innerText()).includes('億円'), tag + '査定：目安の表示');
    ok((await page.locator('.est ~ .rows button, .rows button').count()) >= 6, tag + '査定：比較に使ったビル');
    const before = await page.locator('.est .big').innerText();
    await page.fill('#c-ts', '4000'); await page.fill('#c-age', '8'); await page.selectOption('#c-ci', '大阪市'); await page.waitForTimeout(100);
    ok((await page.locator('.est .big').innerText()) !== before, tag + '査定：条件の変更で再計算');
    await page.fill('#c-noi', '900'); ok((await text()).includes('年間NOI'), tag + '査定：NOIからの試算');
    await page.fill('#c-ts', '5'); ok((await text()).includes('範囲で入力'), tag + '査定：範囲外の入力に案内');
    await page.fill('#c-ts', '-1e999'); await page.fill('#c-age', 'abc').catch(() => { }); ok((await text()).includes('範囲で入力'), tag + '査定：不正な数値に案内');
    await page.fill('#c-ts', '4000'); await page.fill('#c-age', '8'); await noOverflow('査定');
    await page.click('button:has-text("収録ビルから選ぶ")'); await page.fill('.find input', '六本木ヒルズ'); await page.click('.find .rows button >> nth=0'); await page.waitForTimeout(250);
    ok(page.url().includes('#/comps/MHR-') && (await text()).includes('条件を入れました'), tag + '査定：収録ビルを基準にする');

    // ── 利用者④：探す・地図
    await page.click('#sbtn'); await page.fill('.find input', '8952'); ok((await page.locator('.find .rows button').first().innerText()).includes('ジャパンリアルエステイト'), tag + '検索：証券コード');
    await page.fill('.find input', 'ｸﾞﾗﾝﾌﾛﾝﾄ'); ok((await page.locator('.find .rows button').count()) >= 1, tag + '検索：半角カナでも一致');
    await page.fill('.find input', 'zzzzqq'); ok((await page.locator('.find .hint').innerText()).includes('見つかりませんでした'), tag + '検索：0件の案内');
    await page.fill('.find input', '渋谷区'); await page.click('.find .rows button:has-text("東京都渋谷区")'); await page.waitForSelector('.map-card');
    ok((await page.locator('.map-card').innerText()).includes('東京都渋谷区') && !(await page.locator('.map-card').innerText()).includes('募集賃料'), tag + '地図：区の相場カード');
    await page.click('.map-card .go'); await page.waitForSelector('#lsheet .sheet'); ok((await page.locator('#lsheet .rows > button').count()) > 10, tag + '地図：区の一覧'); await page.click('#lsheet .x');
    for (const k of ['評価単価', 'NOI利回り', '築年数', '環境認証', '賃料水準']) { await page.click(`.map-top .chip:has-text("${k}")`); ok((await page.locator('.map-leg').innerText()).length > 5, tag + '地図：' + k + 'の凡例'); }
    await page.click('.map-top .chip:has-text("環境認証")');
    const names = await page.locator('.map-leg .chip').allInnerTexts();
    ok(JSON.stringify(names) === JSON.stringify(['すべて'].concat(['CASBEE-不動産', 'CASBEE-不動産／建築（区分不明）', 'CASBEE-ウェルネスオフィス', 'CASBEE-建築', 'BELS', 'DBJ Green Building認証', 'LEED O+M'])), tag + '地図：認証の種類の選択肢 ' + names.join(','));
    for (const n of names.slice(1)) { await page.click(`.map-leg .chip:text-is("${n}")`); const lt = await page.locator('.map-leg').innerText(); const want = RK.HELD.filter((p) => RK.certOf(p, n) !== null).length, got = [...lt.matchAll(/([\d,]+)棟/g)].reduce((a, m) => a + Number(m[1].replace(/,/g, '')), 0); ok(got === want && lt.startsWith(n), tag + '地図：' + n + ' の棟数（表示 ' + got + '／DB ' + want + '）'); }
    await page.click('.map-leg .chip:text-is("CASBEE-不動産")'); ok(/S\s*[\d,]+棟/.test(await page.locator('.map-leg').innerText()), tag + '地図：CASBEE-不動産のランク別表示');
    ok(!/CASBEE(?!-)/.test(await page.evaluate(() => document.body.innerText)), tag + '地図：「CASBEE」単独の表記がある');
    await page.click('.map-leg .chip:text-is("すべて")');
    await page.selectOption('.map-sel select >> nth=0', 'MHR'); await page.waitForTimeout(200);
    const lit = await page.evaluate(() => { const c = document.querySelector('.mapv canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 16) if (d[i] > 150 && d[i + 1] > 120) n++; return n; });
    ok(lit > 20, tag + '地図：灯りが描画されている（' + lit + '）');
    const box = await page.locator('.mapv canvas').boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.wheel(0, -400); await page.mouse.down(); await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2 + 40, { steps: 4 }); await page.mouse.up();
    await page.click('.map-zoom button >> nth=0'); await page.click('.map-zoom button >> nth=2'); await noOverflow('地図');
    await page.goto(S.base + '/#/map~NBF-01'); await page.waitForSelector('#psheet .sheet'); ok((await page.locator('#psheet h2').innerText()).includes('新宿三井ビルディング'), tag + '共有URLから物件カードを直接開ける');
    await page.click('#psheet button:has-text("地図で見る")'); await page.waitForSelector('.map-card'); ok((await page.locator('.map-card').innerText()).includes('新宿三井ビルディング'), tag + '物件カード→地図');
    await page.goBack(); await page.waitForTimeout(200); await page.goBack(); await page.waitForTimeout(200); ok(await page.evaluate(() => !!document.getElementById('main').firstChild), tag + '戻る操作で壊れない');
    await page.keyboard.press('Escape'); if (w >= 900) { await page.goto(S.base + '/#/home'); await page.keyboard.press('/'); ok((await page.locator('.find').count()) === 1, tag + '「/」キーで検索'); }
    // ── GRESB：銘柄の物差し、銘柄ごとの欄、物件カード、検索、共有URL
    await page.keyboard.press('Escape'); await page.goto(S.base + '/#/reit'); await page.waitForTimeout(250);
    await page.click('.chip:has-text("GRESB")'); await page.waitForTimeout(150);
    ok(page.url().endsWith('#/reit/gresb') && (await page.locator('.rank.g').count()) === 1, tag + 'GRESB：物差しを選ぶとURLに反映される');
    { const G = exp.gresb.summ, D = exp.gresb.diff, cnt = (v) => Object.values(G).filter((x) => x === v).length, N = RK.CORPS.length;
      /* 並び：星の多い順、同じ星の中はオフィスの鑑定評価額が大きい順（アプリの集計を使わず、ここで足し上げる） */
      const avOf = (c) => RK.HELD.filter((p) => p.corp === c).reduce((s, p) => s + (p.av || 0), 0), ord = RK.CORPS.slice().sort((x, y) => (G[y.id] || 0) - (G[x.id] || 0) || avOf(y) - avOf(x) || x.i - y.i);
      const st = await page.evaluate(() => { const R = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; };
        return { tiers: [...document.querySelectorAll('.rank.g .tier')].map((t) => ({ s: +t.dataset.s, na: t.classList.contains('na'), label: t.querySelector('.th').getAttribute('aria-label'), tn: t.querySelector('.tn').textContent, stars: t.querySelectorAll('.th .stars path.on').length, tc: t.querySelector('.tc').textContent, box: R(t), tnBox: R(t.querySelector('.tn')), tmBox: R(t.querySelector('.tm')),
          rows: [...t.querySelectorAll('.tb > button')].map((b) => { const gd = b.querySelector('.gd'), gv = b.querySelector('.gv'), nm = b.querySelector('.nm'); return { name: nm.textContent, s: +b.dataset.s, label: b.getAttribute('aria-label'), gd: gd ? gd.textContent : null, gdNo: gd ? gd.classList.contains('no') : null, gdBox: gd ? R(gd) : null, gv: gv ? gv.textContent : '', gvCls: gv ? gv.className : '', prev: b.querySelectorAll('.gp .stars path.on').length, gp: (b.querySelector('.gp') || { textContent: '' }).textContent, box: R(b), nmBox: R(nm), fits: nm.scrollWidth <= nm.clientWidth + 1 }; }) })),
          text: document.querySelector('.view').innerText, say: document.querySelector('.ghero .say').textContent, loose: document.querySelectorAll('.rank.g > button').length, W: innerWidth }; });
      const want = [5, 4, 3, 2, 1].filter((v) => cnt(v)).map((v) => [v, cnt(v)]).concat(cnt(null) ? [[0, cnt(null)]] : []);
      ok(JSON.stringify(st.tiers.map((x) => [x.s, x.rows.length])) === JSON.stringify(want) && st.loose === 0, tag + 'GRESB：星の段と銘柄数がDBと一致 ' + JSON.stringify(st.tiers.map((x) => [x.s, x.rows.length])));
      for (const x of st.tiers) ok(x.s ? x.tn === String(x.s) && x.stars === x.s && x.tc === x.rows.length + '銘柄' && x.label === x.s + 'スター、' + x.rows.length + '銘柄' && !x.na : x.na && x.stars === 0 && x.label.includes('確かめられなかった') && x.label.endsWith(x.rows.length + '銘柄'), tag + 'GRESB：' + (x.s || '未確認') + 'の段の見出し（数字・星の形・銘柄数） ' + JSON.stringify([x.tn, x.stars, x.tc, x.label]));
      const rows = st.tiers.flatMap((x) => x.rows.map((r) => Object.assign({ tier: x.s }, r)));
      ok(rows.length === N && rows.map((r) => r.name).join() === ord.map((c) => c.short).join(), tag + 'GRESB：全銘柄が、星の多い順・鑑定評価額の大きい順に並ぶ');
      for (const c of RK.CORPS) { const r = rows.find((x) => x.name === c.short), v = G[c.id], d = D[c.id], g = c.gr;
        ok(r && r.tier === (v || 0) && r.s === (v || 0), tag + 'GRESB：' + c.id + ' は ' + (v || '未確認') + ' の段にある');
        ok(r && (v == null ? r.gd === null && r.prev === (c.gp.s || 0) && r.gp.startsWith(RK.GRESB.prev + '年') : r.gd === (g.d || '–') && r.gdNo === !g.d && r.prev === 0), tag + 'GRESB：' + c.id + ' の開示評価の記号（未確認の銘柄は前年の星） ' + JSON.stringify(r && [r.gd, r.gdNo, r.prev]));
        ok(r && r.gv === (v == null || d === 0 ? '' : d == null ? '前年は未確認' : (v - d) + '→' + v) && (v == null || !d ? true : r.gvCls.includes(d > 0 ? 'up' : 'dn')), tag + 'GRESB：' + c.id + ' の前年からの動き ' + JSON.stringify(r && r.gv));
        ok(r && r.label.startsWith(c.short + '、') && (v == null ? r.label.includes('未確認') : r.label.includes(v + 'スター') && r.label.includes('開示評価' + (g.d || 'は出典に記載なし'))) && r.fits, tag + 'GRESB：' + c.id + ' の読み上げ用の説明 ' + (r && r.label)); }
      ok(!/グリーンスター|年連続|セクターリーダー/.test(st.text), tag + 'GRESB：一覧に出すのは星の数と開示評価だけ（連続年数・表彰は出さない）');
      ok(RK.CORPS.every((c) => !st.text.includes(c.code)), tag + 'GRESB：一覧に証券コードを出していない');
      { const up = Object.values(D).filter((x) => x > 0).length, dn = Object.values(D).filter((x) => x < 0).length; ok(st.say.includes((N - cnt(null)) + '銘柄が') && st.say.includes('5スターは' + cnt(5) + '銘柄') && st.say.includes((up + dn) + '銘柄（上がった' + up + '・下がった' + dn + '）'), tag + 'GRESB：冒頭の要約の数がDBと一致 ' + st.say); }
      /* 全体像の2つの輪：星の数の分布と、開示評価の分布 */
      { const D2 = await donuts('.ghero'), n = (v) => v + '銘柄', dOf = (x) => RK.CORPS.filter((c) => G[c.id] != null && c.gr.d === x).length, none = RK.CORPS.filter((c) => G[c.id] != null && !c.gr.d).length;
        const sw = [5, 4, 3, 2, 1].map((v) => [v + 'スター', cnt(v)]).concat(cnt(null) ? [['結果は未確認', cnt(null)]] : []), dw = ['A', 'B', 'C', 'D', 'E'].filter((x) => dOf(x)).map((x) => [x + '評価', dOf(x)]).concat(none ? [['出典に記載なし', none]] : [], cnt(null) ? [['結果は未確認', cnt(null)]] : []);
        ok(D2.length === 2 && D2[0].title.startsWith('GRESBスター') && D2[1].title.startsWith('開示評価'), tag + 'GRESB：全体像に輪が2つ（星の数・開示評価）');
        [[D2[0], sw], [D2[1], dw]].forEach(([d, wn], k) => { ok(d && d.rows.length === wn.length && d.rows.every((r, i) => r.k === wn[i][0] && r.v[0] === n(wn[i][1])) && sameMix(d.rings[0], wn.map((x) => x[1] / N)) && wn.reduce((s, x) => s + x[1], 0) === N && d.fits, tag + 'GRESB：' + (k ? '開示評価' : '星の数') + 'の輪の角度と凡例がDBと一致 ' + JSON.stringify(d && d.rows.map((r) => r.v[0]))); });
        ok(D2[0].center[1] === n(N - cnt(null)) && D2[1].center[1] === n(dw[0][1]), tag + 'GRESB：輪の中央の数 ' + JSON.stringify([D2[0].center, D2[1].center])); }
      /* 縦・横の並び：段の数字は左端がそろい、行は同じ高さ、開示評価の記号は列ごとに縦一列、銘柄名は列ごとに左端がそろう */
      { const T = st.tiers, cols = new Map(); for (const r of rows) { const k = Math.round(r.box.l); if (!cols.has(k)) cols.set(k, []); cols.get(k).push(r); }
        const same = (a, d) => a.every((x) => Math.abs(x - a[0]) <= (d || 0.6));
        ok(same(T.filter((x) => x.s).map((x) => x.tnBox.cx)) && same(T.map((x) => x.tmBox.l)) && same(T.map((x) => x.box.l)) && same(T.map((x) => x.box.r)), tag + 'GRESB：段の数字・見出しの位置が、すべての段でそろう ' + JSON.stringify(T.map((x) => [Math.round(x.tnBox.cx), Math.round(x.tmBox.l)])));
        ok(cols.size === (w >= 900 ? 2 : 1) && same([...cols.values()].map((c) => c[0].box.w), 1), tag + 'GRESB：銘柄の列は' + (w >= 900 ? 2 : 1) + '列で、同じ幅 ' + [...cols.keys()].join('/'));
        ok(same(rows.map((r) => r.box.h)), tag + 'GRESB：行の高さがすべて同じ ' + [...new Set(rows.map((r) => Math.round(r.box.h)))].join('/'));
        for (const [k, c] of cols) { const g = c.filter((r) => r.gdBox); ok(same(g.map((r) => r.gdBox.cx)) && same(c.map((r) => r.nmBox.l)) && g.every((r) => Math.abs(r.gdBox.cy - r.box.cy) <= 1 && Math.abs(r.gdBox.w - r.gdBox.h) < 0.6) && c.every((r) => Math.abs(r.nmBox.cy - r.box.cy) <= 1.5), tag + 'GRESB：列（x=' + k + '）の銘柄名と開示評価の記号が縦にそろう'); }
        if (w >= 900) { const a = [...cols.values()]; ok(T.every((x) => x.rows.length < 2 || Math.abs(x.rows[0].box.t - x.rows[1].box.t) <= 0.6) && a.length === 2, tag + 'GRESB：左右の列の行が、横にそろう'); }
        ok(rows.every((r) => r.box.l >= -0.5 && r.box.r <= st.W + 0.5 && r.box.h >= 44), tag + 'GRESB：行は画面の内側にあり、指で押せる高さ（44px以上）'); }
      /* 行を選ぶと銘柄が開き、戻ると同じ並びに戻る */
      await page.click('.rank.g button:has-text("ジャパンリアルエステイト")'); await page.waitForTimeout(450); ok(page.url().endsWith('#/reit/JRE') && (await page.locator('.gblk').count()) === 1, tag + 'GRESB：一覧の行から銘柄を開ける');
      await page.goBack(); await page.waitForTimeout(300); ok(page.url().endsWith('#/reit/gresb') && (await page.locator('.ghero').count()) === 1 && (await page.locator('.rank.g .tier').count()) === want.length, tag + 'GRESB：戻ると同じ並びに戻る'); }
    await noOverflow('銘柄一覧（GRESB）');
    await page.click('.rank button:has-text("日本ビルファンド")'); await page.waitForTimeout(500);
    ok(await page.evaluate(() => { const r = document.querySelector('.gblk').getBoundingClientRect(); return r.bottom > 60 && r.top < innerHeight; }), tag + 'GRESB：一覧から開くと、GRESBの欄が見える位置に来る');
    { const c = RK.CORP_BY.get('NBF'), b = (await page.locator('.gblk').innerText()).replace(/\s/g, '');
      const g = await page.evaluate(() => { const k = document.querySelector('.gcard'), C = 2 * Math.PI * 48, segs = [...k.querySelectorAll('.gseal .dn-s')].map((e) => ({ i: +e.dataset.i, f: e.tagName === 'circle' ? 1 : (e.getTotalLength() + 4.4) / C, c: e.getAttribute('stroke') })), ctr = k.querySelector('.gseal .dn-c b'), G = k.querySelector('.gseal .dn-g').getBoundingClientRect(), B = ctr.getBoundingClientRect();
        return { top: ctr.textContent, unit: k.querySelector('.gseal .dn-c span').textContent, st: k.querySelectorAll('.gc-top .stars path.on').length, segs, lit: segs.filter((x) => x.c === '#ecd5a4'), sc: [...k.querySelectorAll('.gsc i.on')].map((e) => e.textContent).join(''), scN: k.querySelectorAll('.gsc i').length, pos: k.querySelector('.gc-pos').textContent, label: k.getAttribute('aria-label'), inRing: B.left >= G.left + G.width * 0.2 && B.right <= G.right - G.width * 0.2 && B.top >= G.top + G.height * 0.14 && B.bottom <= G.bottom - G.height * 0.14, sq: Math.abs(G.width - G.height) < 0.6, hid: k.querySelector('.gseal .dnt').getAttribute('aria-hidden') }; });
      const same = RK.CORPS.filter((x) => x.gr.s === c.gr.s).length;
      ok(g.top === String(c.gr.s) && g.unit === 'スター' && g.st === c.gr.s && g.sc === c.gr.d && g.scN === 5 && g.label.includes(c.gr.s + 'スター') && g.label.includes('開示評価' + c.gr.d) && g.inRing && g.sq && g.hid === 'true', tag + 'GRESB：NBFの1枚（輪の中の星の数・星の形・開示評価の目盛り）がDBと一致 ' + JSON.stringify([g.top, g.st, g.sc, g.inRing]));
      ok(g.lit.length === 1 && g.lit[0].i === 5 - c.gr.s && near(g.lit[0].f, same / RK.CORPS.length) && g.pos === RK.CORPS.length + '銘柄のうち、' + c.gr.s + 'スターは' + same + '銘柄', tag + 'GRESB：NBFの輪は、28銘柄の分布のうち自分の段だけが明るい ' + JSON.stringify([g.lit, g.pos]));
      ok(b.includes(RK.GRESB.year + '年評価') && b.includes(RK.GRESB.prev + '年評価は' + c.gp.s + 'スター') && b.includes('1つ下がった') && b.includes(c.gr.d + '評価') && b.includes('点数は公表されていません') && b.includes('ポートフォリオ全体') && !/グリーンスター|年連続/.test(b), tag + 'GRESB：NBFの欄の文言（星の数と開示評価だけ） ' + b.slice(0, 120));
      const a = await page.evaluate(() => { const a = document.querySelector('.gblk a.ext'); return a && [a.getAttribute('href'), a.target, a.rel, a.getAttribute('referrerpolicy'), a.querySelector('.host').textContent, document.querySelectorAll('a').length]; });
      ok(a && a[0] === c.gr.url && a[1] === '_blank' && /noopener/.test(a[2]) && /noreferrer/.test(a[2]) && a[3] === 'no-referrer' && a[0].startsWith('https://' + a[4] + '/') && a[5] === 1, tag + 'GRESB：出典リンクは別タブ・noopener・noreferrer で、行き先の配信元を表示 ' + JSON.stringify(a)); }
    await noOverflow('銘柄プロフィール（GRESB）');
    await page.evaluate(() => window.scrollTo(0, 0)); await page.click('.back'); await page.waitForTimeout(300);
    ok(page.url().endsWith('#/reit/gresb') && (await page.locator('.rank.g').count()) === 1, tag + 'GRESB：「銘柄の一覧へ」でGRESBの並びに戻る');
    await page.click('.chip:has-text("資産規模")'); await page.waitForTimeout(150);
    ok(page.url().endsWith('#/reit') && (await page.locator('.rank.g').count()) === 0 && (await page.locator('.rank .tier').count()) === 0 && (await page.locator('.ghero').count()) === 0 && (await page.locator('.rank button').first().innerText()).includes('日本ビルファンド'), tag + 'GRESB：ほかの物差しに戻すと通常の並びに戻る');
    await page.goto(S.base + '/#/reit/SKR'); await page.waitForTimeout(300);
    { const b = (await page.locator('.gblk').innerText()).replace(/\s/g, ''), c = RK.CORP_BY.get('SKR'); ok(b.includes('公表を確かめられていません') && b.includes('未確認') && b.includes(RK.GRESB.prev + '年評価') && b.includes(c.gp.s + 'スター') && (await page.locator('.gc-top .stars path.on').count()) === 0 && (await page.locator('.gseal.na').count()) === 1 && (await page.locator('.gseal .dn-c b').innerText()) === '–' && (await page.locator('.gsc i.on').count()) === (c.gp.d ? 1 : 0) && !/グリーンスター|年連続/.test(b), tag + 'GRESB：結果を確かめられない銘柄の表示 ' + b.slice(0, 80)); }
    /* 全銘柄のGRESBの欄：横にはみ出さず、出典リンクが画面の内側に収まり、ほかの部品に隠れずに押せる位置にあること */
    for (const c of RK.CORPS) { await page.goto(S.base + '/#/reit/' + c.id); await page.waitForTimeout(90);
      const r = await page.evaluate((W) => { const b = document.querySelector('.gblk'), a = b.querySelector('a.ext'); if (!a) return { n: 0, ok: true }; a.scrollIntoView({ block: 'center' }); const q = a.getBoundingClientRect(), e = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return { n: 1, ok: q.left >= 0 && q.right <= W + 0.5 && q.height >= 24 && !!e && a.contains(e), sw: document.documentElement.scrollWidth }; }, w);
      ok(r.ok && (r.n === 0 || r.sw <= w + 1) && r.n === (c.gr.url || (!c.gr.doc && c.gp.url) ? 1 : 0), tag + 'GRESB：' + c.id + ' の欄と出典リンクの配置 ' + JSON.stringify(r)); }
    /* 物件カード：40件を抜き取り、カードの中身が横にはみ出さないこと */
    for (let i = 0; i < RK.PROPS.length; i += 25) { await page.goto(S.base + '/#/reit~' + RK.PROPS[i].id); await page.waitForSelector('#psheet .sheet');
      const o = await page.evaluate(() => { const b = document.querySelector('#psheet .sheet-b'); let bad = null; for (const e of b.querySelectorAll('*')) { const r = e.getBoundingClientRect(), q = b.getBoundingClientRect(); if (r.width > 0 && r.right > q.right + 1) { bad = e.tagName + ' ' + e.textContent.slice(0, 24); break; } } return [b.scrollWidth <= b.clientWidth + 1, bad]; });
      ok(o[0] && !o[1], tag + '物件カード ' + RK.PROPS[i].id + ' が横にはみ出す ' + o[1]); }
    await page.goto(S.base + '/#/reit'); await page.waitForSelector('#psheet', { state: 'detached' });
    await page.click('#sbtn'); await page.fill('.find input', 'gresb'); await page.click('.find .rows button:has-text("GRESBの評価")'); await page.waitForTimeout(300);
    ok(page.url().endsWith('#/reit/gresb') && (await page.locator('.rank .tier').count()) > 0 && (await page.locator('.ghero').count()) === 1, tag + 'GRESB：検索から一覧へ');
    await page.goto(S.base + '/#/reit/gresb~NBF-01'); await page.waitForSelector('#psheet .sheet');
    ok((await page.locator('#psheet').innerText()).replace(/\s/g, '').includes('保有法人のGRESB' + RK.CORP_BY.get('NBF').gr.s + 'スター（' + RK.GRESB.year + '年評価）') && (await page.locator('#psheet .gdd .stars path.on').count()) === RK.CORP_BY.get('NBF').gr.s, tag + 'GRESB：物件カードに保有法人の評価');
    await page.keyboard.press('Escape'); await page.waitForSelector('#psheet', { state: 'detached' });
    await page.goto(S.base + '/#/map/gresb'); await page.waitForTimeout(250); ok(await page.evaluate(() => RK.ui.st.view === 'map' && RK.ui.st.arg === null), tag + 'GRESB：地図は「gresb」を引数に取らない');
    // ── 縦・横の並び：全画面で、左右の端・列の幅・行の高さ・見出しの下の間隔がそろっていること
    { const audit = () => { const R = (e) => e.getBoundingClientRect(), r1 = (x) => Math.round(x * 10) / 10, issues = [], vis = (e) => { const r = R(e); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
        const sheet = document.querySelector('#psheet .sheet-b'), root = sheet || document.querySelector('.view .wrap'); if (!root) return ['画面の本体が見つからない'];
        const cs = getComputedStyle(root), rr = R(root), L = rr.left + parseFloat(cs.paddingLeft), Rt = rr.right - parseFloat(cs.paddingRight), tag = (e) => e.tagName.toLowerCase() + '.' + String(e.className.baseVal === undefined ? e.className : e.className.baseVal).split(' ').join('.') + ' "' + e.textContent.trim().slice(0, 12) + '"';
        /* 左端・右端：節の直下の部品は、本文の列の左端から始まり、右端を越えない */
        for (const e of sheet ? [...sheet.children] : [...root.querySelectorAll('.sec > *, .sec > div > h2, .sec > div > .lead')]) { if (!vis(e)) continue; const r = R(e), d = getComputedStyle(e).display; if (d === 'inline' || d === 'contents') continue;
          if (Math.abs(r.left - L) > 0.6) issues.push('左端が' + r1(r.left - L) + 'pxずれている ' + tag(e)); if (r.right > Rt + 0.6) issues.push('右端を' + r1(r.right - Rt) + 'px越えている ' + tag(e)); }
        /* 行の文字：一覧の行・比較の行の文字は、見出しと同じ左端から始まる（内側に字下げがない） */
        for (const e of root.querySelectorAll('.rows > button, .rank:not(.pie) button, .mr, .du, .qs button, .th')) { if (!vis(e)) continue; const c = getComputedStyle(e); if (parseFloat(c.paddingLeft) !== 0 || parseFloat(c.paddingRight) !== 0) issues.push('行の内側に字下げがある ' + tag(e)); }
        /* 格子：同じ格子の列は同じ幅、同じ段は同じ高さ */
        for (const g of root.querySelectorAll('.two, .three, .kv, .duos, .tb, .rank.pie')) { const ch = [...g.children].filter(vis); if (ch.length < 2) continue; const ws = [...new Set(ch.map((c) => Math.round(R(c).width)))]; if (ws.length > 1) issues.push('格子の列の幅がそろわない ' + ws.join('/') + ' ' + tag(g).slice(0, 28));
          if (g.matches('.kv, .duos, .rank.pie, .tb')) { const rows = new Map(); for (const c of ch) { const k = Math.round(R(c).top); (rows.get(k) || rows.set(k, []).get(k)).push(c); } for (const [, row] of rows) { const hs = [...new Set(row.map((c) => Math.round(R(c).height)))]; if (hs.length > 1) issues.push('同じ段の高さがそろわない ' + hs.join('/') + ' ' + tag(g).slice(0, 28)); } } }
        /* PC：2列・3列・数字の枠・GRESBの段は、同じ6列の格子（間隔40px）にのる。列の左端は 0・1/3・2/3 か 0・1/2 のどれか */
        if (innerWidth >= 900 && !sheet) { const W = Rt - L, c3 = (W - 80) / 3, c2 = (W - 40) / 2, okX = [0, c3 + 40, 2 * (c3 + 40), c2 + 40]; for (const e of root.querySelectorAll('.two > div, .three > div, .kv > div, .duos > .du, .tier > .th, .tb > button, .qs > li, .foot > div')) { if (!vis(e)) continue; const x = R(e).left - L; if (!okX.some((v) => Math.abs(v - x) <= 0.8)) issues.push('列の左端が格子にのっていない ' + r1(x) + ' ' + tag(e)); } }
        /* 一覧：行の左右の端がそろう */
        for (const g of root.querySelectorAll('.rows, .rank:not(.pie):not(.g)')) { const ch = [...g.querySelectorAll(':scope > button')].filter(vis); if (ch.length < 2) continue; const ls = [...new Set(ch.map((c) => Math.round(R(c).left)))], rs = [...new Set(ch.map((c) => Math.round(R(c).right)))]; if (ls.length > 1 || rs.length > 1) issues.push('行の左右の端がそろわない ' + ls.join('/') + '｜' + rs.join('/')); }
        /* 凡例・定義の表：数字の右端と、色の印の左端が縦にそろう */
        for (const g of root.querySelectorAll('.dn-l')) { for (const sel of ['li[data-i] b:first-of-type', 'li[data-i] b.r']) { const rs = [...new Set([...g.querySelectorAll(sel)].filter(vis).map((x) => Math.round(R(x).right)))]; if (rs.length > 1) issues.push('凡例の数字の右端がそろわない ' + rs.join('/')); } const is = [...new Set([...g.querySelectorAll('li[data-i] i')].map((x) => Math.round(R(x).left)))]; if (is.length > 1) issues.push('凡例の印の左端がそろわない ' + is.join('/')); }
        for (const g of root.querySelectorAll('dl.dl')) { const rs = [...new Set([...g.querySelectorAll('dd')].filter(vis).map((x) => Math.round(R(x).right)))]; if (rs.length > 1) issues.push('定義の表の値の右端がそろわない ' + rs.join('/')); }
        /* 間隔：節の上下の余白は全節で同じ。小見出しのすぐ下の間隔も同じ（系列の輪の小見出しを除く） */
        const pt = [...new Set([...root.querySelectorAll('.sec')].filter(vis).slice(1).map((s) => getComputedStyle(s).paddingTop + '/' + getComputedStyle(s).paddingBottom))]; if (pt.length > 1) issues.push('節の余白がそろわない ' + pt.join(' , '));
        if (!sheet) { const m = new Map(); for (const e of root.querySelectorAll('.two > div > h3, .three > div > h3, .gblk > h3')) { if (!vis(e)) continue; let n = e.nextElementSibling; while (n && !vis(n)) n = n.nextElementSibling; if (n) m.set(r1(R(n).top - R(e).bottom), tag(n).slice(0, 20)); } if (m.size > 1) issues.push('小見出しの下の間隔がそろわない ' + [...m].map(([k, v]) => k + '[' + v + ']').join(' , ')); }
        /* 切り替え：同じ並びの中で高さが同じ。並んだ切り替えどうしは、縦の中心がそろう */
        for (const g of document.querySelectorAll('.chips, .seg')) { const hs = [...new Set([...g.children].filter(vis).map((c) => Math.round(R(c).height)))]; if (hs.length > 1) issues.push('切り替えの高さがそろわない ' + hs.join('/')); }
        { const c = document.querySelector('.ctl .chip'), s = document.querySelector('.ctl .seg'); if (c && s && vis(c) && vis(s) && Math.abs(R(c).top - R(s).top) < 30 && Math.abs((R(c).top + R(c).bottom) - (R(s).top + R(s).bottom)) > 1.2) issues.push('切り替えの縦の中心がそろわない'); }
        /* 上部の帯：ロゴの左端と「探す」の右端が、本文の列の端にそろう */
        if (!sheet) { const b = R(document.querySelector('#brand')), sb = R(document.querySelector('#sbtn')); if (Math.abs(b.left - L) > 0.6 || Math.abs(sb.right - Rt) > 0.6) issues.push('上部の帯が本文の列とそろわない ' + r1(b.left - L) + '/' + r1(sb.right - Rt)); }
        if (document.documentElement.scrollWidth > innerWidth) issues.push('横にはみ出している');
        return issues; };
      for (const [name, hash, click] of [['俯瞰', '#/'], ['相場', '#/area'], ['相場（駅）', '#/area', '.seg button:has-text("駅")'], ['銘柄一覧', '#/reit'], ['銘柄一覧（輪）', '#/reit', '.chip:has-text("稼働率")'], ['銘柄一覧（GRESB）', '#/reit/gresb'], ['銘柄 NBF', '#/reit/NBF'], ['銘柄 UUR', '#/reit/UUR'], ['銘柄 SKR', '#/reit/SKR'], ['系列 三井不動産', '#/group/MFR'], ['系列 森ビル', '#/group/MOR'], ['査定', '#/comps'], ['物件カード', '#/reit/JRE~JRE-001'], ['物件カード（デベロッパー）', '#/group/MFR~D-MFR-01']]) {
        await page.goto(S.base + '/' + hash); await page.waitForTimeout(450); if (hash.includes('~')) await page.waitForSelector('#psheet .sheet'); if (click) { await page.click(click); await page.waitForTimeout(450); }
        const is = await page.evaluate(audit); ok(is.length === 0, tag + '並び：' + name + ' ' + is.slice(0, 4).join(' ／ ')); if (hash.includes('~')) { await page.keyboard.press('Escape'); await page.waitForSelector('#psheet', { state: 'detached' }); } } }
    /* カードと検索の並び：見出し・中身・閉じる印・下のボタンが、同じ左右の端にそろう */
    { await page.goto(S.base + '/#/reit/JRE~JRE-001'); await page.waitForSelector('#psheet .sheet');
      const s = await page.evaluate(() => { const R = (e) => e.getBoundingClientRect(), sh = document.querySelector('#psheet .sheet'), b = sh.querySelector('.sheet-b'), cs = getComputedStyle(b), L = R(b).left + parseFloat(cs.paddingLeft), Rt = R(b).right - parseFloat(cs.paddingRight), ac = [...sh.querySelectorAll('.acts .btn')].map(R), ic = R(sh.querySelector('.sheet-h .x svg'));
        return { h2: R(sh.querySelector('.sheet-h h2')).left - L, x: ic.right - Rt, acL: [...new Set(ac.map((r) => Math.round(r.left - L)))], acR: [...new Set(ac.map((r) => Math.round(Rt - r.right)))], acW: [...new Set(ac.filter((r, i) => !(i === ac.length - 1 && ac.length % 2)).map((r) => Math.round(r.width)))], acH: Math.min(...ac.map((r) => r.height)), n: ac.length, fits: [...sh.querySelectorAll('.acts .btn')].every((e) => e.scrollWidth <= e.clientWidth + 1) }; });
      ok(Math.abs(s.h2) <= 0.6 && Math.abs(s.x) <= 1 && s.acW.length === 1 && s.acL[0] === 0 && s.acR.includes(0) && s.acH >= 44 && s.fits, tag + '並び：物件カードの見出し・閉じる印・下のボタン ' + JSON.stringify(s));
      await page.keyboard.press('Escape'); await page.waitForSelector('#psheet', { state: 'detached' });
      await page.click('#sbtn'); await page.fill('.find input', '丸の内'); await page.waitForTimeout(250);
      const f = await page.evaluate(() => { const R = (e) => e.getBoundingClientRect(), rows = [...document.querySelectorAll('.find .rows > button')].map(R), L = rows[0].left, Rt = rows[0].right; return { icon: R(document.querySelector('.find-h > svg')).left - L, x: R(document.querySelector('.find-h .x svg')).right - Rt, h3: [...new Set([...document.querySelectorAll('.find-b h3')].map((e) => Math.round(R(e).left - L)))], rows: [...new Set(rows.map((r) => Math.round(r.left) + '/' + Math.round(r.right)))].length, sw: document.documentElement.scrollWidth <= innerWidth }; });
      ok(Math.abs(f.icon) <= 0.6 && Math.abs(f.x) <= 1 && f.h3.every((v) => v === 0) && f.rows === 1 && f.sw, tag + '並び：検索の入力欄と結果が、同じ左右の端にそろう ' + JSON.stringify(f));
      await page.keyboard.press('Escape'); await page.waitForTimeout(150); }
    ok(log.length === 0, tag + 'コンソールに警告・エラー：' + log.slice(0, 3).join(' | '));
    await ctx.close();
  }
  await S.stop(); report('操作試験（4つの利用シーン＋系列比較＋GRESB × 3画面幅）', fails, checks);
})().catch(async (e) => { console.error(e); try { if (S) await S.stop(); } catch { } process.exit(1); });
