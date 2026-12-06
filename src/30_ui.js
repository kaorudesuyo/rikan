'use strict';
/* 利瞰 RIKAN — 画面の枠組み（ルーター・検索・シート・物件カード） */
RK.ui = (function () {
  const { h, s, icon, F, nil, HELD, PROPS, PROP_BY, CORPS, CORP_BY, AREAS, AGE_L, DEVS, DEV_BY, DPROPS, DPROP_BY } = RK;
  const main = document.getElementById('main'), layer = document.getElementById('layer');
  const ALL = RK.agg(HELD);

  /* ---------- 指標の定義（地図・相場・一覧で共通） ---------- */
  const MET = {
    rpt: { label: '賃料水準', long: '月坪収入単価', su: '千円/坪・月', f: (p) => p.rpt, fmt: (v) => F.yen(v), cell: (v) => F.n(v / 1000, 1) },
    up: { label: '評価単価', long: '鑑定評価額の坪単価', su: '万円/坪', f: (p) => p.up, fmt: (v) => F.man(v), cell: (v) => F.n(v) },
    yn: { label: 'NOI利回り', long: 'NOI利回り（鑑定評価額ベース）', su: '%', f: (p) => p.yn, fmt: (v) => F.pct(v, 2), cell: (v) => F.n(v * 100, 1) },
    occ: { label: '稼働率', long: '期末稼働率', su: '%', f: (p) => p.occ, fmt: (v) => F.pct(v, 1), cell: (v) => F.n(v * 100, 1) },
    age: { label: '築年数', long: '築年数', su: '年', f: (p) => p.age, fmt: (v) => F.n(v, 1) + '年', cell: (v) => F.n(v) },
    bk: { label: '帳簿価額', long: '期末帳簿価額', su: '', f: (p) => p.bk, fmt: (v) => F.oku(v), cell: (v) => F.oku(v) },
    av: { label: '鑑定評価額', long: '期末鑑定評価額', su: '', f: (p) => p.av, fmt: (v) => F.oku(v), cell: (v) => F.oku(v) },
    ugr: { label: '含み損益率', long: '含み損益率（鑑定評価額÷帳簿価額−1）', su: '%', f: (p) => p.ugr, fmt: (v) => F.spct(v, 1), cell: (v) => F.n(v * 100) },
  };
  for (const k in MET) { const a = RK.vals(HELD, MET[k].f); MET[k].lo = RK.quant(a, 0.05); MET[k].hi = RK.quant(a, 0.95); MET[k].n = a.length; }
  const tOf = (m, v) => (nil(v) ? null : (v - m.lo) / (m.hi - m.lo || 1));

  /* ---------- ルーター ---------- */
  const VIEWS = [['home', '俯瞰', 'home'], ['map', '地図', 'map'], ['area', '相場', 'area'], ['reit', '銘柄', 'reit'], ['group', '系列', 'group'], ['comps', '査定', 'comps']];
  const TITLE = { home: 'J-REITのオフィスビルを俯瞰する', map: '地図', area: 'エリア×築年の相場', reit: '銘柄', group: 'デベロッパーとグループREITの比較', comps: '似たビルから査定' };
  const builders = {};
  const st = { view: null, arg: null, prop: null, cur: null };
  const RX = /^#\/(home|map|area|reit|group|comps)(?:\/([A-Za-z0-9-]{1,12}))?(?:~([A-Za-z0-9-]{1,12}))?$/;
  function parse() {
    const m = RX.exec(location.hash) || [];
    let view = m[1] || 'home', arg = m[2] || null, prop = m[3] || null;
    /* 銘柄の一覧は「gresb」を引数に取れる（GRESBの物差しで並べた状態を、そのまま共有できる） */
    if (arg && !(view === 'reit' ? CORP_BY.has(arg) || arg === 'gresb' : view === 'map' ? CORP_BY.has(arg) : view === 'comps' ? PROP_BY.has(arg) : view === 'group' ? DEV_BY.has(arg) : false)) arg = null;
    if (prop && !PROP_BY.has(prop) && !DPROP_BY.has(prop)) prop = null;
    return { view, arg, prop };
  }
  const href = (view, arg, prop) => '#/' + view + (arg ? '/' + arg : '') + (prop ? '~' + prop : '');
  function go(view, arg, prop) { const t = href(view, arg, prop); if (location.hash === t) route(); else location.hash = t; }
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const stale = (r) => r.view !== st.view || r.arg !== st.arg || (r.view === 'map' && !!RK.ui.focus);
  function render() {                 /* 画面の差し替え。呼ばれた時点のURLを正とする（連続した遷移でも最後の状態に収束する） */
    const r = parse(); if (!stale(r)) return;
    if (st.cur && st.cur.destroy) st.cur.destroy();
    st.view = r.view; st.arg = r.arg;
    st.cur = builders[r.view](r.arg) || {};
    RK.put(main, st.cur.el);
    if (r.view !== 'home' && r.view !== 'map') st.cur.el.appendChild(h('div', { class: 'wrap' }, h('footer', { class: 'tail' }, h('p', null, 'データベース ' + RK.RAW.ver + '｜J-REIT ' + CORPS.length + '法人のオフィス' + F.n(HELD.length) + '棟、デベロッパー' + DEVS.length + '社の自社保有' + F.n(DPROPS.length) + '棟｜GRESB ' + RK.GRESB.year + '年評価（' + F.ymd(RK.GRESB.asof) + '時点）'), h('p', null, '各社の開示資料にもとづく整理で、投資判断の助言ではありません。空欄（—）は「開示なし・未収録」です。'))));
    window.scrollTo(0, 0);
    for (const nav of [document.getElementById('tabs'), document.getElementById('desk')]) for (const b of nav.children) { if (b.dataset.v === r.view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
    document.title = '利瞰 RIKAN｜' + TITLE[r.view];
  }
  function route() {
    const r = parse();
    if (stale(r)) {
      closeList(); closeFind();
      if (st.view !== null && !calm && document.startViewTransition) {
        /* 切り替えの演出は、画面の回転などで中断されることがある。中断されても画面自体は差し替わるので、通知だけを受け流す */
        const t = document.startViewTransition(render), quiet = () => {};
        if (t) for (const k of ['ready', 'finished', 'updateCallbackDone']) if (t[k] && t[k].catch) t[k].catch(quiet);
      } else render();
    }
    if (r.prop !== st.prop) { st.prop = r.prop; if (r.prop) showProp(PROP_BY.get(r.prop) || DPROP_BY.get(r.prop)); else hideProp(); }
  }
  const openProp = (p) => go(st.view, st.arg, p.id);

  /* ---------- 小さな部品 ---------- */
  function chips(items, cur, on, label) {
    const box = h('div', { class: 'chips', role: 'group', 'aria-label': label });
    items.forEach(([k, t]) => { const b = h('button', { class: 'chip', type: 'button', 'aria-pressed': String(k === cur), onclick: () => { for (const c of box.children) c.setAttribute('aria-pressed', String(c === b)); on(k); } }, t); box.appendChild(b); });
    return box;
  }
  function seg(items, cur, on, label) {
    const box = h('div', { class: 'seg', role: 'group', 'aria-label': label });
    items.forEach(([k, t], i) => box.appendChild(h('button', { type: 'button', 'aria-pressed': String(k === cur), onclick: () => { [...box.children].forEach((b, j) => b.setAttribute('aria-pressed', String(i === j))); on(k); } }, t)));
    return box;
  }
  /* 物件の行（一覧の共通表現） */
  function devRow(p, extra, onPick) {     /* デベロッパーの自社保有ビル：物件別に開示されるのは帳簿価額まで */
    return h('button', { type: 'button', onclick: () => (onPick ? onPick(p) : openProp(p)) },
      h('span', { class: 'pn' }, p.n), h('span', { class: 'pv num' }, F.oku(p.bk)),
      h('span', { class: 'pm' }, h('span', { class: 'own d' }, p.dev.short + 'の自社保有'), h('span', null, p.ward), h('span', null, nil(p.age) ? '築年不明' : '築' + p.age + '年'), !nil(p.fl) && h('span', null, '地上' + p.fl + '階'), extra));
  }
  function propRow(p, mk, extra, onPick) {
    if (p.isDev) return devRow(p, extra, onPick);
    const m = MET[mk || 'av'], v = m.f(p);
    return h('button', { type: 'button', onclick: () => (onPick ? onPick(p) : openProp(p)) },
      h('span', { class: 'pn' }, p.n), h('span', { class: 'pv num' }, nil(v) ? RK.ND : m.fmt(v)),
      h('span', { class: 'pm' }, h('span', null, p.corp.short), h('span', null, p.ward), h('span', null, F.age(p.age)), h('span', null, F.tsubo(p.tsubo)), !p.held && h('span', { class: 'tag' }, p.st === 1 ? '期中に譲渡済' : '期末後に取得'), extra));
  }
  function propList(list, mk, limit) {
    const box = h('div', { class: 'rows' }), wrap = h('div', null, box); let shown = 0;
    const more = h('button', { class: 'btn q more', type: 'button', onclick: () => fill(60) });
    function fill(n) { const to = Math.min(list.length, shown + n); for (; shown < to; shown++) box.appendChild(propRow(list[shown], mk)); if (shown >= list.length) more.remove(); else more.textContent = 'さらに表示（残り' + F.n(list.length - shown) + '件）'; }
    if (!list.length) return h('p', { class: 'empty' }, '該当する物件がありません。');
    wrap.appendChild(more); fill(limit || 30); return wrap;
  }
  /* 位置づけの帯：同条件の物件の中でどこにいるか（5〜95%点を軸、箱は25〜75%点、線は中央値） */
  function posBar(v, a) {
    const lo = RK.quant(a, 0.05), hi = RK.quant(a, 0.95), sp = hi - lo || 1, pc = (x) => Math.max(0, Math.min(100, ((x - lo) / sp) * 100)) + '%';
    const q1 = RK.quant(a, 0.25), q3 = RK.quant(a, 0.75);
    return h('div', { class: 'pos', 'aria-hidden': 'true' }, h('i', { css: { left: pc(q1), width: 'calc(' + pc(q3) + ' - ' + pc(q1) + ')' } }), h('u', { css: { left: pc(RK.quant(a, 0.5)) } }), h('b', { css: { left: pc(v) } }));
  }
  function stack(parts, colors, thin) {
    const box = h('div', { class: 'stack' + (thin ? ' thin' : ''), 'aria-hidden': 'true' });
    parts.forEach((v, i) => { if (v > 0.0005) box.appendChild(h('i', { css: { width: v * 100 + '%', background: colors[i] } })); });
    return box;
  }
  function legend(labels, parts, colors, fmt) {
    return h('ul', { class: 'lg' }, labels.map((l, i) => h('li', null, h('i', { css: { background: colors[i] } }), l, h('b', null, (fmt || ((v) => F.pct(v, 0)))(parts[i])))));
  }

  /* ---------- シート共通 ---------- */
  let lastFocus = null;
  function sheet(id, title, sub, onClose) {
    const body = h('div', { class: 'sheet-b' });
    const x = h('button', { class: 'x', type: 'button', 'aria-label': '閉じる', onclick: onClose }, icon('x'));
    const hd = h('div', { class: 'sheet-h' }, h('h2', { id: id + '-t' }, title, sub && h('p', null, sub)), x);
    const sec = h('section', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': id + '-t' }, h('div', { class: 'grab', 'aria-hidden': 'true' }), hd, body);
    const el = h('div', { id }, h('div', { class: 'scrim', onclick: onClose }), sec);
    /* スマホでは、見出しを下へ引いて閉じられる */
    let y0 = null, dy = 0;
    hd.addEventListener('pointerdown', (e) => { if (window.innerWidth >= 900 || e.target.closest('button')) return; y0 = e.clientY; dy = 0; try { hd.setPointerCapture(e.pointerId); } catch (_) { /* 取り込めない環境でも操作は続行できる */ } sec.style.setProperty('transition', 'none'); });
    hd.addEventListener('pointermove', (e) => { if (y0 === null) return; dy = Math.max(0, e.clientY - y0); sec.style.setProperty('transform', 'translateY(' + dy + 'px)'); });
    const end = () => { if (y0 === null) return; y0 = null; sec.style.setProperty('transition', 'transform .22s ease'); if (dy > 110) { sec.style.setProperty('transform', 'translateY(105%)'); setTimeout(onClose, 170); } else sec.style.setProperty('transform', 'none'); };
    hd.addEventListener('pointerup', end); hd.addEventListener('pointercancel', end);
    return { el, body, x };
  }
  function trap(e, root) {
    if (e.key !== 'Tab') return;
    const f = root.querySelectorAll('button,input,select,a[href],[tabindex="0"]'); if (!f.length) return;
    const a = f[0], b = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { b.focus(); e.preventDefault(); } else if (!e.shiftKey && document.activeElement === b) { a.focus(); e.preventDefault(); }
  }

  /* ---------- 物件カード ---------- */
  let propEl = null, propMap = null;
  function hideProp() { if (propMap) { propMap.destroy(); propMap = null; } if (propEl) { propEl.remove(); propEl = null; if (lastFocus && document.contains(lastFocus)) lastFocus.focus(); } syncLock(); }
  function showDev(p) {
    if (propMap) { propMap.destroy(); propMap = null; } if (propEl) propEl.remove(); else lastFocus = document.activeElement;
    const close = () => go(st.view, st.arg, null);
    const sh = sheet('psheet', p.n, p.pf + p.ad, close); propEl = sh.el; const b = sh.body, d = p.dev;
    b.appendChild(h('p', { class: 'tags' }, h('span', { class: 'tag d' }, d.short + 'の自社保有'), h('span', { class: 'tag' }, AREAS[p.ar]), !nil(p.age) && h('span', { class: 'tag' }, '築' + p.age + '年'), p.chk ? h('span', { class: 'tag' }, '一部の値は要確認') : null));
    const cv = h('canvas', { 'aria-hidden': 'true' }); b.appendChild(h('div', { class: 'mini' }, cv));
    b.appendChild(h('p', { class: 'warn' }, 'デベロッパーは、ビルごとの時価・稼働率・収支を開示していません。ここにあるのは、有価証券報告書の「主要な設備の状況」に載った建物の概要と帳簿価額です。'));
    b.appendChild(h('h3', null, '帳簿価額', h('small', null, d.period + '末')));
    const parts = [['土地', p.bkl], ['建物', p.bkb], ['その他', p.bko]], tot = parts.reduce((a, c) => a + (c[1] || 0), 0);
    b.appendChild(h('dl', { class: 'dl' }, dd('期末帳簿価額', F.oku(p.bk)), dd('延床あたり（参考）', nil(p.ppm) ? RK.ND : F.n(p.ppm) + '万円/㎡')));
    if (tot > 0) { b.appendChild(stack(parts.map((c) => (c[1] || 0) / tot), [RK.CAT[0], RK.CAT[1], RK.CAT[4]])); b.appendChild(legend(parts.map((c) => c[0]), parts.map((c) => c[1]), [RK.CAT[0], RK.CAT[1], RK.CAT[4]], (v) => (nil(v) ? '開示なし' : F.oku(v)))); }
    b.appendChild(h('p', { class: 'note' }, '帳簿価額は取得時の価格から償却を引いた会計上の値で、時価ではありません。古くから持つビルほど低く出ます。'));
    b.appendChild(h('h3', null, '建物'));
    b.appendChild(h('dl', { class: 'dl' }, dd('竣工', p.by ? F.ym(p.by) : nil(p.yr) ? RK.ND : p.yr + '年'), dd('階数', nil(p.fl) ? RK.ND : '地上' + p.fl + '階' + (p.bf ? '・地下' + p.bf + '階' : '')),
      dd('延床面積（有価証券報告書）', F.m2(p.gfa)), dd('面積の基準', p.basis || RK.ND), dd('延床面積（建物全体）', nil(p.gfa_all) ? '未収録' : F.m2(p.gfa_all)), dd('敷地面積', F.m2(p.site)),
      dd('最寄り駅（目安）', RK.staText(p)), dd('用途', p.use || '記載なし'), dd('保有会社', p.hold || RK.ND), p.own && dd('権利の付記', p.own)));
    if (p.same.length) {
      b.appendChild(h('h3', null, '同じ名前のJ-REIT保有ビル', h('small', null, '名称の一致による参考。持分の関係は未確認')));
      b.appendChild(h('div', { class: 'rows' }, p.same.map((q) => propRow(q, 'av'))));
    }
    b.appendChild(h('div', { class: 'acts' }, h('button', { class: 'btn', type: 'button', onclick: () => go('group', d.id, null) }, d.short + 'と' + d.reit.short + 'を比べる')));
    b.appendChild(h('p', { class: 'note' }, '出典：' + d.name + ' ' + d.period + 'の有価証券報告書「主要な設備の状況」。番地・竣工年月・建物全体の面積は各社の公式サイト等で補完（DB ' + RK.RAW.ver + '）。位置は町丁目の代表点です。'));
    layer.appendChild(propEl); syncLock();
    propEl.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } else trap(e, propEl); });
    sh.x.focus();
    propMap = RK.MapView(cv, { ambient: true, size: (q) => q.bk }); propMap.setColor(() => '#8fbcff', null); propMap.setData(DPROPS.filter((q) => q.d === p.d)); propMap.select(p); propMap.to(p.lng, p.lat, 5200, 0);
  }
  function showProp(p) {
    if (p.isDev) return showDev(p);
    if (propMap) { propMap.destroy(); propMap = null; } if (propEl) propEl.remove(); else lastFocus = document.activeElement;
    const close = () => go(st.view, st.arg, null);
    const sh = sheet('psheet', p.n, p.pf + p.ad, close); propEl = sh.el; const b = sh.body;
    const peers = HELD.filter((q) => q.ar === p.ar), area = AREAS[p.ar];
    b.appendChild(h('p', { class: 'tags' },
      h('span', { class: 'tag g' }, p.corp.short), h('span', { class: 'tag' }, area), h('span', { class: 'tag' }, F.age(p.age)),
      !p.held && h('span', { class: 'tag' }, p.st === 1 ? '期中に譲渡済（期末値なし）' : '期末後に取得（期末値なし）')));
    const cv = h('canvas', { 'aria-hidden': 'true' }); b.appendChild(h('div', { class: 'mini' }, cv));

    /* 主要指標：同じエリア区分の保有物件と比べる */
    const met = h('div', { class: 'met' });
    const rowsDef = [['up', '鑑定評価額の坪単価'], ['yn', 'NOI利回り（鑑定評価額ベース）'], ['rpt', '月坪収入単価'], ['occ', '期末稼働率'], ['ugr', '含み損益率（帳簿価額比）']];
    for (const [k, lab] of rowsDef) {
      const m = MET[k], v = m.f(p), a = RK.vals(peers, m.f);
      const row = h('div', null, h('div', { class: 'hd' }, h('span', null, lab), h('b', null, nil(v) ? RK.ND : m.fmt(v))));
      if (!nil(v) && a.length >= 5) { row.appendChild(posBar(v, a)); row.appendChild(h('div', { class: 'ft' }, h('span', null, area + 'の中央値 ' + m.fmt(RK.quant(a, 0.5))), h('span', null, 'n=' + F.n(a.length)))); }
      else if (nil(v)) row.appendChild(h('div', { class: 'ft' }, h('span', null, why(p, k))));
      met.appendChild(row);
    }
    b.appendChild(h('h3', null, '数字で見る', h('small', null, '帯は' + area + 'の保有物件の分布（箱＝中央の50%）')));
    b.appendChild(met);
    if (p.cau) b.appendChild(h('p', { class: 'warn' }, p.cau));

    /* 価格 */
    b.appendChild(h('h3', null, '価格'));
    b.appendChild(h('dl', { class: 'dl' },
      dd('期末鑑定評価額', F.oku(p.av)), dd('期末帳簿価額', F.oku(p.bk)), dd('含み損益', nil(p.ugl) ? RK.ND : (p.ugl >= 0 ? '+' : '−') + F.oku(Math.abs(p.ugl))),
      dd('取得価格', F.oku(p.ap) + (p.aq ? '（' + F.ym(p.aq) + '取得）' : '')), dd('取得価格からの変化', F.spct(p.chg))));

    /* 収支 */
    b.appendChild(h('h3', null, '収支', h('small', null, p.lv ? p.corp.period + '・6か月間' : '')));
    if (!p.lv) b.appendChild(h('p', { class: 'note' }, 'この物件の当期収支は収録されていません。'));
    else {
      const lv = { A: '収入と費用の内訳まで開示', B: '収入のみ開示', C: 'NOI・損益のみ開示', D: '物件別の収支は非開示', E: '対象外' }[p.lv];
      const k = (v) => (nil(v) ? RK.ND : F.n(v / 1000) + '百万円');
      b.appendChild(h('dl', { class: 'dl' }, dd('開示の水準', lv), dd('賃貸事業収入', k(p.rev)), dd('賃貸事業費用（償却込）', k(p.exp)), dd('NOI', k(p.noi)), dd('減価償却費', k(p.dep)), dd('資本的支出', k(p.cap)),
        dd('NOIマージン', F.pct(p.mg)), dd('粗利回り（鑑定評価額ベース）', F.pct(p.yg, 2)), dd('NOI利回り（取得価格ベース）', F.pct(p.yna, 2))));
      if (p.ann === 0) b.appendChild(h('p', { class: 'warn' }, '年換算に使えない期のため、利回りと単価は算定していません（' + (p.nr || '期中の異動') + '）。'));
      const cs = [['外注委託費', p.x_out], ['水道光熱費', p.x_ut], ['公租公課', p.x_tx], ['修繕費', p.x_rp], ['その他', nil(p.x_ot) && nil(p.x_in) ? null : (p.x_ot || 0) + (p.x_in || 0)]];
      const tot = cs.reduce((a, c) => a + (c[1] || 0), 0);
      if (p.lv === 'A' && tot > 0) {
        b.appendChild(h('p', { class: 'note' }, '費用の内訳（減価償却費を除く、6か月間）'));
        b.appendChild(stack(cs.map((c) => (c[1] || 0) / tot), RK.CAT));
        b.appendChild(legend(cs.map((c) => c[0]), cs.map((c) => c[1]), RK.CAT, (v) => (nil(v) ? '開示なし' : v === 0 ? '計上なし' : F.n(v / 1000) + '百万円')));
        b.appendChild(h('p', { class: 'note' }, '「計上なし」はテナントの直接負担などで、費用が掛かっていないという意味ではありません。その他には損害保険料を含みます。'));
      }
    }

    /* 建物 */
    b.appendChild(h('h3', null, '建物'));
    b.appendChild(h('dl', { class: 'dl' }, dd('竣工', F.ym(p.by) + (nil(p.age) ? '' : '（築' + F.n(p.age, 1) + '年）')), dd('階数', nil(p.fl) ? RK.ND : '地上' + p.fl + '階' + (p.bf ? '・地下' + p.bf + '階' : '')),
      dd('延床面積（建物全体）', F.m2(p.gfa)), dd('賃貸可能面積', F.m2(p.nla) + (nil(p.tsubo) ? '' : '（' + F.tsubo(p.tsubo) + '）')), dd('敷地面積', F.m2(p.site)),
      dd('最寄り駅（目安）', RK.staText(p)), dd('所有形態', p.own || RK.ND), dd('持分割合', nil(p.sh) ? '未収録' : F.pct(p.sh, 1)), dd('テナント数', nil(p.tn) ? RK.ND : F.n(p.tn)), dd('地震PML', F.pct(p.pml, 1))));

    /* 認証・PM */
    b.appendChild(h('h3', null, '環境認証とPM会社'));
    const noCert = RK.agg(HELD.filter((q) => q.c === p.c)).certK === 0;
    b.appendChild(h('dl', { class: 'dl' },
      p.ce.map((c) => dd(c.name + (c.target ? '（' + c.target + '）' : ''), (c.rank || 'ランクの記載なし') + (c.zeb ? '・' + c.zeb : '') + (c.year ? '・' + c.year + '年' : ''))),
      !p.nce && dd('環境認証', noCert ? 'この銘柄の認証は本DBに収録なし' : '収録なし'),
      [h('dt', null, '保有法人のGRESB'), h('dd', { class: 'gdd' }, p.corp.gr.s ? [RK.stars(p.corp.gr.s, 'sm'), p.corp.gr.s + 'スター（' + RK.GRESB.year + '年評価）'] : RK.GRESB.year + '年評価は未確認')],
      dd('PM会社', p.pm || '収録なし'), p.pms && dd('スポンサーとの関係', { S: 'スポンサー系', T: '第三者', N: '非開示' }[p.pms] + (p.pmg ? '（' + p.pmg + '）' : ''))));

    const twins = DPROPS.filter((q) => q.same.includes(p));
    if (twins.length) {
      b.appendChild(h('h3', null, '同じ名前のデベロッパー保有ビル', h('small', null, '名称の一致による参考。持分の関係は未確認')));
      b.appendChild(h('div', { class: 'rows' }, twins.map((q) => devRow(q))));
    }
    const spo = RK.DEV_OF.get(p.corp.id);
    b.appendChild(h('div', { class: 'acts' },
      p.held && !nil(p.up) && h('button', { class: 'btn', type: 'button', onclick: () => go('comps', p.id, null) }, '似たビルを探す'),
      spo && h('button', { class: 'btn q', type: 'button', onclick: () => go('group', spo.id, null) }, 'スポンサーの' + spo.short + 'と比べる'),
      h('button', { class: 'btn q', type: 'button', onclick: () => { RK.ui.focus = { prop: p }; go('map', null, null); } }, '地図で見る'),
      h('button', { class: 'btn q', type: 'button', onclick: () => go('reit', p.corp.id, null) }, p.corp.short + 'の保有物件')));
    b.appendChild(h('p', { class: 'note' }, '出典：' + p.corp.name + ' ' + p.corp.period + 'の決算短信・有価証券報告書・公式サイト（DB ' + RK.RAW.ver + '）。位置は町丁目の代表点で、番地の位置ではありません。'));

    layer.appendChild(propEl); syncLock();
    propEl.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } else trap(e, propEl); });
    sh.x.focus();
    propMap = RK.MapView(cv, { ambient: true }); propMap.setData(HELD.includes(p) ? HELD : HELD.concat([p])); propMap.select(p); propMap.to(p.lng, p.lat, 5200, 0);
  }
  function dd(k, v) { return [h('dt', null, k), h('dd', null, v)]; }
  function why(p, k) {
    if (!p.held) return '期末時点で保有していないため、期末値がありません';
    if (k === 'up' || k === 'ugr') return nil(p.av) ? '鑑定評価額が収録されていません' : '帳簿価額が物件別に開示されていません';
    if (k === 'occ') return '稼働率が開示されていません';
    if (!p.lv) return '当期の収支が収録されていません';
    if (p.ann === 0) return '年換算に使えない期です（' + (p.nr || '期中の異動') + '）';
    if (k === 'yn') return nil(p.noi) ? 'NOIが物件別に開示されていません' : '鑑定評価額が収録されていません';
    return '収入が物件別に開示されていません';
  }

  /* ---------- 物件の一覧シート ---------- */
  let listEl = null;
  function closeList() { if (listEl) { listEl.remove(); listEl = null; syncLock(); } }
  function openList(title, sub, list, mk) {
    closeList();
    const sh = sheet('lsheet', title, sub, closeList); listEl = sh.el; let cur = mk || 'av';
    const holder = h('div');
    const draw = () => { const m = MET[cur]; const a = list.slice().sort((x, y) => (nil(m.f(y)) ? -1e18 : m.f(y)) - (nil(m.f(x)) ? -1e18 : m.f(x))); RK.put(holder, propList(a, cur, 40)); };
    sh.body.appendChild(h('div', { css: { margin: '14px 0 0' } }, chips([['av', '鑑定評価額'], ['rpt', '賃料水準'], ['up', '評価単価'], ['yn', 'NOI利回り'], ['age', '築年数']], cur, (k) => { cur = k; draw(); }, '並び替え')));
    sh.body.appendChild(holder); draw();
    layer.appendChild(listEl); syncLock();
    listEl.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeList(); else trap(e, listEl); });
    sh.x.focus();
  }

  /* ---------- 検索 ---------- */
  let findEl = null;
  const WARDS = (function () { const m = new Map(); for (const p of HELD) { const k = p.pf + p.ward; if (!m.has(k)) m.set(k, { key: k, name: p.ward, pf: p.pf, list: [] }); m.get(k).list.push(p); } return [...m.values()].sort((a, b) => b.list.length - a.list.length); })();
  function closeFind() { if (findEl) { findEl.remove(); findEl = null; syncLock(); } }
  function openFind(onPick) {
    closeFind();
    const input = h('input', { type: 'search', placeholder: 'ビル名・住所・エリア・銘柄', 'aria-label': '検索語', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: '40', enterkeyhint: 'search' });
    const out = h('div', { class: 'find-b' });
    findEl = h('div', { class: 'find', role: 'dialog', 'aria-modal': 'true', 'aria-label': '検索' }, h('div', { class: 'find-h' }, icon('search'), input, h('button', { class: 'x', type: 'button', 'aria-label': '検索を閉じる', css: { margin: '0' }, onclick: closeFind }, icon('x'))), out);
    const pick = (p) => { closeFind(); if (onPick) onPick(p); else openProp(p); };
    function draw() {
      const q = RK.norm(input.value); out.replaceChildren();
      if (!q) {
        out.appendChild(h('p', { class: 'hint' }, onPick ? '基準にするビルの名前や住所を入力してください。' : 'ビル名・住所・エリア・銘柄名・証券コードで探せます。'));
        out.appendChild(h('div', { class: 'chips sugg', role: 'group', 'aria-label': '検索の例' }, (onPick ? ['丸の内', '梅田', '渋谷', 'みなとみらい'] : ['丸の内', '渋谷区', '六本木ヒルズ', '大阪市北区', '8951', 'GRESB']).map((t) => h('button', { class: 'chip', type: 'button', onclick: () => { input.value = t; draw(); input.focus(); } }, t))));
        return;
      }
      const cs = onPick ? [] : CORPS.filter((c) => RK.norm(c.name + c.short + c.code + c.id + c.sponsor).includes(q)).slice(0, 5);
      const ws = onPick ? [] : WARDS.filter((w) => RK.norm(w.pf + w.name).includes(q)).slice(0, 5);
      const ds = onPick ? [] : DEVS.filter((d) => RK.norm(d.name + d.short + d.code + d.id).includes(q));
      const pool = onPick ? HELD.filter((p) => !nil(p.up)) : PROPS.concat(DPROPS);
      const ps = pool.filter((p) => p.key.includes(q)); ps.sort((a, b) => (RK.norm(b.n).startsWith(q) - RK.norm(a.n).startsWith(q)) || (b.av || b.bk || 0) - (a.av || a.bk || 0));
      /* 「GRESB」「ESG」などの語には、銘柄をGRESBで並べた一覧への近道を出す */
      const gq = !onPick && q.length >= 2 && ['gresb', 'esg', 'グリンスタ', 'greenstar'].some((k) => q.includes(k) || k.startsWith(q));
      if (gq) { out.appendChild(h('h3', null, '評価')); out.appendChild(h('div', { class: 'rows' }, h('button', { type: 'button', onclick: () => { closeFind(); go('reit', 'gresb', null); } }, h('span', { class: 'pn' }, 'GRESBの評価を' + CORPS.length + '銘柄で並べる'), h('span', { class: 'pv num' }, RK.GRESB.year + '年'), h('span', { class: 'pm' }, h('span', null, '星の数'), h('span', null, 'グリーンスター'), h('span', null, '開示評価'), h('span', null, '前年からの変化'))))); }
      if (ds.length) { out.appendChild(h('h3', null, 'デベロッパー')); out.appendChild(h('div', { class: 'rows' }, ds.map((d) => h('button', { type: 'button', onclick: () => { closeFind(); go('group', d.id, null); } }, h('span', { class: 'pn' }, d.name), h('span', { class: 'pv num' }, d.code), h('span', { class: 'pm' }, h('span', null, d.reit.short + 'のスポンサー'), h('span', null, '自社保有とグループREITを比べる')))))); }
      if (cs.length) { out.appendChild(h('h3', null, '銘柄')); out.appendChild(h('div', { class: 'rows' }, cs.map((c) => h('button', { type: 'button', onclick: () => { closeFind(); go('reit', c.id, null); } }, h('span', { class: 'pn' }, c.name), h('span', { class: 'pv num' }, c.code), h('span', { class: 'pm' }, h('span', null, c.type), h('span', null, 'スポンサー：' + c.sponsor)))))); }
      const ss = onPick ? [] : RK.STATIONS.filter((x) => x.key.includes(q) && x.reit.length).sort((x, y) => (y.key === q) - (x.key === q) || y.reit.length - x.reit.length).slice(0, 5);
      if (ss.length) { out.appendChild(h('h3', null, '駅')); out.appendChild(h('div', { class: 'rows' }, ss.map((x) => h('button', { type: 'button', onclick: () => { closeFind(); RK.ui.focus = { station: x }; go('map', null, null); } }, h('span', { class: 'pn' }, x.name + '駅'), h('span', { class: 'pv num' }, F.n(x.reit.length) + '棟'), h('span', { class: 'pm' }, h('span', null, x.lines.slice(0, 4).map((l) => l.name).join('・') || '地図で開く')))))); }
      if (ws.length) { out.appendChild(h('h3', null, 'エリア')); out.appendChild(h('div', { class: 'rows' }, ws.map((w) => h('button', { type: 'button', onclick: () => { closeFind(); RK.ui.focus = { ward: w }; go('map', null, null); } }, h('span', { class: 'pn' }, w.pf + w.name), h('span', { class: 'pv num' }, F.n(w.list.length) + '棟'), h('span', { class: 'pm' }, h('span', null, '地図で開く')))))); }
      if (ps.length) { out.appendChild(h('h3', null, '物件（' + F.n(ps.length) + '件）')); out.appendChild(h('div', { class: 'rows' }, ps.slice(0, 40).map((p) => propRow(p, 'av', null, pick)))); }
      if (!gq && !cs.length && !ds.length && !ws.length && !ss.length && !ps.length) out.appendChild(h('p', { class: 'hint' }, '「' + input.value.slice(0, 40) + '」に一致するものは見つかりませんでした。ビル名の一部や、区の名前でお試しください。'));
    }
    input.addEventListener('input', draw);
    findEl.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeFind(); else trap(e, findEl); });
    layer.appendChild(findEl); syncLock(); draw(); input.focus();
  }
  function syncLock() { document.body.style.setProperty('overflow', propEl || listEl || findEl ? 'hidden' : ''); }

  /* ---------- 起動 ---------- */
  function boot() {
    for (const [nav, withIcon] of [[document.getElementById('tabs'), true], [document.getElementById('desk'), false]])
      for (const [k, t, ic] of VIEWS) nav.appendChild(h('button', { type: 'button', 'data-v': k, onclick: () => go(k, null, null) }, withIcon && icon(ic), h('span', null, t)));
    document.getElementById('brand').addEventListener('click', () => go('home', null, null));
    const sb = document.getElementById('sbtn'); sb.insertBefore(icon('search'), sb.firstChild); sb.addEventListener('click', () => openFind());
    document.addEventListener('keydown', (e) => { if (e.key === '/' && !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName) && !findEl) { e.preventDefault(); openFind(); } });
    /* 読み進めた量を、上部の細い線で示す */
    const prog = document.getElementById('prog'); let tick = 0;
    const meter = () => { tick = 0; const max = document.documentElement.scrollHeight - window.innerHeight; prog.style.setProperty('transform', 'scaleX(' + (max > 40 ? Math.min(1, window.scrollY / max) : 0).toFixed(4) + ')'); };
    window.addEventListener('scroll', () => { if (!tick) tick = requestAnimationFrame(meter); }, { passive: true });
    window.addEventListener('hashchange', route);
    route();
    const sp = document.getElementById('splash');
    const quick = matchMedia('(prefers-reduced-motion:reduce)').matches;
    setTimeout(() => { if (sp) { sp.classList.add('done'); setTimeout(() => sp.remove(), 460); } if (RK.ui.onReady) RK.ui.onReady(); RK.ui.ready = true; }, quick ? 200 : 1180);
  }
  return { MET, tOf, ALL, WARDS, builders, st, go, href, openProp, openList, openFind, chips, seg, propRow, propList, posBar, stack, legend, boot, calm, focus: null, ready: false, onReady: null };
})();
