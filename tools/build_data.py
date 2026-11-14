# 使い方: python3 tools/build_data.py <DBのxlsx>   → src/data.json, tests/expected.json
import sys, os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); WORK=os.path.join(ROOT,'work'); os.makedirs(WORK,exist_ok=True)
# geo.json（DB v3.2 + 座標）→ src/data.json（列指向の圧縮形式）と tests/expected.json（DBの数式結果）
import json, math, collections, openpyxl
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
out=dict(ver='v3.2',base=D['base'],areas=D['areas'],corps=[[c['id'],c['code'],c['n'],c['ty'],c['sp'],c['per'],c['end'],c['lv'],SHORT[c['id']]] for c in D['corps']],
         keys=KEYS,rows=rows,dicts=dicts)
s=json.dumps(out,ensure_ascii=False,separators=(',',':'))
open(os.path.join(ROOT,'src','data.json'),'w',encoding='utf-8').write(s)
print('data.json',len(s.encode()),'bytes')
# 期待値（DBの数式結果）
wb=openpyxl.load_workbook(sys.argv[1],data_only=True)
def rws(name):
    ws=wb[name]; it=ws.iter_rows(values_only=True); h=next(it); return [dict(zip(h,r)) for r in it if r[0] is not None]
V=rws('分析ビュー'); S=rws('法人サマリー')
num=lambda x: x if isinstance(x,(int,float)) else None
vk=['含み損益率','対取得価格騰落率','鑑定単価_万円/坪','年換算収入_百万円','年換算NOI_百万円','粗利回り_鑑定','NOI利回り_鑑定','NCF利回り_鑑定','NOI利回り_取得価格','NOIマージン','経費率_償却込','CAPEX対NOI','月坪収入単価_円','外注委託費_円/㎡年','水道光熱費_円/㎡年','公租公課_円/㎡年','修繕費_円/㎡年','認証数','DBJ星数','BELS星数']
exp=dict(view={r['物件ID']:[num(r[k]) for k in vk]+[r['規模帯'],r['築年帯'],r['CASBEEランク'],r['ZEB認証']] for r in V},
         summ={r['法人ID']:[num(v) for k,v in r.items() if k not in('法人ID','投資法人名','収録決算期')] for r in S},
         readme=dict(corps=28,held=967,av=9.774342,gross=843,a=750,cert=659))
json.dump(exp,open(os.path.join(ROOT,'tests','expected.json'),'w'),ensure_ascii=False)
