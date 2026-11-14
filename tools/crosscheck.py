# 画面固有の集計を、Excel（分析ビュー）から独立に再計算して、アプリの値と照合する
import openpyxl, json, statistics, sys
wb=openpyxl.load_workbook(sys.argv[1],data_only=True); ws=wb['分析ビュー']; it=ws.iter_rows(values_only=True); h=next(it)
V=[dict(zip(h,r)) for r in it if r[0]]; H=[r for r in V if r['保有状況']=='保有中']
A=json.load(open(sys.argv[2])); AREA=['都心5区','その他東京23区','東京周辺都市部','その他3大都市圏','3大都市圏以外の政令市','その他地方都市']
AG=['1_10年未満','2_10〜20年','3_20〜30年','4_30〜40年','5_40年以上']; SZ=['1_1,000坪未満','2_1,000〜3,000坪','3_3,000〜1万坪','4_1万坪以上']
num=lambda x:isinstance(x,(int,float))
med=lambda xs: statistics.median(xs) if xs else None
fails=[]; n=0
def eq(label,a,b,tol=1e-9):
    global n; n+=1
    if a is None and b is None: return
    if a is None or b is None or abs(a-b)>tol*max(1,abs(b)): fails.append(f'{label}: アプリ={a} Excel={b}')
K={'rpt':'月坪収入単価_円','up':'鑑定単価_万円/坪','yn':'NOI利回り_鑑定'}
for mk,col in K.items():
    for a in range(6):
        for b in range(5):
            xs=[r[col] for r in H if r['エリア区分']==AREA[a] and r['築年帯']==AG[b] and num(r[col])]
            eq(f'matrix {mk} {AREA[a]} {AG[b]} n',A['matrix'][f'{mk}{a}{b}'][0],len(xs)); eq(f'matrix {mk} {AREA[a]} {AG[b]}',A['matrix'][f'{mk}{a}{b}'][1],med(xs))
for a in range(6):
    l=[r for r in H if r['エリア区分']==AREA[a] and num(r['期末稼働率']) and num(r['賃貸可能面積_㎡'])]
    eq('occ '+AREA[a],A['occ'][str(a)],sum(r['賃貸可能面積_㎡']*r['期末稼働率'] for r in l)/sum(r['賃貸可能面積_㎡'] for r in l))
c5=[r for r in H if r['エリア区分']=='都心5区']
eq('home rent5',A['home']['rent5'],med([r['月坪収入単価_円'] for r in c5 if num(r['月坪収入単価_円'])]))
eq('home gain',A['home']['gain'],sum(r['含み損益_百万円'] for r in H if num(r['含み損益_百万円'])))
l=[r for r in c5 if num(r['期末稼働率'])]; eq('home occ5',A['home']['occ5'],sum(r['稼働面積_㎡'] for r in l)/sum(r['賃貸可能面積_㎡'] for r in l))
for ci,(cn,rp,yn,up) in A['city'].items():
    l=[r for r in H if r['市区町村']==ci]; eq('city n '+ci,cn,len(l))
    for lab,col,v in [('rpt','月坪収入単価_円',rp),('yn','NOI利回り_鑑定',yn),('up','鑑定単価_万円/坪',up)]: eq(f'city {ci} {lab}',v,med([r[col] for r in l if num(r[col])]))
for cid,o in A['corp'].items():
    l=[r for r in H if r['法人ID']==cid]; av=lambda r: r['期末鑑定評価額_百万円'] if num(r['期末鑑定評価額_百万円']) else 0; T=sum(av(r) for r in l)
    eq(cid+' old',o['old'],sum(av(r) for r in l if r['築年帯'] in AG[3:])/T)
    for i,a in enumerate(AREA): eq(f'{cid} mixA {a}',o['mixA'][i],sum(av(r) for r in l if r['エリア区分']==a)/T)
    for i,a in enumerate(AG): eq(f'{cid} mixG {a}',o['mixG'][i],sum(av(r) for r in l if r['築年帯']==a)/T)
    Ts=sum(av(r) for r in l if r['規模帯'])
    for i,a in enumerate(SZ): eq(f'{cid} mixS {a}',o['mixS'][i],sum(av(r) for r in l if r['規模帯']==a)/Ts)
    for i,col in enumerate(['外注委託費_円/㎡年','水道光熱費_円/㎡年','公租公課_円/㎡年','修繕費_円/㎡年']):
        xs=[r[col] for r in l if num(r[col])]; eq(f'{cid} cost {col}',o['cost'][i],med(xs) if len(xs)>=3 else None)
print(('NG' if fails else 'OK')+f'  独立再計算との照合: {n}項目、不一致 {len(fails)}'); [print('   -',f) for f in fails[:15]]
g=A['geo']; print(f"OK  座標: {g['n']}件中 境界の内側 {g['inside']}、境界から300m以内 {g['near']}、外れ {len(g['bad'])}", g['bad'][:10])
sys.exit(1 if fails or g['bad'] else 0)
