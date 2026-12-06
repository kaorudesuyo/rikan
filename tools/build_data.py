# 使い方: python3 tools/build_data.py <DBのxlsx> <GRESB評価シートを持つDBのxlsx>   → src/data.json, tests/expected.json
import sys, os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); WORK=os.path.join(ROOT,'work'); os.makedirs(WORK,exist_ok=True)
# geo.json（DB v3.2 + 座標）→ src/data.json（列指向の圧縮形式）と tests/expected.json（DBの数式結果）
import json, math, collections, openpyxl, re
D=json.load(open(os.path.join(WORK,'geo.json')))
P=D['props']
# 同一座標の物件を、町丁目代表点の周囲に決定的な螺旋で散らす（約45m間隔）
grp=collections.defaultdict(list)
for o in P: grp[(o['lat'],o['lng'])].append(o)
for (lat,lng),g in grp.items():
    if len(g)==1: continue
    g.sort(key=lambda o:o['id'])
    for i,o in enumerate(g):
        if i==0: continue
        r=45*math.sqrt(i); th=i*2.399963
        o['lat']=lat+(r*math.sin(th))/111000; o['lng']=lng+(r*math.cos(th))/(111000*math.cos(math.radians(lat)))
# 決算期は法人ごとに1つであることを確認
per=collections.defaultdict(set)
for o in P:
    if o.get('per'): per[o['c']].add((o['per'],o['mo']))
assert all(len(v)==1 for v in per.values()), per
cper={c['id']:c['per'] for c in D['corps']}
for c,v in per.items(): assert list(v)[0]==(cper[c],6),(c,v)
def dic(key):
    vals=[]; ix={}
    for o in P:
        v=o.get(key)
        if v is None: continue
        if v not in ix: ix[v]=len(vals); vals.append(v)
        o[key]=ix[v]
    return vals
dicts={k:dic(k) for k in ['pf','ci','ward','own','nr','pm','pmg']}
# 認証名称の辞書（収録件数の多い順）
_cnt=collections.Counter(c[1] for o in P for c in o['ce'])
CN=[k for k,_ in sorted(_cnt.items(), key=lambda x:(-x[1],x[0]))]
for o in P:
    for c in o['ce']: assert c[1].startswith(c[0]), c   # 名称は必ず種別名で始まる（種別は名称から復元できる）
    o['ce']=[[CN.index(c[1]),c[2],c[3],c[4],c[5],c[6]] for c in o['ce']] or None
    o['lat']=round(o['lat'],5); o['lng']=round(o['lng'],5)
    o['c']=[c['id'] for c in D['corps']].index(o['c'])
dicts['cn']=CN
KEYS=['id','c','n','st','pf','ci','ward','ad','ar','rg','own','sh','site','gfa','nla','fl','bf','by','aq','age','ap','bk','av','occ','tn','pml',
      'lv','ann','nr','lowp','rev','rent','orev','exp','x_out','x_ut','x_tx','x_in','x_rp','dep','x_ot','cap','noi','ce','pm','pmg','pms','cau','lat','lng','gq']
rows=[[o.get(k) for k in KEYS] for o in P]
for r in rows:
    while r and r[-1] is None: r.pop()
SHORT={'NBF':'日本ビルファンド','JRE':'ジャパンリアルエステイト','GOR':'グローバル・ワン','DOI':'大和証券オフィス','ICG':'いちごオフィス','JEI':'ジャパンエクセレント','MHR':'森ヒルズ','JPR':'日本プライムリアルティ','TRE':'東急リアル・エステート','HLC':'ヒューリック','NUD':'NTT都市開発','HFR':'平和不動産','SHR':'積水ハウス','MTR':'森トラスト','SKR':'サンケイリアルエステート','KDX':'KDX不動産','CTR':'セントラル','ORI':'Oneリート','NRT':'日本リート','API':'アクティビア','MRI':'みらい','OJR':'オリックス不動産','TSR':'トーセイ','SAR':'スターアジア','UUR':'ユナイテッド・アーバン','NMF':'野村不動産マスター','MRR':'MIRARTH不動産','HHR':'阪急阪神'}
assert set(SHORT)=={c['id'] for c in D['corps']}
# デベロッパー保有物件：同じ町丁目のREIT物件と重ならないよう、角度をずらした螺旋で散らす
DP=D['dprops']; DEVID=[d['id'] for d in D['devs']]
dg=collections.defaultdict(list)
for o in DP: dg[(o['lat'],o['lng'])].append(o)
for (lat,lng),g in dg.items():
    g.sort(key=lambda o:o['id']); base=1 if (lat,lng) in grp else 0
    for i,o in enumerate(g):
        j=i+base
        if j==0: continue
        r=45*math.sqrt(j+0.5); th=j*2.399963+1.0472
        o['lat']=lat+(r*math.sin(th))/111000; o['lng']=lng+(r*math.cos(th))/(111000*math.cos(math.radians(lat)))
def ddic(key):
    vals=[]; ix={}
    for o in DP:
        v=o.get(key)
        if v is None: continue
        if v not in ix: ix[v]=len(vals); vals.append(v)
        o[key]=ix[v]
    return vals
ddicts={k:ddic(k) for k in ['pf','ci','ward','own','use','basis','hold']}
for o in DP:
    o['lat']=round(o['lat'],5); o['lng']=round(o['lng'],5); o['d']=DEVID.index(o['d']); o['same']=o['same'] or None
DKEYS=['id','d','n','pf','ci','ward','ad','ar','rg','own','site','gfa','fl','bf','by','yr','age','bk','bkb','bkl','bko','use','basis','gfa_all','site_all','hold','chk','same','lat','lng','gq']
drows=[[o.get(k) for k in DKEYS] for o in DP]
DSHORT={'MFR':'三井不動産','MEC':'三菱地所','TTK':'東京建物','TFH':'東急不動産HD','NRE':'野村不動産HD','HUL':'ヒューリック','MOR':'森ビル'}
assert set(DSHORT)==set(DEVID)
devs=[[d['id'],d['n'],DSHORT[d['id']],d['code'],d['reit'],d['per'],d['end'],d['fbk'],d['fmv']] for d in D['devs']]
VER=(re.search(r'v(\d+\.\d+)',os.path.basename(sys.argv[1])) or [None,'3.10'])[1]
out=dict(ver='v'+VER,base=D['base'],areas=D['areas'],corps=[[c['id'],c['code'],c['n'],c['ty'],c['sp'],c['per'],c['end'],c['lv'],SHORT[c['id']]] for c in D['corps']],
         keys=KEYS,rows=rows,dicts=dicts,devs=devs,dkeys=DKEYS,drows=drows,ddicts=ddicts)
# ───────── GRESB評価（投資法人×評価年）
# GRESB評価シートは v3.2 系のDBに追加されている。物件・法人のシートが本体のDBと全セル一致することを確かめたうえで、GRESB評価シートだけを取り込む
if len(sys.argv)<3: sys.exit('GRESB評価シートを持つDBを第2引数に指定してください')
import datetime
wa=openpyxl.load_workbook(sys.argv[1],data_only=True); wg=openpyxl.load_workbook(sys.argv[2],data_only=True)
def same(x,y): return x==y or (isinstance(x,(int,float)) and isinstance(y,(int,float)) and abs(x-y)<=1e-9*max(1,abs(y))) or (x in (None,'') and y in (None,''))
ncell=0
for name in ['法人マスタ','物件マスタ','物件収支','法人一括収支','環境認証','PM会社','分析ビュー','法人サマリー']:
    a,b=wa[name],wg[name]; assert a.max_row==b.max_row and a.max_column==b.max_column,(name,a.dimensions,b.dimensions)
    skip={c.column for c in b[1] if c.value=='GRESB星数'}       # この列だけは GRESB評価シートを参照する数式に復旧されている
    for ra,rb in zip(a.iter_rows(),b.iter_rows()):
        for ca,cb in zip(ra,rb):
            if ca.column in skip and ca.row>1: continue
            ncell+=1; assert same(ca.value,cb.value),(name,ca.coordinate,ca.value,cb.value)
print('GRESB入りDBと本体DBの物件・法人シートが一致:',ncell,'セル')
it=wg['GRESB評価'].iter_rows(values_only=True); gh=next(it); GR=[dict(zip(gh,r)) for r in it if r[0]]
CID=[c['id'] for c in D['corps']]
HOSTS={'assets.minkabu.jp','f.irbank.net','starasia-reit.com','tokyu-reit.co.jp','tosei-reit.co.jp','uur-sustainability.com','www.activia-reit.co.jp','www.excellent-reit.co.jp','www.heiwa-re.co.jp','www.hulic-reit.co.jp','www.ichigo-office.co.jp','www.mori-hills-reit.co.jp','www.nbf-m.com','www.nre-mf.co.jp','www.tokyu-reit.co.jp'}
URLRX=re.compile(r"https://([a-z0-9.-]+)/[A-Za-z0-9._~:/?#\[\]@!$&()*+,;=%-]*")
BAD=re.compile(r'[<>\x00-\x1f\x7f\u2028\u2029]|javascript:',re.I)
GST=['確認済（適時開示）','確認済（公式サイト・公式資料）','確認済（評価年の明記なし）','一部のみ（翌年の公式記載から）','未確認（公表資料なし）']
GKD=['適時開示','公式サイト','決算説明資料','ESGレポート']
years=sorted({r['評価年'] for r in GR},reverse=True); assert years==[2026,2025],years
assert {(r['法人ID'],r['評価年']) for r in GR}=={(c,y) for c in CID for y in years} and len(GR)==len(CID)*2
grow=[]
for r in sorted(GR,key=lambda r:(CID.index(r['法人ID']),-r['評価年'])):
    s_=r['GRESBレーティング_星数']; assert s_ is None or s_ in (1,2,3,4,5),r
    assert r['グリーンスター'] in (None,'取得') and r['GRESB開示評価'] in (None,'A','B','C','D','E'),r
    for k in ('グリーンスター_連続年数','開示評価_連続年数'): assert r[k] is None or (isinstance(r[k],int) and 1<=r[k]<=30),r
    assert all(r[k] is None for k in ('GRESBスコア_総合','GRESBスコア_MC','GRESBスコア_PC')),'スコアが入力された場合は画面の文言（公表資料に記載なし）を見直すこと'
    u=r['出典URL']
    if u is not None:
        m=URLRX.fullmatch(u); assert m and m.group(1) in HOSTS and len(u)<=200,('許可していない出典URL',u)
    for k in ('レーティング_連続記載','表彰・特記事項','出典資料名'):
        assert r[k] is None or (isinstance(r[k],str) and not BAD.search(r[k]) and len(r[k])<=90),(k,r[k])
    d=r['出典公表日']; assert d is None or isinstance(d,datetime.datetime)
    if r['確認ステータス']==GST[4]: assert s_ is None and r['グリーンスター'] is None and u is None
    row=[CID.index(r['法人ID']),r['評価年'],s_,r['レーティング_連続記載'],1 if r['グリーンスター'] else None,r['グリーンスター_連続年数'],r['GRESB開示評価'],r['開示評価_連続年数'],r['表彰・特記事項'],
         GST.index(r['確認ステータス']),None if r['出典区分'] is None else GKD.index(r['出典区分']),r['出典資料名'],d.strftime('%Y-%m-%d') if d else None,u]
    while row[-1] is None: row.pop()
    grow.append(row)
asof=re.search(r'GRESB（(\d{4})年(\d{1,2})月(\d{1,2})日）',wg['README']['B60'].value); assert asof
out['gresb']=dict(year=years[0],prev=years[1],asof='%s-%02d-%02d'%(asof.group(1),int(asof.group(2)),int(asof.group(3))),st=GST,kd=GKD,
                  keys=['c','y','s','sk','gs','gn','d','dn','aw','st','kd','doc','dt','url'],rows=grow)
s=json.dumps(out,ensure_ascii=False,separators=(',',':'))
open(os.path.join(ROOT,'src','data.json'),'w',encoding='utf-8').write(s)
print('data.json',len(s.encode()),'bytes')
# 期待値（DBの数式結果）
wb=openpyxl.load_workbook(sys.argv[1],data_only=True)
def rws(name):
    ws=wb[name]; it=ws.iter_rows(values_only=True); h=next(it); return [dict(zip(h,r)) for r in it if r[0] is not None]
def rws2(w,name):
    ws=w[name]; it=ws.iter_rows(values_only=True); h=next(it); return [dict(zip(h,r)) for r in it if r[0] is not None]
V=rws('分析ビュー'); S=rws('法人サマリー')
num=lambda x: x if isinstance(x,(int,float)) else None
vk=['含み損益率','対取得価格騰落率','鑑定単価_万円/坪','年換算収入_百万円','年換算NOI_百万円','粗利回り_鑑定','NOI利回り_鑑定','NCF利回り_鑑定','NOI利回り_取得価格','NOIマージン','経費率_償却込','CAPEX対NOI','月坪収入単価_円','外注委託費_円/㎡年','水道光熱費_円/㎡年','公租公課_円/㎡年','修繕費_円/㎡年','認証数','DBJ星数','BELS星数']
exp=dict(view={r['物件ID']:[num(r[k]) for k in vk]+[r['規模帯'],r['築年帯'],r['CASBEEランク'],r['ZEB認証']] for r in V},
         summ={r['法人ID']:[num(v) for k,v in r.items() if k not in('法人ID','投資法人名','収録決算期')] for r in S},
         readme=dict(corps=28,held=967,av=9.774342,gross=843,a=750,cert=659))
exp['dev']={d['id']:[d['x_n'],d['x_gfa'],d['x_bk'],d['x_c5'],d['x_ug']] for d in D['devs']}
exp['dprop']={o['id']:[o['age'],o['x_ppm']] for o in DP}
# GRESB：DBの数式結果（法人サマリー・分析ビューの「GRESB星数」＝最新評価年の星数、GRESB評価シートの「星数_前年差」）
gS={r['法人ID']:num(r['GRESB星数']) for r in rws2(wg,'法人サマリー') if r['法人ID']!='全体'}
gV={r['物件ID']:num(r['GRESB星数']) for r in rws2(wg,'分析ビュー')}
gD={r['法人ID']:num(r['星数_前年差']) for r in GR if r['評価年']==years[0]}
exp['gresb']=dict(summ=gS,view=gV,diff=gD,n=len(GR))
json.dump(exp,open(os.path.join(ROOT,'tests','expected.json'),'w'),ensure_ascii=False)
