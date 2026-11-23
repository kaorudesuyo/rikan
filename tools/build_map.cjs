// 使い方: node tools/build_map.cjs <行政区域のTopoJSON（japan-topography s0010 N03-21_210101.json）>   → src/map.json
// 事前に npm i --no-save topojson-client topojson-server topojson-simplify が必要（データ更新時のみ。ビルドと配信には不要）
const fs=require('fs'),path=require('path');const tc=require('topojson-client'),ts=require('topojson-server'),tsi=require('topojson-simplify');
const topo=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const D=JSON.parse(fs.readFileSync(path.join(__dirname,'..','work','geo.json'),'utf8'));
const obj=topo.objects['N03-21_210101'];
const fc=tc.feature(topo,obj);
const name=p=>{const a=p.N03_003||'',b=p.N03_004||'';return (a.endsWith('市')&&b.endsWith('区'))?a+b:(b||a)};
const pts=D.props.concat(D.dprops||[]).map(o=>[o.lng,o.lat]);
function bbox(g){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;const w=c=>{if(typeof c[0]==='number'){x0=Math.min(x0,c[0]);x1=Math.max(x1,c[0]);y0=Math.min(y0,c[1]);y1=Math.max(y1,c[1])}else c.forEach(w)};w(g.coordinates);return[x0,y0,x1,y1]}
const KM=6;
const sel=[];
fc.features.forEach(f=>{ if(!f.geometry) return; const b=bbox(f.geometry); const cy=(b[1]+b[3])/2;
  const dx=KM/(111*Math.cos(cy*Math.PI/180)), dy=KM/111;
  const p=f.properties; const is23=p.N03_001==='東京都'&&(p.N03_004||'').endsWith('区');
  if(is23||pts.some(q=>q[0]>=b[0]-dx&&q[0]<=b[2]+dx&&q[1]>=b[1]-dy&&q[1]<=b[3]+dy)) sel.push(f)});
console.log('selected munis',sel.length);
// 同名（飛び地で複数フィーチャ）を統合
const by=new Map(); sel.forEach(f=>{const k=f.properties.N03_001+'|'+name(f.properties); if(!by.has(k)) by.set(k,{type:'Feature',properties:{n:name(f.properties),p:f.properties.N03_001},geometry:{type:'MultiPolygon',coordinates:[]}});
  const g=f.geometry; (g.type==='Polygon'?[g.coordinates]:g.coordinates).forEach(c=>by.get(k).geometry.coordinates.push(c))});
const mfc={type:'FeatureCollection',features:[...by.values()]};
function build(fcol,quant,keep,minArea){
  let t=ts.topology({o:fcol},1e6); t=tsi.presimplify(t); const thr=tsi.quantile(t,keep); t=tsi.simplify(t,thr);
  t=tsi.filter(t,tsi.filterWeight(t,minArea)); t=tc.quantize(t,quant); return t}
function pack(t){ // arcs→差分整数列、geometry→リングの弧番号
  const g=t.objects.o.geometries.map(x=>({n:x.properties.n,p:x.properties.p,a:x.type==='Polygon'?[x.arcs]:(x.arcs||[])})).filter(x=>x.a.length);
  return {s:t.transform.scale.map(v=>+v.toPrecision(8)),t:t.transform.translate.map(v=>+v.toFixed(6)),arcs:t.arcs.map(a=>a.flat()),g}}
const mt=build(mfc,100000,1,1e-7);
// 都道府県
const prefs=[...new Set(fc.features.map(f=>f.properties.N03_001))];
const pfc={type:'FeatureCollection',features:prefs.map(p=>({type:'Feature',properties:{n:p,p},geometry:tc.merge(topo,obj.geometries.filter(g=>g.properties.N03_001===p))}))};
const pt=build(pfc,12000,0.15,2e-4);
const out={m:pack(mt),p:pack(pt)};
fs.writeFileSync(path.join(__dirname,'..','src','map.json'),JSON.stringify(out));
console.log('muni geoms',out.m.g.length,'arcs',out.m.arcs.length,'bytes',JSON.stringify(out.m).length,'| pref geoms',out.p.g.length,'bytes',JSON.stringify(out.p).length);
console.log(out.m.g.map(g=>g.n).slice(0,40).join(','));
