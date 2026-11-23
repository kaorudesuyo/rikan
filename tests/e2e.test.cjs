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
    await page.click('.qs li:nth-child(1) button'); await page.waitForTimeout(250);
    ok((await page.locator('.rank button').count()) === RK.CORPS.length, tag + '銘柄：全銘柄が並ぶ');
    ok((await page.locator('.rank button').first().innerText()).includes('日本ビルファンド'), tag + '銘柄：資産規模の首位');
    await noOverflow('銘柄一覧');
    for (const k of ['含み益率', '都心5区比率', '築30年以上の比率', 'NOI利回り', '稼働率', '環境認証の比率', 'スポンサー系PM']) { await page.click(`.chip:has-text("${k}")`); ok((await page.locator('.rank button').count()) === RK.CORPS.length, tag + '銘柄：' + k + 'で並べ替え'); }
    ok((await page.locator('.rank button.na').count()) === RK.CORPS.filter((c) => exp.summ[c.id][15] == null).length, tag + '銘柄：PM未収録の銘柄は「収録なし」');
    await page.click('.rank button:has-text("日本ビルファンド")'); await page.waitForTimeout(250);
    t = await text(); const e = exp.summ.NBF;
    ok(t.includes(e[0] + '棟') && t.includes('1.76兆円') && t.includes('+' + pct(e[11], 1)) && t.includes(pct(e[10], 2)) && t.includes(pct(e[6], 1)) && t.includes(pct(e[8], 2)), tag + '銘柄：NBFの主要数字がDBと一致');
    ok(t.includes(pct(e[4], 0)) && t.includes('スポンサー系') && t.includes('CASBEE-不動産') && !/CASBEE(?!-)/.test(t), tag + '銘柄：立地・PM・認証の表示（CASBEEは種別つき）');
    await noOverflow('銘柄プロフィール');
    await page.click('.chip:has-text("築年数")'); ok((await page.locator('.rows button').first().innerText()).length > 0, tag + '銘柄：保有ビルの並び替え');
    // ── 物件カード
    await page.click('.sec:last-child .rows button >> nth=0'); await page.waitForSelector('#psheet .sheet');
    ok(/~[A-Z]{3}-/.test(page.url()), tag + '物件カード：URLに反映');
    ok((await page.locator('#psheet .met > div').count()) === 5 && (await page.locator('#psheet canvas').count()) === 1, tag + '物件カード：指標と位置図');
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
    ok((await page.locator('.ctl .chip').count()) === RK.DEVS.length && (await page.locator('.mirror .mr').count()) === 9, tag + '系列：デベロッパー7社と比較9項目');
    for (const d of RK.DEVS) {
      await page.click(`.ctl .chip:text-is("${d.short}")`); await page.waitForTimeout(220); t = await text();
      const L = RK.DPROPS.filter((p) => p.d === d.i), R = RK.HELD.filter((p) => p.corp === d.reit), a = RK.side(L), b = RK.side(R), e = exp.dev[d.id];
      const mt = await page.locator('.mirror').innerText();
      ok(page.url().endsWith('#/group/' + d.id) && mt.includes(e[0] + '棟') && mt.includes(R.length + '棟') && mt.includes(pct(e[3] / e[0], 0)) && mt.includes(pct(b.c5, 0)) && mt.includes('+' + pct(e[4], 0)) && mt.includes('+' + pct(exp.summ[d.reit.id][11], 0)), tag + '系列：' + d.short + '×' + d.reit.short + ' の数字がDBと一致');
      ok(mt.includes(Math.round(a.age) + '年') && mt.includes(Math.round(a.fl) + '階') && t.includes(d.short) && t.includes(d.reit.short), tag + '系列：' + d.short + ' の築年・階数');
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
    ok(log.length === 0, tag + 'コンソールに警告・エラー：' + log.slice(0, 3).join(' | '));
    await ctx.close();
  }
  await S.stop(); report('操作試験（4つの利用シーン＋系列比較 × 3画面幅）', fails, checks);
})().catch(async (e) => { console.error(e); try { if (S) await S.stop(); } catch { } process.exit(1); });
