# 使い方: python3 tools/geocode.py <Geolonia住所データ latest.csv>   → work/geo.json（町丁目の代表点を付与）
import sys, os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); WORK=os.path.join(ROOT,'work'); os.makedirs(WORK,exist_ok=True)
import csv, json, re, unicodedata, collections
KN='〇一二三四五六七八九'
def kan2num(s):
    # 漢数字(〜九十九) → int
    if s=='十': return 10
    m=re.fullmatch(r'([一二三四五六七八九])?十([一二三四五六七八九])?',s)
    if m: return (KN.index(m.group(1)) if m.group(1) else 1)*10+(KN.index(m.group(2)) if m.group(2) else 0)
    if len(s)==1 and s in KN: return KN.index(s)
    return None
def norm(s):
    s=unicodedata.normalize('NFKC',s or '')
    s=s.replace('ヶ','ケ').replace('ｹ','ケ').replace('之','の').replace('ノ','の').replace('ﾉ','の').replace('ツ','つ').replace('ッ','つ').replace(' ','').replace('　','')
    s=s.replace('曾','曽').replace('舘','館').replace('條','条').replace('龍','竜').replace('澤','沢').replace('ケ','が') 
    return s
def chome_norm(town):
    # "西新宿二丁目" → ("西新宿",2) ; 札幌 "北七条西四丁目" → ("北七条西",4)
    m=re.fullmatch(r'(.+?)([一二三四五六七八九十]+)丁目',town)
    if m:
        n=kan2num(m.group(2))
        if n: return m.group(1),n
    return town,None
idx=collections.defaultdict(list)   # (pref,city) -> [(base,chome,lat,lng)]
cityc=collections.defaultdict(list)
with open(sys.argv[1],encoding='utf-8') as f:
    for r in csv.DictReader(f):
        if not r['緯度']: continue
        base,ch=chome_norm(r['大字町丁目名'])
        lat,lng=float(r['緯度']),float(r['経度'])
        idx[(r['都道府県名'],r['市区町村名'])].append((norm(base),ch,lat,lng))
        cityc[(r['都道府県名'],r['市区町村名'])].append((lat,lng))
cities_by_pref=collections.defaultdict(list)
for (p,c) in idx: cities_by_pref[p].append(c)
D=json.load(open(os.path.join(WORK,'raw.json')))
stat=collections.Counter(); fails=[]
def numtok(s):
    # 町名の後の最初の数字（丁目）: "2-1-1" / "二丁目11番" / "3丁目"
    m=re.match(r'([0-9]+)丁目',s)
    if m: return int(m.group(1))
    m=re.match(r'([一二三四五六七八九十]+)丁目',s)
    if m: return kan2num(m.group(1))
    m=re.match(r'([0-9]+)[-−‐ー]',s)
    if m: return int(m.group(1))
    return None
for o in D['props']+D.get('dprops',[]):
    pf=o['pf']; ad=unicodedata.normalize('NFKC',o['ad'] or '')
    # 市区町村の特定: 住所の先頭から最長一致
    ad=ad.replace('浜松市中央区','浜松市中区')
    cand=[c for c in cities_by_pref[pf] if ad.startswith(c)]
    if not cand:
        cand=[c for c in cities_by_pref[pf] if ad.startswith(c.replace('ケ','ヶ'))]
    city=max(cand,key=len) if cand else None
    if not city:
        stat['city_fail']+=1; fails.append((o['id'],pf,o['ci'],ad)); o['lat']=o['lng']=None; o['gq']=9; continue
    rest=norm(ad[len(city):])
    def k(n):
        n=int(n); return ('' if n<10 else ('十' if n<20 else KN[n//10]+'十'))+(KN[n%10] if n%10 else '')
    rest=re.sub(r'([0-9]+)条',lambda m:k(m.group(1))+'条',rest)
    best=None
    for base,ch,lat,lng in idx[(pf,city)]:
        if rest.startswith(base):
            if best is None or len(base)>len(best[0]): best=(base,)
    if not best:
        subs=[r for r in idx[(pf,city)] if len(r[0])>=2 and r[0] in rest]
        if subs:
            b=max(subs,key=lambda r:(rest.rindex(r[0])+len(r[0]),len(r[0])))[0]
            rest=rest[rest.rindex(b):]; best=(b,)
    if best:
        base=best[0]; n=numtok(rest[len(base):])
        rows=[r for r in idx[(pf,city)] if r[0]==base]
        hit=[r for r in rows if r[1]==n]
        if hit: o['lat'],o['lng']=hit[0][2],hit[0][3]; o['gq']=1; stat['chome']+=1
        else:
            o['lat']=sum(r[2] for r in rows)/len(rows); o['lng']=sum(r[3] for r in rows)/len(rows); o['gq']=2; stat['town']+=1
            if len(rows)>1: fails.append((o['id'],'town-avg',city,ad,n,[r[1] for r in rows][:8]))
    else:
        pts=cityc[(pf,city)]; o['lat']=sum(p[0] for p in pts)/len(pts); o['lng']=sum(p[1] for p in pts)/len(pts); o['gq']=3; stat['city']+=1
        fails.append((o['id'],'city-centroid',city,ad))
    o['ward']=city
print(stat)
for f in fails: print(f)
json.dump(D,open(os.path.join(WORK,'geo.json'),'w'),ensure_ascii=False)
