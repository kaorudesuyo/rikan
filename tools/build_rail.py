# 使い方: python3 tools/build_rail.py <station_database の out/main ディレクトリ（station.json・line.json・polyline/）>   → src/rail.json
# 駅と路線は Seo-4d696b75/station_database（CC BY 4.0）。路線の形状は国土数値情報（鉄道）を加工したもの。
# 物件の位置は町丁目の代表点なので、「最寄り駅」は直線距離による目安（1km以内に駅がなければ割り当てない）。
import sys, os, json, math, urllib.request
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SRC=sys.argv[1]
# 位置は、アプリが実際に使う座標（同じ町丁目の物件を散らした後の値）を src/data.json から読む
D=json.load(open(os.path.join(ROOT,'src','data.json')))
props=[dict(zip(D['keys'],r)) for r in D['rows']]+[dict(zip(D['dkeys'],r)) for r in D['drows']]
ST=[s for s in json.load(open(os.path.join(SRC,'station.json'))) if not s.get('closed')]
LN={l['code']:l for l in json.load(open(os.path.join(SRC,'line.json'))) if not l.get('closed')}
def dist(a,b,c,d):
    kx=111320*math.cos(math.radians((a+c)/2)); return math.hypot((b-d)*kx,(a-c)*110940)
# 1) 物件ごとの最寄り駅（1km以内）
grid={}
for i,s in enumerate(ST): grid.setdefault((int(s['lat']*50),int(s['lng']*50)),[]).append(i)
near={}; used=set()
for p in props:
    gy,gx=int(p['lat']*50),int(p['lng']*50); best=None
    for dy in(-1,0,1):
        for dx in(-1,0,1):
            for i in grid.get((gy+dy,gx+dx),[]):
                m=dist(p['lat'],p['lng'],ST[i]['lat'],ST[i]['lng'])
                if best is None or m<best[1]: best=(i,m)
    if best and best[1]<=1000: near[p['id']]=best; used.add(best[0])
# 2) 地図に出す駅：物件から1.2km以内の駅（割り当てのない駅も、位置の目印として出す）
show=set(used)
for p in props:
    gy,gx=int(p['lat']*50),int(p['lng']*50)
    for dy in(-1,0,1):
        for dx in(-1,0,1):
            for i in grid.get((gy+dy,gx+dx),[]):
                if dist(p['lat'],p['lng'],ST[i]['lat'],ST[i]['lng'])<=1200: show.add(i)
sidx={i:k for k,i in enumerate(sorted(show))}
# 3) 路線：物件の最寄り駅を通る路線だけを描く（新幹線は駅の集中を見る目的に合わないため除く）
lines=sorted({c for i in used for c in ST[i]['lines'] if c in LN and '新幹線' not in LN[c]['name']})
lidx={c:k for k,c in enumerate(lines)}
def simplify(pts,tol):
    if len(pts)<3: return pts
    keep=[False]*len(pts); keep[0]=keep[-1]=True; stack=[(0,len(pts)-1)]
    while stack:
        a,b=stack.pop(); ax,ay=pts[a]; bx,by=pts[b]; dx,dy=bx-ax,by-ay; L=dx*dx+dy*dy; md=0; mi=-1
        for i in range(a+1,b):
            px,py=pts[i]; t=((px-ax)*dx+(py-ay)*dy)/L if L else 0; t=max(0,min(1,t)); d=math.hypot(px-ax-t*dx,py-ay-t*dy)
            if d>md: md=d; mi=i
        if md>tol: keep[mi]=True; stack+= [(a,mi),(mi,b)]
    return [p for p,k in zip(pts,keep) if k]
cells={(int(p['lat']*8),int(p['lng']*8)) for p in props}       # 約14km四方の格子：物件の周辺だけ形状を残す
nearcell=lambda lat,lng: any((int(lat*8)+dy,int(lng*8)+dx) in cells for dy in(-1,0,1) for dx in(-1,0,1))
Q=10000; out_lines=[]
for c in lines:
    f=os.path.join(SRC,'polyline',f'{c}.json')
    if not os.path.exists(f):
        os.makedirs(os.path.dirname(f),exist_ok=True)
        try: urllib.request.urlretrieve(f'https://raw.githubusercontent.com/Seo-4d696b75/station_database/main/out/main/polyline/{c}.json',f)
        except Exception as e: print('  形状なし',c,LN[c]['name'],e); out_lines.append([LN[c]['name'],LN[c].get('color') or '#8a8f98',[]]); continue
    segs=[]
    for ft in json.load(open(f))['features']:
        run=[]
        for lng,lat in ft['geometry']['coordinates']:
            if nearcell(lat,lng): run.append((lng,lat))
            else:
                if len(run)>1: segs.append(run)
                run=[]
        if len(run)>1: segs.append(run)
    enc=[]
    for run in segs:
        pts=simplify(run,0.00012); q=[(round(x*Q),round(y*Q)) for x,y in pts]; flat=[q[0][0],q[0][1]]
        for (x0,y0),(x1,y1) in zip(q,q[1:]):
            if (x1,y1)!=(x0,y0): flat+= [x1-x0,y1-y0]
        if len(flat)>2: enc.append(flat)
    col=LN[c].get('color') or '#8a8f98'
    assert isinstance(col,str) and len(col)==7 and col[0]=='#' and all(ch in '0123456789abcdefABCDEF' for ch in col[1:]), col
    out_lines.append([LN[c]['name'],col,enc])
stations=[[ST[i]['name'],round(ST[i]['lat'],5),round(ST[i]['lng'],5),[lidx[c] for c in ST[i]['lines'] if c in lidx]] for i in sorted(show)]
pm={pid:[sidx[i],int(round(m/10)*10)] for pid,(i,m) in near.items()}
out=dict(src='Seo-4d696b75/station_database (CC BY 4.0)',q=Q,st=stations,ln=out_lines,pm=pm)
s=json.dumps(out,ensure_ascii=False,separators=(',',':')); open(os.path.join(ROOT,'src','rail.json'),'w',encoding='utf-8').write(s)
print('rail.json',len(s.encode()),'bytes | 駅',len(stations),'（最寄りに使う駅',len(used),'）| 路線',len(lines),'| 最寄り駅あり',len(pm),'/',len(props))
import collections
c=collections.Counter(ST[i]['name'] for i,_ in near.values()); print(c.most_common(12))
