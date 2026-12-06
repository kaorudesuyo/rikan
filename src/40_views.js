'use strict';
/* 利瞰 RIKAN — 6つの画面（俯瞰・地図・相場・銘柄・系列・査定） */
(function () {
  const { h, s, icon, F, nil, HELD, CORPS, CORP_BY, PROP_BY, AREAS, AGE_L, SIZE_L } = RK;
  const U = RK.ui, MET = U.MET, ALL = U.ALL, B = U.builders;
  const keep = { mapMetric: 'rpt', mapCert: '', group: null, rail: true, areaMetric: 'rpt', areaMode: 'class', reitMetric: 'av', fromG: false, toG: false, holdSort: 'av', comps: { ci: '港区', age: 25, tsubo: 1500, noi: '' } };
  const byCorp = new Map(CORPS.map((c) => [c.id, HELD.filter((p) => p.c === c.i)]));
  const AGG = new Map(CORPS.map((c) => [c.id, RK.agg(byCorp.get(c.id))]));
  const C5 = HELD.filter((p) => p.ar === 0);
  const ends = CORPS.map((c) => c.end).sort();
  const span = F.ym(ends[0]) + '期〜' + F.ym(ends[ends.length - 1]) + '期';
  const cityList = (function () { const m = new Map(); for (const p of HELD) { if (!m.has(p.ci)) m.set(p.ci, { name: p.ci, ar: p.ar, list: [] }); m.get(p.ci).list.push(p); } return [...m.values()].sort((a, b) => a.ar - b.ar || b.list.length - a.list.length); })();
  const G0 = RK.GRESB;
  const head = (title, lead) => h('div', null, h('h2', null, title), lead && h('p', { class: 'lead' }, lead));

  /* ═════════ 俯瞰（ホーム） ═════════ */
  /* 問いごとの小さな予告図：行き先の画面で何が見られるかを、実データで先に見せる */
  function mini(kind) {
    const svg = s('svg', { class: 'qv', viewBox: '0 0 96 56', 'aria-hidden': 'true', focusable: 'false' });
    if (kind === 'reit') {
      const top = CORPS.map((c) => AGG.get(c.id).av).sort((a, b) => b - a).slice(0, 6);
      top.forEach((v, i) => svg.appendChild(s('rect', { x: 0, y: 2 + i * 9, width: Math.max(3, (v / top[0]) * 96), height: 5, rx: 2.5, fill: RK.ramp(1 - i * 0.14) })));
    } else if (kind === 'area') {
      const vs = []; for (let a = 0; a < 6; a++) for (let b = 0; b < 5; b++) { const v = RK.vals(HELD.filter((p) => p.ar === a && p.ageB === b), (p) => p.rpt); vs.push(v.length >= 3 ? RK.quant(v, 0.5) : null); }
      const ok = vs.filter((v) => v !== null), lo = Math.min(...ok), hi = Math.max(...ok);
      vs.forEach((v, i) => svg.appendChild(s('rect', { x: (i % 5) * 19.6, y: Math.floor(i / 5) * 9.5, width: 17.6, height: 7.5, rx: 1.5, fill: v === null ? '#1b1c20' : RK.ramp((v - lo) / (hi - lo)) })));
    } else if (kind === 'comps') {
      const v = RK.vals(HELD.filter((p) => p.ci === '港区'), (p) => p.up), lo = RK.quant(v, 0.03), hi = RK.quant(v, 0.97), X = (x) => 3 + Math.max(0, Math.min(1, (x - lo) / (hi - lo))) * 90;
      svg.appendChild(s('line', { x1: 0, x2: 96, y1: 28, y2: 28, stroke: '#34373d', 'stroke-width': 1 }));
      svg.appendChild(s('rect', { x: X(RK.quant(v, 0.25)), y: 19, width: X(RK.quant(v, 0.75)) - X(RK.quant(v, 0.25)), height: 18, rx: 3, fill: 'rgba(200,163,95,.26)' }));
      v.filter((_, i) => i % 5 === 0).forEach((x) => svg.appendChild(s('circle', { cx: X(x), cy: 28, r: 2.2, fill: '#c8a35f' })));
      svg.appendChild(s('line', { x1: X(RK.quant(v, 0.5)), x2: X(RK.quant(v, 0.5)), y1: 12, y2: 44, stroke: '#ecd5a4', 'stroke-width': 1.6 }));
    } else if (kind === 'group') {
      const d0 = RK.DEVS[0], x = RK.side(RK.DPROPS.filter((p) => p.d === d0.i)), y = RK.side(byCorp.get(d0.reit.id));
      [[x.c5, y.c5], [x.tall, y.tall], [1 - x.old, 1 - y.old], [x.fl / 40, y.fl / 40]].forEach(([l, r], i) => { const wl = Math.max(3, Math.min(1, l) * 44), wr = Math.max(3, Math.min(1, r) * 44);
        svg.appendChild(s('rect', { x: 46 - wl, y: 6 + i * 12, width: wl, height: 6, rx: 3, fill: '#8fbcff' })); svg.appendChild(s('rect', { x: 50, y: 6 + i * 12, width: wr, height: 6, rx: 3, fill: '#c8a35f' })); });
    } else {
      for (const p of C5) { if (nil(p.lat)) continue; const x = ((p.lng - 139.685) / 0.105) * 96, y = 56 - ((p.lat - 35.625) / 0.09) * 56; if (x < 0 || x > 96 || y < 0 || y > 56) continue; svg.appendChild(s('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: (0.55 + Math.sqrt((p.av || 600) / 1000) * 0.22).toFixed(2), fill: '#ecd5a4', 'fill-opacity': 0.72 })); }
    }
    return svg;
  }
  B.home = function () {
    const G = RK.geo, cv = h('canvas', { 'aria-hidden': 'true' });
    const hudPos = h('span', { class: 'num' }), hudCap = h('span', { class: 'hud-c' });
    const Q = [
      ['reit', 'この銘柄は、どんなビルを持っている？', '古いビルや地方のビルが多くないか。含み益やGRESBの評価はどうか。' + CORPS.length + '銘柄を同じ物差しで並べます。', () => U.go('reit')],
      ['area', 'このエリアの賃料や坪単価は、いくらが相場？', 'エリアと築年数の掛け合わせで、賃料水準・評価単価・利回りを一覧にします。', () => U.go('area')],
      ['comps', 'このビルを売るとしたら、いくらになる？', '場所・築年数・広さの近いビルが、いくらで評価されているかを探します。', () => U.go('comps')],
      ['group', 'デベロッパーは、良いビルを手元に残している？', '三菱地所や三井不動産など' + RK.DEVS.length + '社が自社で持つビルと、グループのJ-REITが持つビルを、立地・築年数・高さで比べます。', () => U.go('group')],
      ['map', 'あのビルやあの街を、数字で話したい。', '取引先の入るビルや話題のエリアを、名前で探すか地図から選びます。', () => U.go('map')],
    ];
    const hero = h('section', { class: 'hero' }, cv,
      h('p', { class: 'hud', 'aria-hidden': 'true' }, hudPos, hudCap),
      h('div', { class: 'hero-copy' }, h('div', { class: 'wrap' },
        h('h1', null, h('span', { class: 'ln' }, h('span', null, 'J-REITのオフィスビル')), h('span', { class: 'ln' }, h('span', null, F.n(HELD.length) + '棟を、')), h('span', { class: 'ln' }, h('span', null, '一棟ずつ俯瞰する。'))),
        h('p', { class: 'rise' }, CORPS.length + 'の投資法人が決算で開示した数字を、物件ごとにそろえました。灯りのひとつひとつが保有ビルで、大きさは鑑定評価額です。'),
        h('button', { class: 'ask rise', type: 'button', onclick: () => U.openFind() }, icon('search'), h('span', null, 'ビル名・エリア・銘柄で探す')))));
    const el = h('div', { class: 'view' }, hero,
      h('div', { class: 'wrap' },
        h('section', { class: 'sec' }, head('知りたいことから始める'),
          h('ul', { class: 'qs' }, Q.map(([k, q, d, f]) => h('li', null, h('button', { type: 'button', onclick: f }, h('span', { class: 'qt' }, h('b', null, q), h('span', null, d)), mini(k)))))),
        h('footer', { class: 'foot' },
          h('div', null, h('h3', null, '収録'), h('p', null, CORPS.length + '投資法人が保有するオフィス' + F.n(HELD.length) + '棟と、デベロッパー' + RK.DEVS.length + '社が自社で持つオフィス' + F.n(RK.DPROPS.length) + '棟（データベース ' + RK.RAW.ver + '）。各投資法人の決算短信・有価証券報告書・公式サイトの開示値で、決算期は法人により' + span + 'と異なります。その後の取得・譲渡は反映していません。GRESBは' + G0.year + '年評価で、各投資法人の適時開示と公式サイトによります（' + F.ymd(G0.asof) + '時点）。')),
          h('div', null, h('h3', null, '数字の読み方'), h('p', null, '利回りと含み損益は期末の鑑定評価額を基準にしています。鑑定評価額は実際の売買価格とは異なります。空欄（—）は「開示なし・未収録」で、0ではありません。')),
          h('div', null, h('h3', null, '地図'), h('p', null, '境界は国土数値情報（行政区域データ、国土交通省）を加工して作成。物件の位置は Geolonia 住所データ（CC BY 4.0）による町丁目の代表点です。駅と路線は station_database（Seo-4d696b75、CC BY 4.0）で、路線の形状は国土数値情報（鉄道データ）を加工したものです。このアプリは情報の整理を目的としたもので、投資判断の助言ではありません。')))));
    /* 俯瞰の巡回：東京から主要都市へ、ゆっくり視点を移す */
    const stops = [['東京都心', '東京都心', 1, C5], ['横浜', '横浜', 1.5, HELD.filter((p) => p.ci === '横浜市')], ['名古屋', '名古屋', 1.7, HELD.filter((p) => p.ci === '名古屋市')], ['大阪', '大阪', 1.6, HELD.filter((p) => p.ci === '大阪市')], ['福岡', '福岡', 1.8, HELD.filter((p) => p.ci === '福岡市')], ['札幌', '札幌', 1.8, HELD.filter((p) => p.ci === '札幌市')], ['仙台', '仙台', 1.8, HELD.filter((p) => p.ci === '仙台市')]];
    let ti = 0, timer = 0, seen = true;
    const map = RK.MapView(cv, { ambient: true, onMove: (lng, lat) => { hudPos.textContent = lat.toFixed(3) + '°N  ' + lng.toFixed(3) + '°E'; } }); map.setData(HELD);
    const fly = (i, ms) => {
      const st = stops[i], pr = G.PRESET[st[1]], W = cv.clientWidth, H = cv.clientHeight, k = Math.max(520, Math.min(1500, W * 1.15)) * st[2];
      map.to(pr[0] - (W >= 900 ? (W * 0.13) / k : 0), G.latOf(G.wy(pr[1]) + (H * 0.14) / k), k, ms);
      hudCap.textContent = st[0] + '　' + F.n(st[3].length) + '棟　' + F.oku(RK.sum(st[3], (p) => p.av));
    };
    const io = new IntersectionObserver((es) => { seen = es[0].isIntersecting; }); io.observe(hero);
    const begin = () => { hero.classList.add('in'); fly(0, 3400); if (!U.calm) timer = setInterval(() => { if (seen && !document.hidden) { ti = (ti + 1) % stops.length; fly(ti, 3600); } }, 8200); };
    setTimeout(() => { map.resize(); map.preset('全国', 0); if (U.ready) setTimeout(begin, 250); else U.onReady = () => setTimeout(begin, 200); }, 0);
    return { el, destroy() { U.onReady = null; clearInterval(timer); io.disconnect(); map.destroy(); } };
  };

  /* ═════════ 地図 ═════════ */
  const CERT_ORDER = RK.CERT.slice().sort((a, b) => 'CBDL'.indexOf(a.charAt(0)) - 'CBDL'.indexOf(b.charAt(0)) || RK.CERT.indexOf(a) - RK.CERT.indexOf(b));
  const rankLabel = (name, v) => (v === 0 ? 'ランクの記載なし' : name.charAt(0) === 'C' ? { 5: 'S', 4: 'A', 3: 'B+', 2: 'B-', 1: 'C' }[v] : name.charAt(0) === 'L' ? { 4: 'Platinum', 3: 'Gold', 2: 'Silver', 1: 'Certified' }[v] : '★' + v);
  B.map = function (arg) {
    let metric = keep.mapMetric, corp = arg || '';
    const cv = h('canvas', { tabindex: '0', role: 'application', 'aria-label': '保有ビルの地図。ドラッグで移動、ピンチやホイールで拡大・縮小。灯りを選ぶとビルの数字、区を選ぶとその区の相場を表示します。' });
    const card = h('div'), leg = h('div', { class: 'map-leg' }), tip = h('div', { class: 'map-tip', hidden: true, 'aria-hidden': 'true' });
    const selCorp = h('select', { 'aria-label': '銘柄で絞り込む', onchange: () => { corp = selCorp.value; paint(); hide(); if (corp) map.fit(list(), 900, 6000); } }, h('option', { value: '' }, 'すべての銘柄'), CORPS.map((c) => h('option', { value: c.id, selected: c.id === corp }, c.short)));
    const selGo = h('select', { 'aria-label': 'エリアへ移動', onchange: () => { if (selGo.value) { map.preset(selGo.value, 1500); selGo.value = ''; } } }, h('option', { value: '' }, 'エリアへ移動'), Object.keys(RK.geo.PRESET).map((k) => h('option', { value: k }, k)));
    const railBtn = h('button', { class: 'jp', type: 'button', 'aria-pressed': String(keep.rail), 'aria-label': '駅と路線を表示', onclick: () => { keep.rail = !keep.rail; railBtn.setAttribute('aria-pressed', String(keep.rail)); map.setRail(keep.rail); if (!keep.rail) map.selectStation(null); } }, '駅');
    const el = h('div', { class: 'view mapv' }, cv, tip,
      h('div', { class: 'map-top' },
        U.chips([['rpt', '賃料水準'], ['up', '評価単価'], ['yn', 'NOI利回り'], ['age', '築年数'], ['cert', '環境認証']], metric, (k) => { metric = keep.mapMetric = k; hide(); paint(); }, '色分けする指標'),
        h('div', { class: 'map-sel' }, selCorp, selGo)),
      leg,
      h('div', { class: 'map-zoom' }, h('button', { type: 'button', 'aria-label': '拡大', onclick: () => map.zoom(1.8) }, '+'), h('button', { type: 'button', 'aria-label': '縮小', onclick: () => map.zoom(1 / 1.8) }, '−'), h('button', { class: 'jp', type: 'button', 'aria-label': '全国を表示', onclick: () => map.preset('全国', 1100) }, '全国'), railBtn),
      card);
    const list = () => (corp ? byCorp.get(corp) : HELD);
    const hide = () => { card.replaceChildren(); el.classList.remove('has-card'); map.select(null); map.selectWard(null); map.selectStation(null); };
    const show = (n) => { RK.put(card, n); el.classList.add('has-card'); };
    const x = () => h('button', { class: 'x', type: 'button', 'aria-label': '閉じる', onclick: hide }, icon('x'));
    const tri = (a) => h('dl', { class: 'tri' }, a.map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v))));
    /* いま色分けしている指標での、そのビルの値（マウスを重ねたときの案内に使う） */
    function valueOf(p) {
      if (metric !== 'cert') { const m = MET[metric], v = m.f(p); return m.label + ' ' + (nil(v) ? '開示なし' : m.fmt(v)); }
      if (keep.mapCert) { const v = RK.certOf(p, keep.mapCert); return keep.mapCert + ' ' + (v === null ? '収録なし' : rankLabel(keep.mapCert, v)); }
      return p.nce ? [...new Set(p.ce.map((c) => c.name))].join('、') : '環境認証の収録なし';
    }
    function hover(p, px, py) {
      if (!p) { tip.hidden = true; return; }
      RK.put(tip, h('b', null, p.n), h('span', null, p.corp.short + '｜' + valueOf(p)));
      tip.hidden = false; const w = tip.offsetWidth, W = cv.clientWidth;
      tip.style.setProperty('left', Math.max(8, Math.min(W - w - 8, px + 14)) + 'px'); tip.style.setProperty('top', Math.max(8, py - tip.offsetHeight - 12) + 'px');
    }
    function pickProp(p) {
      map.selectWard(null); map.select(p); tip.hidden = true;
      show(h('div', { class: 'map-card' }, h('div', { class: 'mc-h' }, h('h3', null, p.n, h('small', null, p.corp.short + '｜' + p.ward + '｜' + F.age(p.age))), x()),
        tri([['鑑定評価額', F.oku(p.av)], ['NOI利回り', F.pct(p.yn, 2)], ['月坪収入単価', F.yen(p.rpt)]]),
        h('button', { class: 'go', type: 'button', onclick: () => U.openProp(p) }, 'このビルをくわしく見る')));
    }
    function pickSta(st) {
      const l = (corp ? st.reit.filter((p) => p.corp.id === corp) : st.reit), md = (k) => { const a = RK.vals(l, MET[k].f); return a.length >= 3 ? MET[k].fmt(RK.quant(a, 0.5)) : RK.ND; };
      map.select(null); map.selectWard(null); map.selectStation(st); tip.hidden = true;
      show(h('div', { class: 'map-card' }, h('div', { class: 'mc-h' }, h('h3', null, st.name + '駅', h('small', null, st.lines.length ? st.lines.map((x) => x.name).join('・') : '路線の情報なし')), x()),
        tri([['ここが最寄りのビル', F.n(l.length) + '棟'], ['月坪収入単価', md('rpt')], ['評価単価（坪）', md('up')]]),
        h('p', { class: 'note mc-n' }, '町丁目の代表点から直線で最も近い駅（1km以内）として数えた目安です。'),
        l.length ? h('button', { class: 'go', type: 'button', onclick: () => U.openList(st.name + '駅が最寄りのビル', F.n(l.length) + '棟（直線距離による目安）', l, metric === 'cert' ? 'av' : metric) }, F.n(l.length) + '棟を一覧で見る') : null));
    }
    function pickWard(g) {
      if (!g) { hide(); return; }
      const w = U.WARDS.find((q) => q.key === g.p + g.n);
      map.select(null); map.selectWard(g);
      if (!w) { show(h('div', { class: 'map-card' }, h('div', { class: 'mc-h' }, h('h3', null, g.p + g.n, h('small', null, 'この区域に収録ビルはありません')), x()))); return; }
      const md = (k) => { const a = RK.vals(w.list, MET[k].f); return a.length >= 3 ? MET[k].fmt(RK.quant(a, 0.5)) : RK.ND; };
      show(h('div', { class: 'map-card' }, h('div', { class: 'mc-h' }, h('h3', null, w.pf + w.name, h('small', null, '収録 ' + F.n(w.list.length) + '棟の中央値' + (w.list.length < 3 ? '（3棟未満のため非表示）' : ''))), x()),
        tri([['月坪収入単価', md('rpt')], ['評価単価（坪）', md('up')], ['NOI利回り', md('yn')]]),
        h('button', { class: 'go', type: 'button', onclick: () => U.openList(w.pf + w.name, '収録 ' + F.n(w.list.length) + '棟', w.list, metric === 'cert' ? 'av' : metric) }, F.n(w.list.length) + '棟を一覧で見る')));
    }
    const map = RK.MapView(cv, { onPick: pickProp, onArea: pickWard, onStation: pickSta, onHover: hover, staCount: (st) => (corp ? st.reit.filter((p) => p.corp.id === corp).length : st.reit.length) });
    function paint() {
      map.setData(list());
      requestAnimationFrame(() => { const on = leg.querySelector('.chips [aria-pressed=true]'); if (on) on.parentNode.scrollLeft = Math.max(0, on.offsetLeft - 14); });
      if (metric === 'cert') {
        /* 認証は種類ごとに分けて見られる。CASBEE は必ず「CASBEE-不動産」などの種別まで示す */
        const sel = keep.mapCert, pick = U.chips([['', 'すべて']].concat(CERT_ORDER.map((n) => [n, n])), sel, (k) => { keep.mapCert = k; paint(); }, '認証の種類');
        if (!sel) {
          map.setColor((p) => (p.nce > 0 ? '#ecd5a4' : null), null);
          RK.put(leg, h('b', null, '環境認証'), pick, h('p', null, '明るい灯り＝いずれかの認証あり（' + F.n(list().filter((p) => p.nce > 0).length) + '棟）　白抜き＝収録なし'), h('p', null, '大きさ＝鑑定評価額。一部の銘柄は認証を収録していません'));
        } else {
          const cnt = new Map(); for (const p of list()) { const v = RK.certOf(p, sel); if (v !== null) cnt.set(v, (cnt.get(v) || 0) + 1); }
          const ranks = [...cnt.keys()].sort((a, b) => b - a), rk = ranks.filter((v) => v > 0), hi = Math.max(...rk, 1), lo = Math.min(...rk, hi);
          const col = (v) => (v === 0 ? '#74767d' : RK.ORD5[Math.min(4, rk.indexOf(v))]);   /* 上位のランクほど明るい金。ランクの記載がないものは灰色 */
          map.setColor((p) => { const v = RK.certOf(p, sel); return v === null ? null : col(v); }, null);
          RK.put(leg, h('b', null, sel), pick,
            ranks.length ? h('ul', { class: 'lg' }, ranks.map((v) => h('li', null, h('i', { css: { background: col(v) } }), rankLabel(sel, v), h('b', null, F.n(cnt.get(v)) + '棟')))) : h('p', null, 'この条件に当てはまるビルはありません'),
            h('p', null, '白抜き＝この認証の収録なし　大きさ＝鑑定評価額'));
        }
      } else {
        const m = MET[metric], am = new Map();
        for (const w of U.WARDS) { const a = RK.vals(w.list, m.f); if (a.length >= 3) am.set(w.key, RK.ramp(U.tOf(m, RK.quant(a, 0.5)))); }
        map.setColor((p) => { const t = U.tOf(m, m.f(p)); return t === null ? null : RK.ramp(t); }, am);
        RK.put(leg, h('b', null, m.long), h('div', { class: 'ramp' }, h('span', { class: 'num' }, m.fmt(m.lo)), h('i'), h('span', { class: 'num' }, m.fmt(m.hi))), h('p', null, '大きさ＝鑑定評価額　白抜き＝開示なし　区の色＝3棟以上の中央値'));
      }
    }
    setTimeout(() => {
      map.resize(); map.setRail(keep.rail); paint(); const f = U.focus; U.focus = null;
      if (f && f.prop) { map.to(f.prop.lng, f.prop.lat, 5200, 0); pickProp(f.prop); }
      else if (f && f.station) { keep.rail = true; railBtn.setAttribute('aria-pressed', 'true'); map.setRail(true); map.to(f.station.lng, f.station.lat, 6400, 0); pickSta(f.station); }
      else if (f && f.ward) { map.preset('全国', 0); map.fit(f.ward.list, 0, 7000); pickWard(RK.geo.wardBy.get(f.ward.key) || null); }
      else if (corp) { map.preset('全国', 0); map.fit(list(), 1000, 6000); }
      else { map.preset('全国', 0); map.preset('東京都心', 1300); }
    }, 0);
    return { el, destroy() { map.destroy(); } };
  };

  /* ═════════ 相場（エリア×築年） ═════════ */
  B.area = function () {
    let mk = keep.areaMetric, mode = keep.areaMode;
    const box = h('div');
    const el = h('div', { class: 'view' }, h('div', { class: 'wrap' }, h('section', { class: 'sec' },
      head('エリア×築年数で見る相場', 'REITが持つビルの中央値です。マスを選ぶと、そこに入るビルの一覧が開きます。'),
      h('div', { class: 'ctl' }, U.chips([['rpt', '賃料水準'], ['up', '評価単価'], ['yn', 'NOI利回り'], ['occ', '稼働率']], mk, (k) => { mk = keep.areaMetric = k; draw(); }, '指標'),
        U.seg([['class', 'エリア区分'], ['city', '市・区'], ['sta', '駅'], ['line', '路線']], mode, (k) => { mode = keep.areaMode = k; draw(); }, '行の切り口')),
      box)));
    function cellVal(list) {
      if (mk === 'occ') { const r = RK.ratio(list, (p) => (nil(p.occ) ? null : p.nla * p.occ), (p) => (nil(p.occ) ? null : p.nla)); return { v: r.v, n: r.n }; }
      const a = RK.vals(list, MET[mk].f); return { v: RK.quant(a, 0.5), n: a.length };
    }
    function draw() {
      const m = MET[mk];
      const top = (arr) => arr.filter((o) => o.reit.length >= 5).sort((x, y) => y.reit.length - x.reit.length).slice(0, 24);
      const rows = mode === 'sta' ? top(RK.STATIONS).map((o) => ({ name: o.name + '駅', list: o.reit, cls: false })) : mode === 'line' ? top(RK.LINES).map((o) => ({ name: o.name, list: o.reit, cls: false })) : mode === 'class' ? AREAS.map((a, i) => ({ name: a, list: HELD.filter((p) => p.ar === i), cls: true })) : cityList.filter((c) => c.list.length >= 5).map((c) => ({ name: c.name, list: c.list, cls: false }));
      const data = rows.map((r) => ({ r, cells: [0, 1, 2, 3, 4].map((b) => { const l = r.list.filter((p) => p.ageB === b); return Object.assign({ list: l }, cellVal(l)); }), all: Object.assign({ list: r.list }, cellVal(r.list)) }));
      const vs = []; data.forEach((d) => d.cells.concat([d.all]).forEach((c) => { if (c.n >= 3) vs.push(c.v); })); vs.sort((a, b) => a - b);
      const lo = RK.quant(vs, 0.04), hi = RK.quant(vs, 0.96);
      const td = (c, title, isAll) => {
        if (c.n < 3) return h('td', null, h('span', { title: '3棟未満のため非表示' }, RK.ND, h('small', null, c.n ? c.n + '棟' : '')));
        const t = Math.max(0, Math.min(1, (c.v - lo) / (hi - lo || 1)));
        return h('td', { class: isAll ? 'all' : null }, h('button', { type: 'button', 'aria-label': title + ' ' + m.long + ' ' + m.fmt(c.v) + '、' + c.n + '棟', css: { background: RK.ramp(t), color: t > 0.52 ? '#0a0a0a' : '#e8e6e1' }, onclick: () => U.openList(title, m.long + 'の' + (mk === 'occ' ? '面積加重平均 ' : '中央値 ') + m.fmt(c.v) + '（' + c.n + '棟）', c.list, mk === 'occ' ? 'av' : mk) }, m.cell(c.v), h('small', null, c.n + '棟')));
      };
      RK.put(box, 
        h('div', { class: 'mxwrap' }, h('table', { class: 'mx' },
          h('caption', { class: 'sr' }, m.long + '（' + m.su + '）のエリア×築年数の表'),
          h('thead', null, h('tr', null, h('th', { class: 'r', scope: 'col' }, h('span', { class: 'sr' }, 'エリア')), ['築10年未満', '10–20年', '20–30年', '30–40年', '40年以上'].map((a) => h('th', { scope: 'col' }, a)), h('th', { scope: 'col' }, '全体'))),
          h('tbody', null, data.map((d) => h('tr', null, h('th', { class: 'r', scope: 'row' }, d.r.name, h('small', null, F.n(d.r.list.length) + '棟')), d.cells.map((c, i) => td(c, d.r.name + '・築' + AGE_L[i], false)), td(d.all, d.r.name + '（全築年）', true)))))),
        h('div', { class: 'ramp' }, h('span', null, '低い'), h('i'), h('span', null, '高い')), h('p', { class: 'note', css: { margin: '6px 0 0' } }, '単位は' + m.su + '。小さな数字は棟数で、3棟未満のマスは表示していません。'),
        h('p', { class: 'note' }, mk === 'rpt' ? '賃料水準は、半年間の賃貸事業収入を月・坪あたりに直した「実際の収入」です。共益費・駐車場・水道光熱費の収入を含むため、募集賃料や契約賃料とは一致しません。'
          : mk === 'up' ? '評価単価は、期末の鑑定評価額を賃貸可能面積（坪）で割った値です。区分所有や共有のビルは、分子と分母の範囲が法人の開示基準によって異なります。'
            : mk === 'yn' ? 'NOI利回りは、年換算したNOIを期末の鑑定評価額で割った値です。期中に取得・譲渡したビルと、NOIを開示していない法人のビルは含みません。'
              : '稼働率は、賃貸可能面積で重みづけした平均です（期末時点）。'),
        (mode === 'sta' || mode === 'line') && h('p', { class: 'note' }, 'ビルの多い順に上位24' + (mode === 'sta' ? '駅' : '路線') + 'を表示しています。最寄り駅は、町丁目の代表点から直線で最も近い駅（1km以内）で数えた目安です。' + (mode === 'line' ? '路線は、最寄り駅を通る路線すべてに数えるため、1棟が複数の路線に入ります。' : '')),
        mode === 'city' && h('p', { class: 'note' }, '収録が5棟以上の市・区を表示しています。政令指定都市は市全体でまとめています。'));
      let i = 0; for (const tr of box.querySelectorAll('tbody tr')) { let j = 0; for (const c of tr.querySelectorAll('td > *')) c.style.setProperty('--d', Math.min(520, i * 16 + j++ * 26) + 'ms'); i++; }
    }
    draw();
    return { el };
  };

  /* ═════════ 銘柄 ═════════ */
  const RM = {
    av: ['資産規模', (a) => a.av, (v) => F.oku(v), 'オフィスの鑑定評価額の合計'],
    ugr: ['含み益率', (a) => a.ugr, (v) => F.spct(v, 1), '鑑定評価額÷帳簿価額−1。帳簿価額を物件別に開示しているビルで計算'],
    c5: ['都心5区比率', (a) => a.c5, (v) => F.pct(v, 0), '鑑定評価額に占める千代田・中央・港・新宿・渋谷の割合'],
    old: ['築30年以上の比率', (a) => a.old, (v) => F.pct(v, 0), '鑑定評価額に占める築30年以上のビルの割合'],
    yn: ['NOI利回り', (a) => a.yn, (v) => F.pct(v, 2), '年換算NOIの合計÷鑑定評価額の合計。NOIを物件別に開示していない銘柄は空欄'],
    occ: ['稼働率', (a) => a.occ, (v) => F.pct(v, 1), '賃貸可能面積で重みづけした期末稼働率'],
    certV: ['環境認証の比率', (a) => (a.certK ? a.certV : null), (v) => F.pct(v, 0), '鑑定評価額に占める認証取得ビルの割合。認証を収録していない銘柄は空欄'],
    gresb: ['GRESB', (a, c) => c.gr.s, (v) => v + 'スター', ''],
    pmS: ['スポンサー系PM', (a) => a.pmS, (v) => F.pct(v, 0), 'PM会社が判明したビルのうち、スポンサーグループの会社が管理する割合（棟数）'],
  };
  B.reit = function (arg) { return arg && arg !== 'gresb' ? reitProfile(CORP_BY.get(arg)) : reitList(arg === 'gresb'); };
  /* ═════ GRESB：図で読む（星＝形、グリーンスター＝続けた年の並び、開示評価＝目盛り、前年からの動き＝線と矢印） ═════ */
  /* 一覧の並び：星の数が多い順。同じ星の中は、グリーンスターを続けた年が長い順 */
  const gOrder = () => CORPS.map((c) => ({ c, v: c.gr.s })).sort((a, b) => (b.v || 0) - (a.v || 0) || (b.c.gr.gn || 0) - (a.c.gr.gn || 0) || (b.c.gr.dn || 0) - (a.c.gr.dn || 0) || a.c.i - b.c.i);
  const YN = Math.max(10, ...G0.rows.map((o) => o.gn || 0)), Y1 = G0.year - YN + 1;      // 年の並びの長さ（最も長い連続年数に合わせる）
  /* 図は読み上げから外すので、同じ内容を言葉でも持つ */
  const gWord = (c) => { const g = c.gr, d = c.gd; return g.s ? g.s + 'スター、グリーンスター' + (g.gn ? g.gn + '年連続' : '取得') + '、開示評価' + (g.d || 'は記載なし') + '、' + (nil(d) ? '前年は未確認' : d === 0 ? '前年と同じ' : '前年の' + c.gp.s + 'スターから' + (d > 0 ? '上昇' : '低下')) : G0.year + '年評価の結果は未確認、' + G0.prev + '年評価は' + (c.gp.s ? c.gp.s + 'スター' : '未確認'); };
  const gsDots = (o) => { const off = G0.year - o.y, n = o.gs ? Math.min(YN - off, o.gn || 1) : 0; return h('span', { class: 'gl-d' + (o.gs && !o.gn ? ' q' : ''), 'aria-hidden': 'true' }, Array.from({ length: YN }, (_, i) => h('i', { class: i >= YN - off - n && i < YN - off ? 'on' : null }))); };
  const gsLine = (o) => h('span', { class: 'gl' }, gsDots(o), h('b', { class: 'num' }, o.gs ? (o.gn ? o.gn + '年' : '取得') : RK.ND));
  const gBadge = (o) => h('span', { class: 'gd' + (o.d ? '' : ' no'), 'aria-hidden': 'true' }, o.d || '–');
  const gArrow = () => s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' }, s('path', { d: 'M12 4v14m0 0l-5.500-5.500m5.500 5.500l5.500-5.500', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  const gDelta = (c) => { const d = c.gd; return !c.gr.s || d === 0 ? null : nil(d) ? h('span', { class: 'gv unk' }, '前年は未確認') : h('span', { class: 'gv ' + (d > 0 ? 'up' : 'dn') }, gArrow(), c.gp.s + '→' + c.gr.s); };

  /* 全体像：夜のスカイライン。1銘柄＝1棟。灯りのともる階の数＝星の数、点線の階＝前年の位置、
     地面から下にのびる緑＝グリーンスターを続けた年（1目盛り1年）、棟の幅＝オフィスの鑑定評価額。銘柄名は棟の下に縦書きで置く */
  function gFigure(open) {
    const av = (c) => AGG.get(c.id).av || 0, avMax = Math.max(...CORPS.map(av)), list = gOrder().map((r) => r.c);
    const okN = CORPS.filter((c) => c.gr.s).length, moved = CORPS.filter((c) => c.gd).length, cnt = (v) => CORPS.filter((c) => c.gr.s === v).length;
    const read = h('div', { class: 'gf-read', role: 'status' }), els = new Map(); let cur = null, plot;
    const idle = () => { cur = null; els.forEach((b) => { b.classList.remove('on'); b.setAttribute('aria-selected', 'false'); }); plot.classList.remove('sel'); plot.removeAttribute('aria-activedescendant');
      RK.put(read, h('p', null, h('b', null, '灯りのともる階が、星の数。'), okN + '銘柄が結果を公表し、前年から星が動いたのは' + moved + '銘柄。ビルに触れると、その銘柄の内容が出ます。')); };
    const show = (c) => { if (cur === c) return; cur = c; els.forEach((b, id) => { b.classList.toggle('on', id === c.id); b.setAttribute('aria-selected', String(id === c.id)); }); plot.classList.add('sel'); plot.setAttribute('aria-activedescendant', 'gf-' + c.id);
      RK.put(read, h('b', { class: 'rn' }, c.short),
        h('span', { class: 'gf-m' }, c.gr.s ? [RK.stars(c.gr.s, 'sm'), gsLine(c.gr), gBadge(c.gr), gDelta(c)] : [RK.stars(0, 'sm'), h('span', { class: 'gp' }, G0.year + '年は未確認', h('span', null, G0.prev + '年は'), c.gp.s ? RK.stars(c.gp.s, 'xs dim') : '未確認')]),
        h('button', { class: 'btn q', type: 'button', onclick: () => open(c) }, 'くわしく見る')); };
    const col = (c, i) => { const g = c.gr, n = st5(g.s), fl = gFloors(c, false);
      const mk = c.gd ? h('b', { class: 'gf-mk ' + (c.gd > 0 ? 'up' : 'dn') }, gArrow()) : !n ? h('b', { class: 'gf-mk q' }, '?') : null;
      const yr = n ? gYears(g, false) : null;
      const b = h('span', { class: 'gf-c s' + n + (i && (list[i - 1].gr.s || 0) !== n ? ' g0' : ''), role: 'option', id: 'gf-' + c.id, 'aria-selected': 'false', 'aria-label': c.short + '、' + gWord(c), 'data-id': c.id, 'data-s': n, css: { '--z': Math.sqrt(av(c) / avMax), '--i': i, '--s': n } },
        h('span', { class: 'gf-tw' }, fl, mk), h('span', { class: 'gf-rf' }, yr), h('span', { class: 'gf-nm' }, c.short));
      els.set(c.id, b); return b; };
    plot = h('div', { class: 'gf-plot', role: 'listbox', tabindex: '0', 'aria-orientation': 'horizontal', 'aria-label': CORPS.length + '銘柄のGRESB。左右の矢印キーで銘柄を選び、Enterで開きます', css: { '--yn': YN } },
      h('div', { class: 'gf-ax', 'aria-hidden': 'true' },
        [5, 4, 3, 2, 1].map((v) => h('span', { class: 'gf-h', css: { '--k': 5 - v } }, h('b', null, String(v), s('svg', { viewBox: '0 0 24 25', focusable: 'false' }, s('path', { d: RK.STAR, fill: 'currentColor' }))), h('small', null, cnt(v) + '銘柄'))),
        h('span', { class: 'gf-ttl' }, h('b', null, 'GRESB'), G0.year + '年評価'),
        [5, 10, 15, 20, 25].filter((n) => n <= YN).map((n) => h('span', { class: 'gf-y', css: { '--n': n } }, h('span', null, n + '年')))),
      list.map(col));
    /* 選び方：マウスは重ねると内容・押すと開く。指は触れる（なぞる）と内容・選ばれている棟にもう一度触れると開く。キーボードは左右で選び、Enterで開く */
    const at = (x) => { let best = null, bd = 1e9; els.forEach((b, id) => { const r = b.getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - x); if (d < bd) { bd = d; best = id; } }); return CORP_BY.get(best); };
    let ptype = '', pre = null, x0 = 0, drag = false;
    plot.addEventListener('pointerdown', (e) => { ptype = e.pointerType; pre = cur; x0 = e.clientX; drag = false; if (ptype !== 'mouse') show(at(e.clientX)); });
    plot.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { show(at(e.clientX)); return; } if (Math.abs(e.clientX - x0) > 8) drag = true; if (drag) show(at(e.clientX)); });
    plot.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && document.activeElement !== plot) idle(); });
    plot.addEventListener('click', (e) => { const c = at(e.clientX), touch = ptype && ptype !== 'mouse'; ptype = ''; if (!touch || (!drag && pre === c)) open(c); });
    plot.addEventListener('keydown', (e) => { const i = cur ? list.indexOf(cur) : -1, k = e.key;
      const j = k === 'ArrowRight' || k === 'ArrowDown' ? Math.min(list.length - 1, i + 1) : k === 'ArrowLeft' || k === 'ArrowUp' ? Math.max(0, i - 1) : k === 'Home' ? 0 : k === 'End' ? list.length - 1 : -1;
      if (j >= 0) { e.preventDefault(); show(list[j]); } else if ((k === 'Enter' || k === ' ') && cur) { e.preventDefault(); open(cur); } });
    plot.addEventListener('focus', () => { if (!cur && plot.matches(':focus-visible')) show(list[0]); });
    const key = (cls, t) => h('span', null, h('i', { class: cls }), t);
    const el = h('figure', { class: 'gfig', 'aria-label': 'GRESB ' + G0.year + '年評価。' + CORPS.length + '銘柄を、星の数の高さのビルで並べた図' }, read, plot,
      h('figcaption', { class: 'gf-cap' }, key('k1', '灯りのともる階＝星の数'), key('k2', '点線＝前年（' + G0.prev + '年評価）の位置'), key('k3', '下の緑＝グリーンスターを続けた年'), key('k4', '幅＝オフィスの鑑定評価額')));
    idle(); return el;
  }
  function reitList(asG) {
    let mk = asG ? 'gresb' : keep.reitMetric; const box = h('div'); keep.fromG = keep.toG = false;
    let ch;
    const pick = (k) => { mk = k; if (k !== 'gresb') keep.reitMetric = k; const a = k === 'gresb' ? 'gresb' : null; if (U.st.arg !== a) { U.st.arg = a; history.replaceState(null, '', U.href('reit', a)); } draw(true); };
    const open = (c) => { keep.fromG = keep.toG = mk === 'gresb'; U.go('reit', c.id); };
    const el = h('div', { class: 'view' }, h('div', { class: 'wrap' }, h('section', { class: 'sec' },
      head(CORPS.length + '銘柄を同じ物差しで並べる', '銘柄を選ぶと、保有ビルの中身（立地・築年・含み益・費用・PM会社・環境への評価）が開きます。'),
      h('div', { class: 'ctl' }, ch = U.chips(Object.keys(RM).map((k) => [k, RM[k][0]]), mk, pick, '並べる物差し')), box)));
    ch.classList.add('wrapc');
    const fig = h('div'), rank = h('div', { class: 'rank' }), foot = h('p', { class: 'note' }), els = new Map();
    for (const c of CORPS) { const o = { rk: h('span', { class: 'rk num' }), bar: h('i'), mark: h('u'), gx: h('span', { class: 'gx' }), val: h('span', { class: 'v num' }) }; o.btn = h('button', { type: 'button', onclick: () => open(c) }, o.rk, h('span', { class: 'nm' }, c.short), h('span', { class: 'tr' }, o.bar, o.mark), o.gx, o.val); els.set(c.id, o); }
    RK.put(box, fig, rank, foot);
    function draw(move) {
      const g = mk === 'gresb', [, f, fmt, note] = RM[mk];
      const rows = g ? gOrder() : CORPS.map((c) => ({ c, v: f(AGG.get(c.id), c) })).sort((a, b) => (nil(b.v) ? -1e18 : b.v) - (nil(a.v) ? -1e18 : a.v));
      const max = g ? 5 : Math.max(...rows.map((r) => r.v || 0)), all = mk === 'av' || g ? null : f(ALL);
      const from = new Map(); if (move) els.forEach((o, id) => from.set(id, o.btn.getBoundingClientRect().top));
      for (const t of rank.querySelectorAll('.tier')) t.remove();
      if (g !== rank.classList.contains('g')) { rank.classList.toggle('g', g); RK.put(fig, g && gFigure(open)); }
      if (g) rank.appendChild(h('div', { class: 'tier gh', 'aria-hidden': 'true' }, h('span', { class: 'nm' }, '銘柄'), h('span', { class: 'gx' }, h('span', null, '星の数'), h('span', null, 'グリーンスターを続けた年', h('small', { class: 'num' }, Y1 + '–' + G0.year)), h('span', null, '開示')), h('span', { class: 'v' }, '前年から')));
      rows.forEach((r, i) => {
        const o = els.get(r.c.id), na = nil(r.v), gr = r.c.gr, gp = r.c.gp;
        if (g && (i === 0 || rows[i - 1].v !== r.v)) rank.appendChild(h('div', { class: 'tier', role: 'heading', 'aria-level': '3' }, h('b', { class: na ? 'na' : null }, na ? '結果を確かめられなかった銘柄' : [h('span', null, String(r.v)), 'スター']), h('span', null, rows.filter((x) => x.v === r.v).length + '銘柄')));
        o.rk.textContent = na || g ? '' : String(i + 1); o.btn.classList.toggle('na', na);
        o.bar.style.setProperty('width', na ? '0%' : Math.max(0.5, (Math.max(0, r.v) / max) * 100) + '%');
        o.mark.hidden = nil(all); if (!nil(all)) o.mark.style.setProperty('left', Math.min(100, (all / max) * 100) + '%');
        if (g) {
          o.btn.setAttribute('aria-label', r.c.short + '、' + gWord(r.c)); o.btn.dataset.s = String(gr.s || 0);
          RK.put(o.gx, RK.stars(gr.s, 'sm'), na ? h('span', { class: 'gp' }, G0.prev + '年は', gp.s ? RK.stars(gp.s, 'xs dim') : '未確認') : [gsLine(gr), gBadge(gr)], !na && gr.aw && h('span', { class: 'gaw', title: gr.aw }, 'セクターリーダー'));
          RK.put(o.val, gDelta(r.c));
        } else { o.val.textContent = na ? '収録なし' : fmt(r.v); o.btn.removeAttribute('aria-label'); delete o.btn.dataset.s; o.gx.textContent = ''; }
        rank.appendChild(o.btn);
      });
      if (move && !U.calm) els.forEach((o, id) => { const d = from.get(id) - o.btn.getBoundingClientRect().top; if (d) o.btn.animate([{ transform: 'translateY(' + d + 'px)' }, { transform: 'none' }], { duration: 560, easing: 'cubic-bezier(.2,.8,.2,1)' }); });
      foot.textContent = g ? 'GRESBリアルエステイト評価（' + G0.year + '年、10月公表）。星は総合スコアの世界順位による5段階で、5スターが上位20%です。対象は投資法人のポートフォリオ全体（オフィス以外を含む）で、ほかの物差し（オフィスのみ）とは範囲が違います。グリーンスターは、体制と実績の両面で一定の得点を得た参加者に付きます。点数は各社とも公表していません。印のない銘柄は、前年（' + G0.prev + '年評価）と同じ星の数です。各投資法人の適時開示・公式サイトによります（' + F.ymd(G0.asof) + '時点）。'
        : note + '。' + (nil(all) ? '' : '細い縦線は' + CORPS.length + '銘柄全体の値（' + fmt(all) + '）です。') + '数字はオフィス物件だけで計算しています。決算期は銘柄により' + span + 'と異なります。';
    }
    draw(); return { el };
  }
  /* 棟の階（一覧の図と、銘柄ごとの1枚で共通）。灯り＝今年の星、点線＝前年の位置。full のときは、灯りのない階も5階まで薄く描く */
  const st5 = (v) => Math.max(0, Math.min(5, v | 0));
  const gFloors = (c, full) => { const n = st5(c.gr.s), p = st5(c.gp.s), top = n ? (c.gd < 0 ? p : n) : p, fl = [];
    for (let f = 1; f <= (full ? 5 : top); f++) fl.push(h('i', { class: f <= n ? (c.gd > 0 && f > p ? 'on nw' : 'on') : f > top ? 'off' : n ? 'lo' : 'pv', css: { '--f': f } }));
    return fl; };
  const gYears = (o, hollow) => (o.gs ? (o.gn ? Array.from({ length: Math.min(YN, o.gn) }, (_, j) => h('i', { class: hollow ? 'q' : null, css: { '--j': j } })) : h('i', { class: 'q', css: { '--j': 0 } })) : null);
  /* 28銘柄の中の位置：一覧の図と同じ並びの小さなスカイライン。この銘柄だけを灯す */
  const gMini = (c) => h('span', { class: 'gmini', 'aria-hidden': 'true' }, gOrder().map((r) => h('i', { class: (r.c === c ? 'on' : (r.c.gr.s || 0) === (c.gr.s || 0) ? 'sm' : '') + (r.c.gr.s ? '' : ' un') || null, css: { '--s': st5(r.c.gr.s || r.c.gp.s) || 1 } })));
  /* 銘柄ごとのGRESB：この銘柄の1棟を左に立て、地面より上に星の数、下にグリーンスターを続けた年を置く */
  function gresbBlock(c) {
    const g = c.gr, p = c.gp, d = c.gd, src = g.doc ? g : p, o = g.s ? g : p, suf = g.s ? '' : '（' + G0.prev + '年）';
    const scale = h('span', { class: 'gsc', 'aria-hidden': 'true' }, ['E', 'D', 'C', 'B', 'A'].map((x) => h('i', { class: o.d === x ? 'on' : null }, x)));
    const same = CORPS.filter((x) => (x.gr.s || 0) === (g.s || 0)).length;
    return h('div', { class: 'gblk' }, h('h3', null, 'GRESB', h('small', null, '投資法人全体への評価')),
      h('div', { class: 'gcard', role: 'group', 'aria-label': c.name + 'のGRESB。' + gWord(c) + (g.aw ? '、' + g.aw : ''), css: { '--yn': YN } },
        h('div', { class: 'gc-sky gf-tw', 'aria-hidden': 'true' }, gFloors(c, true)),
        h('div', { class: 'gc-top' },
          h('small', null, G0.year + '年評価', g.sk && h('span', { class: 'tag g' }, g.sk)),
          h('div', { class: 'gc-n' }, g.s ? [h('b', null, String(g.s)), h('span', { class: 'u' }, 'スター')] : h('span', { class: 'u na' }, '未確認'), RK.stars(g.s, 'lg')),
          h('div', { class: 'gc-p' }, h('span', { class: 'gc-k' }, G0.prev + '年評価'), h('span', null, p.s ? p.s + 'スター' : '星の数は未確認'),
            !g.s || nil(d) ? null : d === 0 ? h('span', { class: 'gc-s' }, '変わらず') : h('span', { class: 'gv ' + (d > 0 ? 'up' : 'dn') }, gArrow(), Math.abs(d) + 'つ' + (d > 0 ? '上がった' : '下がった')))),
        h('div', { class: 'gc-wat gf-rf', 'aria-hidden': 'true' }, gYears(o, !g.s)),
        h('div', { class: 'gc-low' },
          h('div', { class: 'gc-i' }, h('span', { class: 'gc-k' }, 'グリーンスター' + suf), h('span', { class: 'gc-b gn' }, o.gs ? (o.gn ? [h('b', { class: 'num' }, String(o.gn)), '年連続'] : '取得（年数の記載なし）') : '未確認')),
          h('div', { class: 'gc-i' }, h('span', { class: 'gc-k' }, '開示評価' + suf), h('span', { class: 'gc-b' }, scale, h('span', null, o.d ? (o.dn ? o.dn + '年連続' : '') : '出典に記載なし')))),
        h('div', { class: 'gc-pos' }, gMini(c), h('span', null, CORPS.length + '銘柄のうち、' + (g.s ? g.s + 'スターは' : G0.year + '年評価の結果を確かめられなかったのは') + same + '銘柄')),
        g.aw && h('div', { class: 'gc-aw' }, h('span', { class: 'gc-k' }, '表彰'), h('span', null, g.aw))),
      !g.s && h('p', { class: 'warn' }, G0.year + '年評価の結果は、公表を確かめられていません（' + F.ymd(G0.asof) + '時点）。適時開示・決算資料・公式サイトのいずれにも、GRESBの記載がありませんでした。'),
      h('p', { class: 'note' }, '左の図は、灯りのともる階が星の数、地面から下の緑がグリーンスターを続けた年（1目盛り1年）です。オフィス以外も含むポートフォリオ全体への評価で、星は総合スコアの世界順位による5段階です。点数は公表されていません。' + (g.st === 2 ? 'この銘柄は出典に評価年の明記がなく、連続年数の進み方から' + G0.year + '年評価と判定しています。' : '')),
      src.doc && h('p', { class: 'note src' }, (src === g ? '出典：' : G0.prev + '年評価の出典：') + src.doc + '（' + src.kind + (src.dt ? '、' + F.ymd(src.dt) : '') + '）', RK.ext(src.url, '資料を開く')),
      h('div', { class: 'acts' }, h('button', { class: 'btn q', type: 'button', onclick: () => U.go('reit', 'gresb') }, CORPS.length + '銘柄のGRESBを並べて見る')));
  }
  function reitProfile(c) {
    const list = byCorp.get(c.id), a = AGG.get(c.id);
    const mA = RK.mix(list, (p) => p.ar, 6), mAll = RK.mix(HELD, (p) => p.ar, 6), mG = RK.mix(list, (p) => p.ageB, 5), mGall = RK.mix(HELD, (p) => p.ageB, 5), mS = RK.mix(list, (p) => p.sizeB, 4), mSall = RK.mix(HELD, (p) => p.sizeB, 4);
    const vs = (x, y, d) => (nil(x) || nil(y) ? '' : Math.abs(x - y) < d ? '全体並み' : x > y ? '全体より高い' : '全体より低い');
    const kv = (k, v, sub) => h('div', null, h('dt', null, k), h('dd', null, v), sub && h('p', null, sub));
    const top = list.slice().sort((x, y) => (y.av || 0) - (x.av || 0));
    const top5 = RK.sum(top.slice(0, 5), (p) => p.av) / (a.av || 1);
    /* PM会社 */
    const pmc = new Map(); for (const p of list) if (p.pm && (p.pms === 'S' || p.pms === 'T')) { const o = pmc.get(p.pm) || { n: 0, s: p.pms }; o.n++; pmc.set(p.pm, o); }
    const pms = [...pmc.entries()].sort((x, y) => y[1].n - x[1].n);
    /* 費用（㎡・年あたりの中央値） */
    const CK = [['外注委託費', 'c_out'], ['水道光熱費', 'c_ut'], ['公租公課', 'c_tx'], ['修繕費', 'c_rp'], ['その他', 'c_ot']];
    const costOf = (l) => CK.map(([, k]) => { const v = RK.vals(l, (p) => p[k]); return v.length >= 3 ? RK.quant(v, 0.5) : null; });
    const cc = costOf(list), ca = costOf(HELD), ccT = cc.reduce((x, y) => x + (y || 0), 0), caT = ca.reduce((x, y) => x + (y || 0), 0), cMax = Math.max(ccT, caT) || 1;
    /* 認証 */
    const cm = new Map(); let zebN = 0;
    for (const p of list) { if (p.zeb) zebN++; for (const name of new Set(p.ce.map((x) => x.name))) { const v = RK.certOf(p, name), o = cm.get(name) || new Map(); o.set(v, (o.get(v) || 0) + 1); cm.set(name, o); } }
    const certRows = CERT_ORDER.filter((n) => cm.has(n)).map((n) => [h('dt', null, n), h('dd', null, [...cm.get(n).entries()].sort((x, y) => y[0] - x[0]).map(([v, k], i) => h('span', { class: 'nb' }, (i ? '・' : '') + rankLabel(n, v) + ' ' + k + '棟')))]);
    let sortK = keep.holdSort; const hold = h('div');
    const drawHold = () => { const m = MET[sortK]; RK.put(hold, U.propList(list.slice().sort((x, y) => (nil(m.f(y)) ? -1e18 : m.f(y)) - (nil(m.f(x)) ? -1e18 : m.f(x))), sortK, 12)); };
    const sold = RK.PROPS.filter((p) => p.c === c.i && !p.held);
    let gsec;

    const el = h('div', { class: 'view' }, h('div', { class: 'wrap' },
      h('section', { class: 'sec' },
        h('button', { class: 'back', type: 'button', onclick: () => U.go('reit', keep.fromG ? 'gresb' : null) }, icon('back'), '銘柄の一覧へ'),
        h('h2', null, c.name.split('投資法人').reduce((acc, t, i) => acc.concat(i ? [h('span', { class: 'nb' }, '投資法人'), t] : [t]), [])), h('p', { class: 'lead' }, '証券コード ' + c.code + '｜' + c.type + '｜スポンサー：' + c.sponsor),
        h('p', { class: 'say' }, 'オフィスは', h('b', null, F.n(a.n) + '棟・' + F.oku(a.av)), '。鑑定評価額の', h('b', null, F.pct(a.c5, 0)), 1 - a.tk < 0.005 ? 'が都心5区で、すべて東京圏にあります。築30年以上は' : ['が都心5区、', h('b', null, F.pct(1 - a.tk, 0)), 'が東京圏の外にあります。築30年以上は'], h('b', null, F.pct(a.old, 0)), '、含み益率は', h('b', null, F.spct(a.ugr, 1)), 'です。'),
        h('dl', { class: 'kv' },
          kv('含み益率', F.spct(a.ugr, 1), '全体 ' + F.spct(ALL.ugr, 1)), kv('NOI利回り', nil(a.yn) ? RK.ND : F.pct(a.yn, 2), nil(a.yn) ? 'NOIの物件別開示なし' : '全体 ' + F.pct(ALL.yn, 2) + '（' + a.ynN + '棟で算定）'),
          kv('稼働率', F.pct(a.occ, 1), '全体 ' + F.pct(ALL.occ, 1)), kv('粗利回り', nil(a.yg) ? RK.ND : F.pct(a.yg, 2), nil(a.yg) ? '収入の物件別開示なし' : '全体 ' + F.pct(ALL.yg, 2)),
          kv('1棟あたりの鑑定評価額', F.oku(a.avg), '全体 ' + F.oku(ALL.avg)), kv('上位5棟への集中', F.pct(top5, 0), '鑑定評価額に占める割合')),
        h('p', { class: 'note' }, '収録決算期：' + c.period + '（期末 ' + c.end.replace(/-/g, '/') + '）。利回りと含み益は期末の鑑定評価額が基準です。')),
      h('section', { class: 'sec' }, head('どこに、どんなビルを持っているか', '上の帯がこの銘柄、下の細い帯が' + CORPS.length + '銘柄全体です（鑑定評価額ベース）。'),
        h('div', { class: 'two' },
          h('div', null, h('h3', null, '立地'), U.stack(mA, RK.ORD6), U.stack(mAll, RK.ORD6, true), U.legend(AREAS, mA, RK.ORD6)),
          h('div', null, h('h3', null, '築年数'), U.stack(mG, RK.ORD5), U.stack(mGall, RK.ORD5, true), U.legend(AGE_L, mG, RK.ORD5)),
          h('div', null, h('h3', null, 'ビルの規模（賃貸可能面積）'), U.stack(mS, RK.ORD5), U.stack(mSall, RK.ORD5, true), U.legend(SIZE_L, mS, RK.ORD5)),
          h('div', null, h('h3', null, '鑑定評価額の大きいビル'), h('div', { class: 'rows' }, top.slice(0, 5).map((p) => U.propRow(p, 'av'))))),
        h('div', { class: 'acts' }, h('button', { class: 'btn', type: 'button', onclick: () => U.go('map', c.id) }, '保有ビルを地図で見る'), RK.DEV_OF.has(c.id) && h('button', { class: 'btn q', type: 'button', onclick: () => U.go('group', RK.DEV_OF.get(c.id).id) }, 'スポンサーの' + RK.DEV_OF.get(c.id).short + 'の自社保有と比べる'))),
      h('section', { class: 'sec' }, head('だれが管理し、いくら掛かっているか'),
        h('div', { class: 'two' },
          h('div', null, h('h3', null, 'PM会社'),
            a.pmK ? [U.stack([a.pmS, 1 - a.pmS], [RK.CAT[0], RK.CAT[1]]), U.legend(['スポンサー系', '第三者'], [a.pmS, 1 - a.pmS], [RK.CAT[0], RK.CAT[1]]),
              h('dl', { class: 'dl pm' }, pms.slice(0, 6).map(([n, o]) => [h('dt', null, n), h('dd', null, o.n + '棟・' + (o.s === 'S' ? 'スポンサー系' : '第三者'))])),
              h('p', { class: 'note' }, '有価証券報告書の個別物件表に記載された管理会社です（' + a.pmK + '棟で判明）。全体のスポンサー系比率は' + F.pct(ALL.pmS, 0) + '。')]
              : h('p', { class: 'note' }, 'この銘柄のPM会社は、物件別には収録されていません。')),
          h('div', null, h('h3', null, '費用のかかり方', h('small', { css: { 'font-family': 'var(--sans)', 'font-weight': '400', 'font-size': '12px', color: 'var(--mut)', 'margin-left': '8px' } }, '賃貸可能面積1㎡・年あたり')),
            ccT > 0 ? [h('div', { css: { width: (ccT / cMax) * 100 + '%' } }, U.stack(cc.map((v) => (v || 0) / ccT), RK.CAT)), h('div', { css: { width: (caT / cMax) * 100 + '%' } }, U.stack(ca.map((v) => (v || 0) / caT), RK.CAT, true)),
              U.legend(CK.map((x) => x[0]), cc, RK.CAT, (v) => (nil(v) ? '開示なし' : F.yen(v))),
              h('p', { class: 'note' }, '各費目はビルごとの値の中央値で、帯の長さは5費目の合計（この銘柄 ' + F.yen(ccT) + '、全体 ' + F.yen(caT) + '）。減価償却費は含みません。費目の定義は法人により異なるため、優劣ではなく目安として読んでください。')]
              : h('p', { class: 'note' }, 'この銘柄は、費用の内訳を物件別には開示していません。')))),
      gsec = h('section', { class: 'sec' }, head('環境への取り組みは、どう評価されているか', 'ビルごとの環境認証と、投資法人全体に対するGRESBの評価を並べます。'),
        h('div', { class: 'two' },
          h('div', null, h('h3', null, '環境認証', h('small', null, 'ビルごと')),
            a.certK ? [h('dl', { class: 'dl' }, [h('dt', null, '認証のあるビル'), h('dd', null, a.certK + '棟（棟数の' + F.pct(a.certN, 0) + '、鑑定評価額の' + F.pct(a.certV, 0) + '）')],
              certRows, zebN ? [h('dt', null, 'ZEB評価のあるビル'), h('dd', null, zebN + '棟')] : null),
              h('p', { class: 'note' }, '全体では鑑定評価額の' + F.pct(ALL.certV, 0) + 'が認証取得ビルです（認証を収録していない銘柄を含む）。')]
              : h('p', { class: 'note' }, 'この銘柄の環境認証は、本データベースに収録されていません（取得していないという意味ではありません）。')),
          gresbBlock(c))),
      h('section', { class: 'sec' }, head('保有ビルの一覧', F.n(list.length) + '棟。行を選ぶと、ビルごとの数字が開きます。'),
        h('div', { class: 'ctl' }, U.chips([['av', '鑑定評価額'], ['age', '築年数'], ['yn', 'NOI利回り'], ['ugr', '含み損益率'], ['rpt', '賃料水準']], sortK, (k) => { sortK = keep.holdSort = k; drawHold(); }, '並び替え')), hold,
        sold.length ? [h('h3', { css: { 'margin-top': '28px' } }, '期中に動きのあったビル'), h('div', { class: 'rows' }, sold.map((p) => U.propRow(p, 'av')))] : null)));
    drawHold();
    /* GRESBの一覧から来たときは、GRESBの欄を先に見せる */
    if (keep.toG) { keep.toG = false; setTimeout(() => gsec.scrollIntoView({ block: 'start' }), 80); }
    return { el };
  }

  /* ═════════ 系列（デベロッパーの自社保有 と グループREITの保有） ═════════
     デベロッパーはビルごとの時価・稼働率・収支を開示しないため、両者に共通する立地・築年数・階数・帳簿価額だけで比べる */
  const byDev = new Map(RK.DEVS.map((d) => [d.id, RK.DPROPS.filter((p) => p.d === d.i)]));
  const DEVC = '#8fbcff', REITC = '#ecd5a4';
  B.group = function (arg) {
    const d = RK.DEV_BY.get(arg || keep.group) || RK.DEVS[0]; keep.group = d.id;
    const c = d.reit, L = byDev.get(d.id), R = byCorp.get(c.id), a = RK.side(L), b = RK.side(R), ra = AGG.get(c.id), both = L.concat(R);
    const pct0 = (v) => F.pct(v, 0), yrs = (v) => F.n(v, 0) + '年', fls = (v) => F.n(v, 0) + '階';
    const cv = h('canvas', { role: 'img', 'aria-label': d.short + 'の自社保有ビル' + a.n + '棟（青いひし形）と、' + c.short + 'の保有ビル' + b.n + '棟（金色の丸）の位置を示す地図。灯りを選ぶと、そのビルの数字が開きます。' });
    const tip = h('div', { class: 'map-tip', hidden: true, 'aria-hidden': 'true' });
    const hint = h('p', { class: 'gmap-h', hidden: true, role: 'status' }); let hintT = 0;
    const say = (t) => { hint.textContent = t; hint.hidden = false; clearTimeout(hintT); hintT = setTimeout(() => { hint.hidden = true; }, 2600); };
    const inGroup = new Set(both);
    const map = RK.MapView(cv, { lite: true, size: (p) => p.bk, onPick: (p) => U.openProp(p), staCount: (st) => st.dev.filter((p) => inGroup.has(p)).length + st.reit.filter((p) => inGroup.has(p)).length,
      onHint: (k) => say(k === 'touch' ? '地図は2本の指で動かせます。ピンチで拡大・縮小できます' : 'Ctrl（Macは⌘）キーを押しながらスクロールすると拡大・縮小できます'),
      onStation: (st) => { map.selectStation(st); if (st) say(st.name + '駅が最寄り：' + d.short + ' ' + st.dev.filter((p) => inGroup.has(p)).length + '棟、' + c.short + ' ' + st.reit.filter((p) => inGroup.has(p)).length + '棟'); },
      onHover: (p, px, py) => {
      if (!p) { tip.hidden = true; return; }
      RK.put(tip, h('b', null, p.n), h('span', null, (p.isDev ? d.short + 'の自社保有' : p.corp.short) + '｜帳簿価額 ' + F.oku(p.bk)));
      tip.hidden = false; tip.style.setProperty('left', Math.max(8, Math.min(cv.clientWidth - tip.offsetWidth - 8, px + 14)) + 'px'); tip.style.setProperty('top', Math.max(8, py - tip.offsetHeight - 12) + 'px');
    } });
    map.setData(both); map.setColor((p) => (p.isDev ? DEVC : REITC), null);
    const core = both.filter((p) => p.ar <= 1), fitCore = (ms) => map.fit(core.length >= 4 ? core : both, ms, 5200), fitAll = (ms) => map.fit(both, ms, 5200);
    const key = (cls, t) => h('span', { class: 'own ' + cls }, t);
    const rows = [
      ['収録している棟数', a.n, b.n, (v) => F.n(v) + '棟'], ['帳簿価額の合計', a.bk, b.bk, F.oku], ['1棟あたりの帳簿価額（中央値）', a.bkMed, b.bkMed, F.oku],
      ['都心5区にある割合', a.c5, b.c5, pct0, 1], ['築年数（中央値）', a.age, b.age, yrs], ['築30年以上の割合', a.old, b.old, pct0, 1],
      ['地上階数（中央値）', a.fl, b.fl, fls], ['地上20階以上の割合', a.tall, b.tall, pct0, 1], ['含み益率（範囲が異なる参考値）', d.ugr, ra.ugr, (v) => F.spct(v, 0)],
    ];
    const w = (v, m) => (nil(v) ? '0%' : Math.max(1.5, Math.min(100, (Math.max(0, v) / m) * 100)) + '%');
    const mirror = h('div', { class: 'mirror' }, h('div', { class: 'mr-h' }, key('d', d.short + 'の自社保有'), key('r', c.short)),
      rows.map(([k, x, y, f, max], i) => { const m = max || Math.max(x || 0, y || 0) || 1; return h('div', { class: 'mr', css: { '--d': i * 60 + 'ms' } }, h('span', { class: 'mk' }, k), h('b', { class: 'ml num' }, nil(x) ? RK.ND : f(x)), h('span', { class: 'mb l' }, h('i', { css: { width: w(x, m) } })), h('span', { class: 'mb r' }, h('i', { css: { width: w(y, m) } })), h('b', { class: 'mv num' }, nil(y) ? RK.ND : f(y))); }));
    const dist = (title, labels, ma, mb, colors) => h('div', null, h('h3', null, title), h('p', { class: 'sl' }, key('d', d.short)), U.stack(ma, colors), h('p', { class: 'sl' }, key('r', c.short)), U.stack(mb, colors),
      U.legend(labels, ma.map((v, i) => [v, mb[i]]), colors, (v) => F.pct(v[0], 0) + '｜' + F.pct(v[1], 0)));
    const byBk = (l) => l.slice().sort((x, y) => (y.bk || 0) - (x.bk || 0));
    const shared = L.filter((p) => p.same.length);
    const el = h('div', { class: 'view' }, h('div', { class: 'wrap' },
      h('section', { class: 'sec' },
        head('デベロッパーは、どのビルを手元に残しているか', 'スポンサーであるデベロッパーが自社で持つビルと、そのグループのJ-REITが持つビルを、同じ物差しで並べます。'),
        h('div', { class: 'ctl' }, U.chips(RK.DEVS.map((x) => [x.id, x.short]), d.id, (k) => U.go('group', k), 'デベロッパーを選ぶ')),
        h('p', { class: 'say' }, key('d', d.short), ' が自社で持つ ', h('b', null, a.n + '棟'), ' は、', h('b', null, pct0(a.c5)), ' が都心5区にあり、築年数の中央値は ', h('b', null, yrs(a.age)), '、地上階数の中央値は ', h('b', null, fls(a.fl)), '。', key('r', c.short), ' の ', h('b', null, b.n + '棟'), ' は、都心5区が ', h('b', null, pct0(b.c5)), '、築 ', h('b', null, yrs(b.age)), '、', h('b', null, fls(b.fl)), ' です。'),
        h('div', { class: 'gmap' }, cv, tip, hint,
          h('div', { class: 'gmap-k' }, key('d', d.short + 'の自社保有'), key('r', c.short), h('span', null, '大きさ＝帳簿価額')),
          h('div', { class: 'gmap-z' }, h('button', { type: 'button', onclick: () => fitCore(900) }, '都心'), h('button', { type: 'button', onclick: () => fitAll(900) }, '全体'), h('button', { type: 'button', 'aria-label': '拡大', onclick: () => map.zoom(1.7) }, '+'), h('button', { type: 'button', 'aria-label': '縮小', onclick: () => map.zoom(1 / 1.7) }, '−'))),
        h('p', { class: 'note' }, '地図は2本の指で動かし、ピンチで拡大・縮小できます（PCはドラッグと、Ctrl＋スクロール）。四角い印は駅で、選ぶと最寄りのビルの数が出ます。'),
        h('p', { class: 'note' }, 'デベロッパー側は、有価証券報告書が「主要な設備」として個別に開示したビルだけです（全保有物件ではなく、大型のビルに偏ります）。REIT側は保有するオフィスの全件です。')),
      h('section', { class: 'sec' }, head('同じ物差しで比べる', '割合はすべて棟数で数えています。帯の長さは、左右の大きいほうを基準にしています。'), mirror,
        h('p', { class: 'note' }, '帳簿価額は取得時の価格から償却を引いた会計上の値で、古くから持つビルほど低く出ます。含み益率は、' + d.short + 'が会社全体の賃貸等不動産（オフィス以外や海外を含む）の時価注記、' + c.short + 'がオフィスの鑑定評価額によるもので、範囲が違うため目安としてご覧ください。' + d.short + 'は' + d.period + '、' + c.short + 'は' + c.period + 'の値です。')),
      h('section', { class: 'sec' }, head('中身の分布', '凡例の数字は「' + d.short + '｜' + c.short + '」の順です（棟数の割合）。'),
        h('div', { class: 'three' }, dist('立地', AREAS, a.mixA, b.mixA, RK.ORD6), dist('築年数', AGE_L, a.mixG, b.mixG, RK.ORD5), dist('地上階数', RK.FL_L, a.mixF, b.mixF, RK.ORD5))),
      h('section', { class: 'sec' }, head('帳簿価額の大きいビル', '行を選ぶと、ビルごとの数字が開きます。'),
        h('div', { class: 'two' }, h('div', null, h('h3', null, key('d', d.short + 'の自社保有')), U.propList(byBk(L), 'bk', 8)), h('div', null, h('h3', null, key('r', c.short)), U.propList(byBk(R), 'bk', 8)))),
      shared.length ? h('section', { class: 'sec' }, head('デベロッパーとREITの両方に名前があるビル', '同じ建物の持分を、デベロッパーとJ-REITが分け合っている可能性があるビルです（名称の一致による参考。持分の関係は未確認）。'),
        h('div', { class: 'rows' }, shared.map((p) => U.propRow(p, 'bk', h('span', { class: 'own r' }, [...new Set(p.same.map((q) => q.corp.short))].join('・')))))) : null));
    setTimeout(() => { map.resize(); map.preset('全国', 0); fitCore(1300); }, 0);
    return { el, destroy() { clearTimeout(hintT); map.destroy(); } };
  };

  /* ═════════ 査定（似たビルから） ═════════ */
  B.comps = function (arg) {
    const base = arg ? PROP_BY.get(arg) : null, q = keep.comps;
    if (base && base.held && !nil(base.up)) { q.ci = base.ci; q.age = Math.round(base.age); q.tsubo = Math.round(base.tsubo); q.noi = ''; }
    const out = h('div');
    const selCi = h('select', { id: 'c-ci', onchange: () => { q.ci = selCi.value; run(); } }, AREAS.map((a, i) => { const cs = cityList.filter((c) => c.ar === i); return cs.length ? h('optgroup', { label: a }, cs.map((c) => h('option', { value: c.name, selected: c.name === q.ci }, c.name + '（' + c.list.length + '棟）'))) : null; }));
    const num = (id, v, min, max, on) => { const e = h('input', { id, type: 'number', inputmode: 'decimal', min, max, step: 'any', value: v, oninput: () => { on(e.value); run(); } }); return e; };
    const inAge = num('c-age', q.age, 0, 80, (v) => { q.age = v; }), inTs = num('c-ts', q.tsubo, 30, 60000, (v) => { q.tsubo = v; }), inNoi = num('c-noi', q.noi, 0, 100000, (v) => { q.noi = v; });
    inNoi.setAttribute('placeholder', '任意');
    const fld = (id, lab, e, c) => h('label', { class: 'fld' + (c ? ' ' + c : ''), for: id }, h('span', null, lab), e);
    const el = h('div', { class: 'view' }, h('div', { class: 'wrap' }, h('section', { class: 'sec' },
      head('似たビルは、いくらで評価されているか', '場所・築年数・広さを入れると、条件の近いREIT保有ビルを探し、評価額と利回りの目安を出します。'),
      base && h('p', { class: 'warn' }, '「' + base.n + '」の条件を入れました（このビル自身は比較対象から除いています）。'),
      h('div', { class: 'form' }, fld('c-ci', '場所', selCi, 'w2'), fld('c-age', '築年数（年）', inAge), fld('c-ts', '賃貸面積（坪）', inTs), fld('c-noi', '年間NOI（百万円）', inNoi), h('button', { class: 'btn q', type: 'button', onclick: () => U.openFind((p) => U.go('comps', p.id)) }, '収録ビルから選ぶ')),
      out)));
    function run() {
      const age = parseFloat(q.age), ts = parseFloat(q.tsubo), noi = parseFloat(q.noi), city = cityList.find((c) => c.name === q.ci);
      if (!city || !(age >= 0 && age <= 80) || !(ts >= 30 && ts <= 60000)) { RK.put(out, h('p', { class: 'empty' }, '築年数は0〜80年、面積は30〜60,000坪の範囲で入力してください。')); return; }
      const sc = []; for (const p of HELD) {
        if (p === base || nil(p.up) || nil(p.age) || !p.tsubo) continue;
        const dA = p.ci === city.name ? 0 : p.ar === city.ar ? 1 : (p.ar <= 2) === (city.ar <= 2) ? 2.4 : 3.6;
        sc.push({ p, d: dA + Math.abs(Math.log2(p.tsubo / ts)) * 0.8 + (Math.abs(p.age - age) / 10) * 0.7 });
      }
      sc.sort((x, y) => x.d - y.d);
      let pick = sc.filter((x) => x.d <= 2.6).slice(0, 15); const thin = pick.length < 6; if (thin) pick = sc.slice(0, 6);
      const cp = pick.map((x) => x.p), up = RK.vals(cp, (p) => p.up), yn = RK.vals(cp, (p) => p.yn), rp = RK.vals(cp, (p) => p.rpt);
      const Q = (a, t) => RK.quant(a, t), val = (u) => (u * ts) / 100;
      const lo = up[0], hi = up[up.length - 1], sp = hi - lo || 1, X = (v) => 8 + ((v - lo) / sp) * 324;
      const dist = s('svg', { class: 'dist', viewBox: '0 0 340 66', role: 'img', 'aria-label': '似たビルの評価単価の分布。最小 ' + F.man(lo) + '、中央値 ' + F.man(Q(up, 0.5)) + '、最大 ' + F.man(hi) },
        s('text', { x: Math.max(40, Math.min(300, X(Q(up, 0.5)))), y: 11, fill: '#e8e6e1', 'font-size': 10.5, 'text-anchor': 'middle' }, '中央値 ' + F.man(Q(up, 0.5))),
        s('line', { x1: 8, x2: 332, y1: 34, y2: 34, stroke: '#34373d', 'stroke-width': 1 }),
        s('rect', { x: X(Q(up, 0.25)), y: 26, width: Math.max(1, X(Q(up, 0.75)) - X(Q(up, 0.25))), height: 16, rx: 3, fill: 'rgba(200,163,95,.28)' }),
        up.map((v) => s('circle', { cx: X(v), cy: 34, r: 4, fill: '#c8a35f', stroke: '#111214', 'stroke-width': 1.5 })),
        s('line', { x1: X(Q(up, 0.5)), x2: X(Q(up, 0.5)), y1: 18, y2: 48, stroke: '#ecd5a4', 'stroke-width': 2 }),
        s('text', { x: 8, y: 62, fill: '#8a8f98', 'font-size': 10.5 }, '最小 ' + F.man(lo)), s('text', { x: 332, y: 62, fill: '#8a8f98', 'font-size': 10.5, 'text-anchor': 'end' }, '最大 ' + F.man(hi)));
      const sim = (d) => h('span', { class: 'sim', role: 'img', 'aria-label': '条件の近さ ' + (d < 1 ? '高' : d < 2 ? '中' : '低') }, [0, 1, 2].map((i) => h('i', { class: (d < 1 ? 3 : d < 2 ? 2 : 1) > i ? 'on' : null })));
      RK.put(out, 
        h('div', { class: 'est' }, h('p', { class: 'mut', css: { margin: '0', 'font-size': '13px' } }, '評価額の目安（似たビル' + cp.length + '棟の評価単価 × ' + F.n(ts) + '坪）'),
          h('p', { class: 'big', css: { margin: '4px 0 0' } }, F.oku(val(Q(up, 0.25))).replace('億円', '') + '〜' + F.oku(val(Q(up, 0.75))), h('small', null, '中央値 ' + F.oku(val(Q(up, 0.5))))),
          thin && h('p', { class: 'warn' }, '条件の近いビルが少ないため、範囲を広げて近い順に6棟を使っています。目安の幅は大きめに見てください。'),
          dist,
          h('dl', { class: 'kv k3' },
            h('div', null, h('dt', null, '評価単価（坪）'), h('dd', null, F.man(Q(up, 0.5))), h('p', null, F.man(Q(up, 0.25)) + '〜' + F.man(Q(up, 0.75)))),
            h('div', null, h('dt', null, 'NOI利回り'), h('dd', null, yn.length >= 3 ? F.pct(Q(yn, 0.5), 2) : RK.ND), h('p', null, yn.length >= 3 ? F.pct(Q(yn, 0.25), 2) + '〜' + F.pct(Q(yn, 0.75), 2) + '（' + yn.length + '棟）' : '算定できるビルが3棟未満')),
            h('div', null, h('dt', null, '月坪収入単価'), h('dd', null, rp.length >= 3 ? F.yen(Q(rp, 0.5)) : RK.ND), h('p', null, rp.length >= 3 ? F.yen(Q(rp, 0.25)) + '〜' + F.yen(Q(rp, 0.75)) : '算定できるビルが3棟未満'))),
          noi > 0 && yn.length >= 3 && h('p', { class: 'say' }, '年間NOI ', h('b', null, F.n(noi) + '百万円'), ' を似たビルの利回りで割ると、', h('b', null, F.oku(noi / Q(yn, 0.75)) + '〜' + F.oku(noi / Q(yn, 0.25))), '（中央値 ' + F.oku(noi / Q(yn, 0.5)) + '）になります。'),
          h('p', { class: 'note' }, '範囲は似たビルの中央の50%（25〜75%点）です。鑑定評価額は実際の売買価格ではなく、REITが持つビルは市場の平均より質が高い傾向があります。個別の査定には、建物の状態・契約内容・権利関係の確認が欠かせません。')),
        h('h3', { css: { 'margin-top': '28px' } }, '比較に使ったビル'),
        h('div', { class: 'rows' }, pick.map((x) => U.propRow(x.p, 'up', sim(x.d)))));
    }
    run();
    return { el };
  };

  U.boot();
})();
