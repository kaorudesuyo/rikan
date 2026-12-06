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
# 系列画面：デベロッパーマスタ／物件マスタから独立に再計算
if 'デベロッパー物件マスタ' in wb.sheetnames:
    ws2=wb['デベロッパー物件マスタ']; it2=ws2.iter_rows(values_only=True); h2=next(it2); DV=[dict(zip(h2,r)) for r in it2 if r[0]]
    ws3=wb['物件マスタ']; it3=ws3.iter_rows(values_only=True); h3=next(it3); PM={r[0]:dict(zip(h3,r)) for r in it3 if r[0]}
    def summ(rows, age, fl, bk, area, ageband):
        n=len(rows); ages=[age(r) for r in rows if num(age(r))]; fls=[fl(r) for r in rows if num(fl(r))]; bks=[bk(r) for r in rows if num(bk(r))]
        fb=lambda v: 0 if v<10 else 1 if v<20 else 2 if v<30 else 3
        ab=lambda v: 0 if v<10 else 1 if v<20 else 2 if v<30 else 3 if v<40 else 4
        o=[n,sum(bks),med(bks),sum(1 for r in rows if area(r)=='都心5区')/n,med(ages),sum(1 for a in ages if a>=30)/len(ages),med(fls),sum(1 for f in fls if f>=20)/len(fls)]
        o+=[sum(1 for r in rows if area(r)==a)/n for a in AREA]; o+=[sum(1 for a in ages if ab(a)==i)/len(ages) for i in range(5)]; o+=[sum(1 for f in fls if fb(f)==i)/len(fls) for i in range(4)]
        return o
    for did,g in A['group'].items():
        dv=[r for r in DV if r['デベロッパーID']==did]; rv=[r for r in H if r['法人ID']==g['reit']]
        for lab,mine,ref in [('dev',g['dev'],summ(dv,lambda r:r['築年数'],lambda r:r['地上階数'],lambda r:r['期末帳簿価額_百万円'],lambda r:r['エリア区分'],None)),
                             ('reit',g['re'],summ(rv,lambda r:r['築年数_年'],lambda r:PM[r['物件ID']]['地上階数'],lambda r:PM[r['物件ID']]['期末帳簿価額_百万円'],lambda r:r['エリア区分'],None))]:
            for i,(x,y) in enumerate(zip(mine,ref)): eq(f'group {did} {lab} #{i}',x,y)
# GRESB：GRESB評価シート（第3引数のDB）の入力値から数え直す
if len(sys.argv)>3:
    wg=openpyxl.load_workbook(sys.argv[3],data_only=True); itg=wg['GRESB評価'].iter_rows(values_only=True); hg=next(itg); GR=[dict(zip(hg,r)) for r in itg if r[0]]
    g=A['gresb']; Y=max(r['評価年'] for r in GR); cur={r['法人ID']:r for r in GR if r['評価年']==Y}; prv={r['法人ID']:r for r in GR if r['評価年']==Y-1}
    eq('gresb year',g['year'],Y); eq('gresb 法人数',len(g['per']),len(cur))
    for i,st in enumerate([5,4,3,2,1]): eq(f'gresb {st}スターの銘柄数',g['tiers'][i],sum(1 for r in cur.values() if r['GRESBレーティング_星数']==st))
    eq('gresb 未確認',g['unk'],sum(1 for r in cur.values() if r['GRESBレーティング_星数'] is None)); eq('gresb グリーンスター',g['gs'],sum(1 for r in cur.values() if r['グリーンスター']=='取得'))
    eq('gresb 開示評価A',g['discA'],sum(1 for r in cur.values() if r['GRESB開示評価']=='A'))
    df={k:(cur[k]['GRESBレーティング_星数']-prv[k]['GRESBレーティング_星数']) for k in cur if num(cur[k]['GRESBレーティング_星数']) and num(prv[k]['GRESBレーティング_星数'])}
    n+=3
    if sorted(g['up'])!=sorted(k for k,v in df.items() if v>0): fails.append('gresb 上がった銘柄')
    if sorted(g['dn'])!=sorted(k for k,v in df.items() if v<0): fails.append('gresb 下がった銘柄')
    if g['same']!=sum(1 for v in df.values() if v==0): fails.append('gresb 変わらない銘柄数')
    for k,(s_,gn,d,dn,ps,dt) in g['per'].items():
        r=cur[k]; n+=6
        if s_!=r['GRESBレーティング_星数'] or gn!=r['グリーンスター_連続年数'] or d!=r['GRESB開示評価'] or dn!=r['開示評価_連続年数'] or ps!=prv[k]['GRESBレーティング_星数'] or dt!=(r['出典公表日'].strftime('%Y-%m-%d') if r['出典公表日'] else None): fails.append(f'gresb {k}: アプリ={[s_,gn,d,dn,ps,dt]}')
else: fails.append('GRESB評価シートを持つDBを第3引数に指定してください')
print(('NG' if fails else 'OK')+f'  独立再計算との照合: {n}項目、不一致 {len(fails)}'); [print('   -',f) for f in fails[:15]]
g=A['geo']; print(f"OK  座標: {g['n']}件中 境界の内側 {g['inside']}、境界から300m以内 {g['near']}、外れ {len(g['bad'])}", g['bad'][:10])
sys.exit(1 if fails or g['bad'] else 0)
