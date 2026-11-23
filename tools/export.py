# 使い方: python3 tools/export.py <DBのxlsx>   → work/raw.json
import sys, os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); WORK=os.path.join(ROOT,'work'); os.makedirs(WORK,exist_ok=True)
# DB v3.2 → アプリ用JSON。分析ビューの数式を独自に再計算し、シートのキャッシュ値と突合する
import openpyxl, json, datetime, collections, math, sys
wb = openpyxl.load_workbook(sys.argv[1], data_only=True)
def rows(name):
    ws=wb[name]; it=ws.iter_rows(values_only=True); h=next(it)
    return [dict(zip(h,r)) for r in it if r[0] is not None]
M=rows('物件マスタ'); F=rows('物件収支'); V={r['物件ID']:r for r in rows('分析ビュー')}
C=rows('環境認証'); P=rows('PM会社'); CM=rows('法人マスタ'); S=rows('法人サマリー'); LB=rows('法人一括収支')
BASE=datetime.datetime(1899,12,30)+datetime.timedelta(days=46241)
print('基準日',BASE.date())
assert len(set(r['物件ID'] for r in M))==len(M)
Fd={}
for r in F:
    assert r['物件ID'] not in Fd, r['物件ID']
    Fd[r['物件ID']]=r
Pd={r['物件ID']:r for r in P}; assert len(Pd)==len(P)
Cd=collections.defaultdict(list)
for r in C: Cd[r['物件ID']].append(r)
print('認証種別',collections.Counter(r['認証種別'] for r in C), collections.Counter((r['認証種別'],r['ランク']) for r in C))
print('ZEB区分',collections.Counter(r['ZEB区分'] for r in C),'対象区分',collections.Counter(r['対象区分'] for r in C))
print('PM判定',collections.Counter(r['スポンサー系判定'] for r in P))
AREA=['都心5区','その他東京23区','東京周辺都市部','その他3大都市圏','3大都市圏以外の政令市','その他地方都市']
ST={'保有中':0,'期中譲渡済':1,'期後取得':2}
num=lambda x: x if isinstance(x,(int,float)) and not isinstance(x,bool) else None
def div(a,b): return a/b if (a is not None and b not in (None,0)) else None
mism=collections.Counter(); out=[]
def chk(pid,key,mine,sheet,tol=1e-9):
    if mine is None and sheet is None: return
    if mine is None or sheet is None or not isinstance(sheet,(int,float)) or abs(mine-sheet)>tol*max(1,abs(sheet)):
        mism[key]+=1
        if mism[key]<=3: print('  MISMATCH',pid,key,mine,sheet)
for m in M:
    pid=m['物件ID']; f=Fd.get(pid); v=V[pid]
    nla=num(m['賃貸可能面積_㎡']); tsubo=nla*0.3025 if nla else None
    av=num(m['期末鑑定評価額_百万円']); bk=num(m['期末帳簿価額_百万円']); ap=num(m['取得価格_百万円'])
    built=m['竣工年月']; age=v['築年数_年'] if isinstance(v['築年数_年'],(int,float)) else None
    chk(pid,'築年数',age,v['築年数_年'],1e-6)
    ugl=av-bk if (av is not None and bk is not None) else None
    ugr=div(av,bk); ugr=ugr-1 if ugr is not None else None
    chk(pid,'含み損益率',ugr,v['含み損益率'])
    chg=div(av,ap); chg=chg-1 if chg is not None else None
    chk(pid,'対取得',chg,v['対取得価格騰落率'])
    up=div(av*100 if av is not None else None,tsubo); chk(pid,'鑑定単価',up,v['鑑定単価_万円/坪'])
    occ=num(m['期末稼働率'])
    o=dict(id=pid,c=m['法人ID'],n=m['物件名'],st=ST[m['保有状況']],pf=m['都道府県'],ci=m['市区町村'],ad=m['住所詳細'],
           ar=AREA.index(m['エリア区分']),rg=0 if m['エリア大区分']=='東京圏' else 1,own=m['所有形態'],sh=num(m['持分割合']),
           site=num(m['敷地面積_㎡']),gfa=num(m['延床面積_㎡']),nla=nla,fl=num(m['地上階数']),bf=num(m['地下階数']),
           by=built.strftime('%Y-%m') if built else None, aq=m['取得年月'].strftime('%Y-%m') if m['取得年月'] else None,
           age=age,ap=ap,bk=bk,av=av,occ=occ,tn=num(m['テナント数']),pml=num(m['PML']))
    assert m['エリア区分']==v['エリア区分'] and m['法人ID']==v['法人ID']
    if f:
        mo=f['期間月数']; ann=f['年換算可否']=='可'
        rev=num(f['賃貸事業収入_千円']); exp=num(f['賃貸事業費用_千円']); dep=num(f['減価償却費_千円'])
        noi=num(f['NOI_千円']); cap=num(f['資本的支出_千円']); ncf=num(f['NCF_千円'])
        # NOIの独自計算
        if rev is not None and exp is not None and dep is not None: noi2=rev-exp+dep
        elif num(f['開示NOI_千円']) is not None: noi2=num(f['開示NOI_千円'])
        else: noi2=None
        chk(pid,'NOI',noi2,noi,1e-9)
        ncf2 = noi-cap if (noi is not None and cap is not None) else None
        chk(pid,'NCF',ncf2,ncf)
        arev = rev*12/mo/1000 if (ann and rev is not None) else None
        anoi = noi*12/mo/1000 if (ann and noi is not None) else None
        ancf = ncf*12/mo/1000 if (ann and ncf is not None) else None
        chk(pid,'年換算収入',arev,v['年換算収入_百万円']); chk(pid,'年換算NOI',anoi,v['年換算NOI_百万円']); chk(pid,'年換算NCF',ancf,v['年換算NCF_百万円'])
        yg=div(arev,av); yn=div(anoi,av); yc=div(ancf,av); yna=div(anoi,ap)
        chk(pid,'粗利回り',yg,v['粗利回り_鑑定']); chk(pid,'NOI利回り',yn,v['NOI利回り_鑑定']); chk(pid,'NCF利回り',yc,v['NCF利回り_鑑定']); chk(pid,'NOI利回り取得',yna,v['NOI利回り_取得価格'])
        mg=div(noi,rev) if rev else None; chk(pid,'NOIマージン',mg,v['NOIマージン'])
        er=div(exp,rev) if rev else None; chk(pid,'経費率',er,v['経費率_償却込'])
        cx=div(cap,noi); chk(pid,'CAPEX対NOI',cx,v['CAPEX対NOI'])
        rpt = rev/mo/tsubo*1000 if (ann and rev is not None and tsubo) else None
        chk(pid,'月坪',rpt,v['月坪収入単価_円'])
        def per(k,zero_blank=False):
            x=num(f[k])
            if x is None or not ann or not nla: return None
            if zero_blank and x==0: return None
            return x*1000*12/mo/nla
        c_out=per('外注委託費_千円'); c_ut=per('水道光熱費_千円',True); c_tx=per('公租公課_千円'); c_rp=per('修繕費_千円')
        chk(pid,'外注',c_out,v['外注委託費_円/㎡年']); chk(pid,'水光',c_ut,v['水道光熱費_円/㎡年']); chk(pid,'公租',c_tx,v['公租公課_円/㎡年']); chk(pid,'修繕',c_rp,v['修繕費_円/㎡年'])
        o.update(per=f['決算期'],mo=mo,lv=f['開示レベル'][0],ann=1 if ann else 0,nr=f['年換算不可理由'],lowp=1 if f['低精度フラグ'] else 0,
                 rev=rev,rent=num(f['うち賃料共益費_千円']),orev=num(f['うちその他収入_千円']),exp=exp,
                 x_out=num(f['外注委託費_千円']),x_ut=num(f['水道光熱費_千円']),x_tx=num(f['公租公課_千円']),x_in=num(f['損害保険料_千円']),
                 x_rp=num(f['修繕費_千円']),dep=dep,x_ot=num(f['その他費用_千円']),cap=cap,noi=noi,ncf=ncf,
                 arev=arev,anoi=anoi,ancf=ancf,yg=yg,yn=yn,yc=yc,yna=yna,mg=mg,er=er,cx=cx,rpt=rpt,
                 c_out=c_out,c_ut=c_ut,c_tx=c_tx,c_rp=c_rp)
        assert f['開示レベル']==v['開示レベル']
    else:
        assert v['開示レベル'] is None
    o.update(ugl=ugl,ugr=ugr,chg=chg,up=up)
    # 認証
    cs=Cd.get(pid,[]); 
    chk(pid,'認証数',len(cs),v['認証数'])
    RK={'S':5,'A':4,'B+':3,'B-':2,'C':1}
    cas=[c for c in cs if c['認証種別']=='CASBEE' and c['ランク']]
    casb=max(cas,key=lambda c:c['ランク数値'])['ランク'] if cas else None
    if casb!=v['CASBEEランク']: mism['CASBEE']+=1; print(' MIS CASBEE',pid,casb,v['CASBEEランク'])
    dbj=max([c['ランク数値'] for c in cs if c['認証種別']=='DBJ' and c['ランク数値']],default=None); chk(pid,'DBJ',dbj,v['DBJ星数'])
    bels=max([c['ランク数値'] for c in cs if c['認証種別']=='BELS' and c['ランク数値']],default=None); chk(pid,'BELS',bels,v['BELS星数'])
    zeb=[c['ZEB区分'] for c in cs if c['ZEB区分']]
    if (('有' if zeb else None)!=v['ZEB認証']): mism['ZEB']+=1
    o['ce']=[[c['認証種別'],c['認証名称'],c['ランク'],c['ランク数値'],c['ZEB区分'],c['対象区分'],c['取得年']] for c in cs]
    p=Pd.get(pid)
    if p:
        o.update(pm=p['PM会社_名寄せ'],pmg=p['PM会社系列'],pms={'スポンサー系':'S','第三者':'T','非開示':'N'}[p['スポンサー系判定']])
        assert p['PM会社_名寄せ']==v['PM会社'] and p['スポンサー系判定']==v['PMスポンサー系判定'],pid
    else: assert v['PM会社'] is None
    note=m['備考'] or ''
    if '【比較注意' in note:
        i=note.index('【比較注意'); seg=note[i:].split(' ／ ')[0]; o['cau']=seg
    out.append(o)
print('不一致',dict(mism))
# 法人
corps=[]
for r in CM:
    corps.append(dict(id=r['法人ID'],code=r['証券コード'],n=r['投資法人名'],ty=r['運用タイプ'],sp=r['主要スポンサー'],per=r['収録決算期'],
                      end=r['収録期末日'].strftime('%Y-%m-%d'),lv=r['物件別収支の主な開示水準']))
summ={r['法人ID']:{k:r[k] for k in r if k not in('法人ID','投資法人名')} for r in S}
lump=[{k:(v.strftime('%Y-%m-%d') if isinstance(v,datetime.datetime) else v) for k,v in r.items() if k not in('出典','備考')} for r in LB]
# デベロッパー（スポンサー）が自社で保有するオフィス（v3.3〜）。物件別の時価・稼働率・収支は開示がない
DM=rows('デベロッパーマスタ'); DP=rows('デベロッパー物件マスタ')
devs=[dict(id=r['デベロッパーID'],n=r['会社名'],code=r['証券コード'],reit=r['関連J-REIT'],per=r['収録決算期'],end=r['収録期末日'].strftime('%Y-%m-%d'),
           fbk=num(r['賃貸等不動産_期末BS計上額_百万円']),fmv=num(r['賃貸等不動産_期末時価_百万円']),
           x_n=r['収録物件数'],x_gfa=num(r['延床面積合計_㎡']),x_bk=num(r['帳簿価額合計_百万円']),x_c5=r['都心5区の物件数'],x_ug=num(r['賃貸等不動産_含み益率'])) for r in DM]
assert all(d['reit'] in {c['id'] for c in corps} for d in devs)
dprops=[]
for r in DP:
    assert r['保有状況']=='保有中' and r['関連J-REIT']=={d['id']:d['reit'] for d in devs}[r['デベロッパーID']], r['物件ID']
    same=[x.strip() for x in (r['J-REIT同名物件_物件ID'] or '').split('、') if x.strip()]
    assert all(x in V for x in same), (r['物件ID'],same)
    b,l,o_=num(r['建物帳簿価額_百万円']),num(r['土地帳簿価額_百万円']),num(r['その他帳簿価額_百万円'])
    if None not in (b,l,o_) and abs(b+l+o_-r['期末帳簿価額_百万円'])>1.5: print('  内訳と合計の差',r['物件ID'],b+l+o_-r['期末帳簿価額_百万円'],r['帳簿価額の基準'])
    yr=r['竣工年']; age=r['築年数']
    if yr is not None: assert age==BASE.year-yr, (r['物件ID'],yr,age)
    dprops.append(dict(id=r['物件ID'],d=r['デベロッパーID'],n=r['物件名'],pf=r['都道府県'],ci=r['市区町村'],ad=r['住所詳細'],ar=AREA.index(r['エリア区分']),rg=0 if r['エリア大区分']=='東京圏' else 1,
        own=r['所有形態'],site=num(r['敷地面積_㎡']),gfa=num(r['延床面積_㎡']),fl=num(r['地上階数']),bf=num(r['地下階数']),by=r['竣工年月'].strftime('%Y-%m') if r['竣工年月'] else None,yr=yr,age=age,
        bk=num(r['期末帳簿価額_百万円']),bkb=b,bkl=l,bko=o_,use=r['用途_原表記'],basis=r['面積の基準'],gfa_all=num(r['延床面積_建物全体_㎡']),site_all=num(r['敷地面積_建物全体_㎡']),
        hold=r['保有会社_原表記'],chk=1 if r['確認ステータス']=='要確認' else 0,same=same,x_ppm=num(r['延床あたり帳簿価額_万円/㎡'])))
print(len(devs),'developers',len(dprops),'developer props')
json.dump(dict(base=BASE.strftime('%Y-%m-%d'),areas=AREA,corps=corps,props=out,summ=summ,lump=lump,devs=devs,dprops=dprops),open(os.path.join(WORK,'raw.json'),'w'),ensure_ascii=False)
print(len(out),'props', sum(1 for o in out if o.get('cau')),'比較注意')
print(collections.Counter(o.get('nr') for o in out if o.get('ann')==0))
