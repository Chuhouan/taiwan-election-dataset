"""Build the public register from the original archive and cached CEC releases."""
from pathlib import Path
from collections import Counter, defaultdict
from datetime import date
import json, re, hashlib, unicodedata, sys, os
ROOT = Path(__file__).resolve().parents[1]
os.chdir(ROOT / '.scratch/cec87')
sys.path.insert(0, 'localpy')
import xlrd, openpyxl
from bs4 import BeautifulSoup
PUB = ROOT/'public'
OUT = PUB/'register'
OUT.mkdir(exist_ok=True)
base = 'https://db.cec.gov.tw/static/'
article = 'https://web.cec.gov.tw/central/article/'
files = 'https://web.cec.gov.tw/api/file/'
chron = files+'7a815b45-72a5-4f5a-a2e3-d1d2f9e3f43e.pdf'
def read(p):
    return json.loads(Path(p).read_bytes())
def save(name, data):
    (OUT/(name+'.json')).write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n','utf8')
def integer(v):
    return int(str(v).strip().replace(',','').removesuffix('.0'))
def clean(v):
    return unicodedata.normalize('NFKC',v).strip()
def assert_file(p,a):
    assert hashlib.sha256(p.read_bytes()).hexdigest()==a['hash_sha256'].lower(),p
def walk(ds):
 for x in ds:
  if 'time_items' in x:yield from walk(x['time_items'])
  else:yield from x['theme_items']
def code(t):
 return '/'.join(t[k] for k in ['type_id','subject_id','legislator_type_id','theme_id'])
def attachment(t):
 return 'elections/data/attachments/'+t['type_id']+'/'+t['subject_id']+'/'+t['theme_group']+'/list.json'
def api(t,kind='tickets',level=None,area='00_000_00_000_0000'):
 return 'elections/data/'+kind+'/'+code(t)+'/'+(level or t['data_tckt_seq'][0])+'/'+area+'.json'
def themes():
 return [x for p in map(Path,sorted(k for k in manifest['files'] if k.startswith('elections/list/'))) for x in walk(json.loads(p.read_bytes())) if (x.get('vote_date') or '')>='1987-07-15']
manifest=read(ROOT/'scripts/register-sources.json')
ts=[t for t in themes() if t['subject_id'] not in {'D2','R2','V0'}]

offices={'P0':'總統副總統','P9':'臺灣省長','C1':'直轄市長','C2':'縣市長','T1':'直轄市議員','T2':'縣市議員','T9':'臺灣省議員','D2':'鄉鎮市長','D1':'原住民區長','R1':'原住民區民代表','R2':'鄉鎮市民代表','L0':'立法委員','N0':'國大代表','V0':'村里長'}
rows=[]
def add(id,d,kind,name,source,**kwargs):
    if d:
        start = '1987-01-10' if kwargs.get('before_martial_law_end') else '1987-07-15'
        assert start<=date.fromisoformat(d).isoformat()<='2026-12-17'
    entry=dict(id=id,date=d,kind=kind,name=name,source=source,**kwargs)
    rows.append(entry)
    return entry

def candidates(entry, districts, separate=False):
    for area,people in districts.items():
        assert area and people and all(p[1] and (
            isinstance(p[3], int) and p[3]>=0 or p[3] is None and entry.get('partial')
        ) and p[4] in ('是','否','同票') for p in people),area
        assert len(set(p[0] for p in people))==len(people),(entry['name'],area,people[:2])
    entry.update(count=sum(map(len,districts.values())),districts=len(districts))
    if separate:
        save(entry['id'],districts)
        entry['file']=entry['id']+'.json'
    else:
        entry['votes']=districts

def recall(entry, stats, result):
    eligible,yes,no,cast=map(integer,stats)
    assert 0<=yes+no<=cast<=eligible and result in ('Y','N'), (stats,entry,result)
    entry.update(total=dict(yes=yes,no=no,invalid=cast-yes-no,eligible=eligible),passed=result=='Y')

def match(t):
    code=t['subject_id']
    d=t['vote_date']
    desc=t['legislator_desc'] or ''
    label=offices[code]
    if t['type_id']=='BEL':
        if code in ('C1','C2'):return []
        label={'L0':'立法委員（區域）','D2':'鄉鎮市長','T1':'縣市議員','T2':'縣市議員'}[code]+'補選'
    elif d=='2022-12-18': label+='重行選舉'
    elif code=='L0' and desc=='不分區政黨': label='立委（政黨票）'
    elif code=='N0' and d.startswith('2005'):label+='（政黨票）'
    elif desc:label+='（'+re.sub('[南北]區$','',desc)+'）'
    for_year=[e for e in entries if e['year']==int(d[:4]) and e['office']==label]
    def aligned(scope):
        if '補選' in label:return all(x in t['theme_name'].replace('第0','第') for x in scope.split(' · '))
        if code=='T9' and desc.startswith('平地'):return ('南區' in desc)==scope.endswith('第2選區')
        return True
    return [e for e in for_year if aligned(e['scopeLabel'])]

def linked():
    ids=[]
    for t in ts:
        d,key,code,name=t['vote_date'],t['type_id'],t['subject_id'],t['theme_name']
        if d.startswith('2026'):continue
        kind={'ELC':'改選','BEL':'補選','RCL':'罷免'}[key]
        if '重行' in name or d=='2022-12-18':kind='重行選舉'
        if d=='2022-12-18':name='嘉義市長重行選舉'
        src=base+'elections/list/'+key+'_'+code+'.json'
        entry=add(t['theme_id'],d,kind,name,src)
        if key=='RCL' or key=='BEL' and code in ('C1','C2'):
            supplement(entry,t)
            continue
        local=match(t)
        assert local,(d,code,name,t['legislator_desc'])
        entry.update(local=[e['id'] for e in local],districts=sum(e['contests'] for e in local),count=sum(e['candidates'] for e in local))
        if len(local)>1:entry['labels']=[e['title'] for e in local]
        if kind=='改選':entry['name']=local[0]['office']+(' · '+t['legislator_desc'][-2:] if code=='T9' and (t['legislator_desc'] or '').startswith('平地') else '')
        ids.extend(entry['local'])
    for e in entries:
        if ids.count(e['id'])!=1: print('archive',ids.count(e['id']),e['title'],e['scopeLabel'])
    assert Counter(ids)==Counter(e['id'] for e in entries)

def referenda():
    for b in read(PUB/'referendum.json'):
        k,n,d=b['kind'],str(b['number']),b['date']
        id='local-'+d[:4]+'-'+b['area']+'-'+n if k=='local' else k+'-'+n
        label={'general':'全臺公投','amendment':'修憲複決','local':b['area']+'地方公投'}[k]
        extra={}
        if k=='local' and len(d)==4:
            d+='-'+{'2008':'11-15','2009':'09-26','2012':'07-07','2016':'10-15','2017':'10-28'}[d]
            extra['extra']=f"https://bulletin.cec.gov.tw/02公民投票公報/地方性公民投票/{int(d[:4])-1911:03d}年{b['area']}第{n}案.pdf"
        add(id,d,'修憲複決' if k=='amendment' else '公投',label+'第'+n+'案 · '+b['title'],b['report'],ballot=id,total=b['total'],passed=b['passed'],**extra)

def values(t,kind='tickets'):
    return next(iter(read(api(t,kind,'C')).values()))

# Original CEC image returns, ballot order. Empty party column is not a party attribution.
manual={
'1997': [('賴來焜','新黨',45526),('方力脩','中國國民黨',216325),('呂秀蓮','民主進步黨',324074)],
'2003': [('吳國棟','',26205),('齊淑英','綠黨',749),('游盈隆','民主進步黨',41508),('謝深山','中國國民黨',73710),('許家琛','',304)],
'2006': [('羅法尼耀學海','',976),('賴坤成','',4793),('鄺麗貞','中國國民黨',42578),('劉櫂豪','',19228)],
'2007': [('張通賢','',1105),('劉文雄','',33956),('張通榮','中國國民黨',56115),('張潮鐘','',206),('施世明','民主進步黨',26908)]}
rc={'陳玉鈴':(57207,12160,5867,18171),'謝國樑':(310797,69934,86014,156776),
'林昶佐':(235024,54813,43340,98549),'陳柏惟':(294976,77899,73433,152567),
'黃國昌':(255551,48693,21748,70924),'蔡正元':(317434,76737,2196,79303),
'黃捷':(291566,55261,65391,121110),'王浩宇':(327758,84582,7128,92226)}
def supplement(entry,t):
    if t['has_data']:
        kind='profiles' if t['type_id']=='RCL' else 'tickets'
        ds=values(t,kind)
        entry['source']=base+api(t,kind,'C')
        if kind=='tickets':
            candidates(entry,{'高雄市':[[r['cand_no'],r['cand_name'],r['party_name'],r['ticket_num'],'是' if r['is_victor']=='*' else '否'] for r in ds]})
        else:
            r=ds[0]
            recall(entry,[r[k] for k in ['votable_population','agree_ticket','disagree_ticket','vote_ticket']],t['vote_result'])
        return
    items=read(attachment(t))
    a=items[1] if t['type_id']=='BEL' else min(items,key=lambda i:('投開票所' in i['file_name'],len(i['file_name'])))
    p=Path('sheets')/(t['theme_id']+Path(a['file_name']).suffix)
    assert_file(p,a)
    entry['source']=base+a['file_path']
    if t['type_id']=='BEL':
        y=t['vote_date'][:4]
        winner={'1997':3,'2003':4,'2006':3,'2007':3}[y]
        candidates(entry,{entry['name'][:3]:[[i,*r,'是' if i==winner else '否'] for i,r in enumerate(manual[y],1)]})
    else:
        stats=next((v for k,v in rc.items() if k in entry['name']),None)
        if not stats:
            wb=openpyxl.load_workbook(p,data_only=True,read_only=True)
            r=[v for v in list(wb.active.values)[5] if v is not None]
            wb.close()
            stats=[r[i] for i in (0,1,3,7)]
        recall(entry,stats,t['vote_result'])

def recent():
    areas=defaultdict(lambda:defaultdict(list))
    valid=Counter()
    numbers=Counter()
    sources={}
    notes=defaultdict(list)
    for t in ts:
        if not t['vote_date'].startswith('2026'):continue
        code=t['subject_id']
        for r in values(t,'profiles'):
            key=(code,r['area_name'])
            valid[key]+=r['valid_ticket']
            numbers[key]+=r['cand_num']
        sources[code]=next(a for a in read(attachment(t)) if '清冊' in a['file_name'])
    for p in map(Path,sorted(k for k in manifest['files'] if k.startswith('register/'))):
        digest=hashlib.sha256(p.read_bytes()).hexdigest()
        release=next(a for a in sources.values() if a['hash_sha256']==digest)
        col='-CTDRV'[int(p.name[5])]
        if col=='V':continue
        for s in xlrd.open_workbook(str(p)).sheets():
            code='V0' if col=='V' else col+('1' if s.name in ('臺北市','新北市','桃園市','臺中市','臺南市','高雄市') else '2')
            if code in ('D2','R2'):continue
            sources[code]=release
            tally=0
            for i in range(2,s.nrows):
                r=s.row_values(i)
                district=' · '.join(dict.fromkeys(str(v).strip() for v in [s.name,*r[:-8]] if v))
                votes=integer(r[-3])
                if not r[-7].strip():
                    assert votes==0
                    continue
                tally+=votes
                areas[code][district].append([integer(r[-8]),r[-7].strip(),r[-4].strip(),votes,r[-2].strip()])
            assert tally==valid[code,s.name],(s.name,code,tally,valid[code,s.name])
            if s.nrows-2!=numbers[code,s.name]:notes[code].append(s.name)
    assert len(areas)==6
    for code,districts in sorted(areas.items()):
        entry=add('2026-'+code,'2026-11-28','改選',offices[code],base+sources[code]['file_path'])
        candidates(entry,districts,True)
        if notes[code]:entry['note']='、'.join(notes[code])+'清冊中無姓名且得票為零的號次未計入人數。'
        print(code,entry['count'],len(districts),notes[code])


def indirect():
    study = 'https://jestw.nccu.edu.tw/uploads/paper/tw/選舉、制衡與公共支出配置-我國地方政府的實證分析.pdf#page=12'
    add('indirect-control-1987','1987-01-10','間接選舉','第1屆第4次增額監察委員選舉',study,
        before_martial_law_end=True,note='解嚴前史。由省市議會間接選舉；此條目尚未取得分區候選人開票表。',
        references=[['https://ppg.ly.gov.tw/ppg/PublicationOfficialGazettes/download/communique1/final/pdf/lib/7600800.pdf#page=42','立法院公報 · 選務與名額']])
    source = article+'19170'
    minutes = 'https://www.koryu.or.jp/Portals/0/images/publications/magazine/2019/%EF%BC%91%EF%BC%92/sotosenkyo.pdf#page=11'
    for d,office,name,votes,cast in [
        ('1990-03-21','總統','李登輝',641,668),
        ('1990-03-22','副總統','李元簇',602,642),
    ]:
        entry=add('indirect-'+d,d,'間接選舉','第8任'+office+'選舉',source,
            poll=[752,cast,cast-votes],
            note='國民大會代表間接投票。得票占全部投票數（含無效票）'+f'{100*votes/cast:.2f}%。',
            references=[[minutes,'日本台灣交流協會 · 引國民大會會議實錄第361–371頁']])
        candidates(entry,{'國民大會':[[1,name,'中國國民黨',votes,'是']]})

def old():
    def article_row(d,office,k,seats,extra=''):
        add('hist-'+str(k)+'-'+d,d,'改選',office,article+str(k),summary=f'當選 {seats:,} 人'+extra)
    d='1989-12-02'
    article_row(d,'第六次增額立法委員',18846,130,'（含遴選僑選代表 29 人）')
    article_row(d,'縣市長',18791,21)
    article_row(d,'直轄市議員',18801,94,'（臺北市 51 人、高雄市 43 人）')
    article_row(d,'臺灣省議員',18795,77)
    article_row('1991-12-21','第二屆國民大會代表',19166,325)
    for d,n in [('1990-01-20',842),('1994-01-29',884)]:
        article_row(d,'縣市議員',18789,n)
    def html(file):
        return BeautifulSoup(Path(file+'.html').read_bytes(),'html.parser')
    for i,label in enumerate(['立法委員（區域）','立法委員（平地原住民）','立法委員（山地原住民）','縣市長']):
        f='Fd' if i==3 else 'B'+str(i)
        parent,index=('F',1) if i==3 else ('Bd',i)
        link='https://vote.nccu.edu.tw/cec/'+html(parent).select('a[href]')[index]['href']
        districts=defaultdict(list)
        for tr in html(f).select('tr'):
            cells=[td.get_text(strip=True) for td in tr.select('td')]
            if len(cells)!=10 or cells[8] not in ('Y','N'): continue
            a,n,no,_,_,party,v,_,y,_=cells
            districts[a].append([integer(no),n,party,integer(v),'是' if y=='Y' else '否'])
        entry=add('legacy-'+f,'1993-11-27' if i==3 else '1992-12-19','改選',label,link,mirror=True)
        candidates(entry,districts,True)
        print(f,entry['count'],len(districts))
    for line in """1987-08-15 屏東縣議員第5選舉區
1988-08-06 屏東縣議員第13選舉區
1990-06-16 增額國大代表新竹縣
1990-08-18 增額立法委員嘉義市
1993-02-27 澎湖縣長
1993-10-02 國大代表臺中縣第3選舉區
1995-03-12 立法委員花蓮縣
1995-09-23 臺東縣議員第13選舉區
1996-05-12 臺灣省議員平地原住民南區
1997-01-19 屏東縣議員第16選舉區
1997-11-29 立法委員嘉義市
1998-01-24 立法委員新竹縣 立法委員基隆市 臺灣省議員宜蘭縣
1998-04-25 國大代表新竹市
1999-03-27 國大代表宜蘭縣第1選舉區 國大代表臺南市第1選舉區 國大代表金門縣
1999-04-17 臺南縣議員第8選舉區
1999-06-26 臺東縣議員第2選舉區
1999-09-26 屏東縣議員第5選舉區 屏東縣議員第7選舉區 屏東縣議員第8選舉區 屏東縣議員第9選舉區
1999-11-06 雲林縣長
2000-04-08 臺東縣議員第10選舉區
2000-11-19 高雄市原住民議員
2004-07-17 高雄市議員
2007-04-15 彰化縣議員第9選舉區
2008-04-19 屏東縣議員第14選舉區""".splitlines():
        d,*names=line.split()
        for i,n in enumerate(names):
            add('by-'+d+'-'+str(i),d,'補選',n+'補選',chron)
    for i,n in enumerate(['林志嘉','詹裕仁','洪秀柱','韓國瑜','魏鏞']):
        add('recall-'+str(i),'1995-01-22' if i==4 else '1994-11-27','罷免',('臺北市第2選舉區' if i==4 else '臺北縣第1選舉區')+'立法委員'+n+'罷免案',chron+'#page=8',summary='否決')
    candidates(add('by-27904','2006-03-11','補選','嘉義市立法委員補選',article+'27904'),{'嘉義市':[[1,'陳麗貞','民主進步黨',39841,'否'],[2,'江義雄','中國國民黨',42879,'是']]})


def overview(text,people):
    nums=[int(v) for v in re.findall(r'(?<![\d.])\d+(?![\d.%])',text.replace(',',''))]
    for i in range(len(nums)-8):
        n,m,f,w,a,b,cast,valid,bad=nums[i:i+9]
        if n==len(people)==m+f and w==a+b==sum(p[4]=='是' for p in people) and cast==valid+bad and valid==sum(p[3] for p in people):
            return True
    return False

def extract(text):
    compact=re.sub(r'\s+','',text)
    people=[]
    for no,n,party,v,y in re.findall(r'(?<!\d)(\d{1,2})([\u3400-\u9fff·･]{2,10})[男女](?:民國)?(?:\d{2,3}[./年-]\d{1,2}[./月-]\d{1,2}日?|\d{6,7})([^\d]{0,20})([\d,]+)票?(是|否)',compact):
        if int(no)!=len(people)+1: return []
        people.append([int(no),n,party.lstrip("."),integer(v),y])
    if people and overview(text,people):return people
    if not people:
        # Some returns only mark winners, keeping the other cells empty.
        for no,n,party,v,y in re.findall(r'(?<!\d)(\d{1,2})\s+([\u3400-\u9fff·\s]{2,16}?)\s*[男女]\s*\d{2,3}\s*[/年.-]\s*\d{1,2}\s*[/月.-]\s*\d{1,2}日?\s+([^\d]{0,18}?)\s*([\d,]+)\s*(當選|是|否)?',text):
            if int(no)!=len(people)+1:return []
            people.append([int(no),re.sub(r'\s+','',n),re.sub(r'\s+','',party),integer(v),'是' if y in ('是','當選') else '否'])
        if people and overview(text,people):return people
    return []

def dated(text):
    ds=set()
    for y,m,d in re.findall(r'投(?:\(開\))?票日期:?(?:中華民國|民國)?(\d{2,3})年(\d{1,2})月(\d{1,2})日',re.sub(r'\s+','',text)):
        try:ds.add(date(1911+int(y),int(m),int(d)).isoformat())
        except ValueError:pass
    if len(ds)==1:return ds.pop()


def transcription(entry,line):
    d,contents=line.split(' ',1)
    if d!='-':entry['date']=date.fromisoformat(d).isoformat()
    groups={}
    for block in contents.split('|'):
        a,_,terms=block.rpartition(':')
        elected,*people=terms.split()
        group=[]
        for i,person in enumerate(people,1):
            name,number,_,party=re.fullmatch(r'([^\d]+)(\d+)(@?)(.*)',person).groups()
            group.append([i,name.replace('_',' '),party if '@' in person else '無',int(number),'是' if str(i) in elected else '否'])
        groups[a or '選舉結果']=group
    candidates(entry,groups)
    entry['method']='清冊轉錄'

def notices():
    manual_rows=dict(line.split(' ',1) for line in (ROOT/'scripts/register-returns.txt').read_text('utf-8-sig').strip().splitlines())
    articles=[]
    for v,record in manifest['notices'].items():
        k,day,title=record[:3]
        title=clean(title)
        pub=date.fromisoformat(day).isoformat()
        url=article+v if v.isdigit() else files+v
        links=record[3] if v.isdigit() else [v]
        section=manifest['sections'][k].replace('村里長/','原住民區長/')
        articles.append(dict(url=url,title=title,published=pub,files=links,section=section))
        if k in ('626','627') or k=='628' and ('罷免' in title or pub>='2024'): continue
        place=section.split('/')[-1] if '/' in section else ''
        if place=='桃園市' and pub<'2014-12-25':place='桃園縣'
        if place and place not in title:title=place+title
        texts=[]
        for f in links:
            if Path(f).stem in manifest['pdf']:
                texts.append(clean((Path('notices')/Path(f).with_suffix('.txt')).read_text('utf8')))
        text='\n'.join(texts)
        d=dated(text)
        kind='罷免' if '罷免' in title else '重行選舉' if '重行' in title else '補選'
        entry=add('notice-'+v.split('.')[0],d,kind,title,url,published=pub,section=section)
        if v[:6] in manual_rows:
            transcription(entry,manual_rows.pop(v[:6]))
        elif not links:
            entry['missing']=True
        else:
            votes=extract(text)
            if votes:candidates(entry,{'選舉結果':votes})
    assert not manual_rows,manual_rows.keys()
    save('notices',articles)
    print('articles',len(articles))

def regional():
    byid={e['id']:e for e in rows}
    for site,v,d,name,valid,line in [
        ('tyec','15597','2015-07-11','桃園市復興區第1屆區長',3980,'3 范智平732@ 陳子瀅643@ 曾志湘1477 林誠榮1128@'),
        ('tcec','32330','2020-08-22','臺中市和平區第2屆區長',4486,'2 林蔣雪霞1790 吳萬福2240 張瑞紘456@台灣民眾黨'),
    ]:
        link='https://web.cec.gov.tw/'+site+'/article/'+v
        e=add(site+'-'+v,d,'補選',name+'補選',link)
        transcription(e,'- '+line)
        assert sum(p[3] for p in e['votes']['選舉結果'])==valid
    # Number order in summaries is not proof of the official ballot numbers.
    for key,doc,line in [
        ('1997-11-29-0','920be7c0-f669-4bac-9da2-c3cc184ff91e.pdf#page=2','1 蔡同榮63801@ 黃敏惠50616@'),
        ('1998-01-24-0','c9b4f475-31ab-4efb-8a09-c88b4c33e380.pdf#page=6','1 范振宗96302@ 陳濬全84230@'),
        ('1998-01-24-1','c9b4f475-31ab-4efb-8a09-c88b4c33e380.pdf#page=6','1 何聖隆55167@ 程惠卿45179@ 李彌33573@'),
        ('1998-01-24-2','c9b4f475-31ab-4efb-8a09-c88b4c33e380.pdf#page=6','1 陳歐珀116197@ 文祖湘83095@'),
        ('1998-04-25-0','e55806e9-56a4-4447-acf3-f98db9beeb00.pdf#page=4','12 李榮勝22363@ 魏秀珍12162@'),
        ('1999-03-27-0','9ce77980-f74f-444b-b2a1-b87a5f6938cf.pdf#page=2','1 尤松雄21924@ 黃玲娜17697@'),
        ('1999-03-27-1','9ce77980-f74f-444b-b2a1-b87a5f6938cf.pdf#page=2','12 褚顯明19852@ 錢林慧君11562@ 蔡啟新10408@ 蔣月琴5786@'),
        ('1999-03-27-2','9ce77980-f74f-444b-b2a1-b87a5f6938cf.pdf#page=3','1 王水彰7855@ 李沃士6162@'),
        ('1999-11-06-0','4873843f-f724-4826-8677-0b87932f72de.pdf#page=9','5 張正雄96334@中國國民黨 蔡桓生1515 林中禮129271@民主進步黨 簡錦全537 張榮味137106'),
        ('2000-11-19-0','a6823d88-8bc0-45f5-9c0d-360188d6885c.pdf#page=5','1 曾福三1168@ 高玉生899@'),
        ('2008-04-19-0','cf582128-072d-4545-b6fc-cf52bd3ee4d7.pdf#page=3','1 李冀香1162@')]:
        e=byid['by-'+key]
        e.update(source=files+doc,extra=chron,ordinal=key!='1999-11-06-0')
        transcription(e,'- '+line)
    byid['recall-4'].update(summary='否決 · 投票人數 78,934 人 · 選舉人數 914,623 人 · 投票率 8.63%',extra=files+'6ad1d358-fcb2-4e46-b0bf-2b707b2df7e5.pdf#page=1')
    byid['by-1996-05-12-0'].update(summary='當選人 林正二',source=files+'5ff75b48-7bee-4906-a179-c45319cd7d51.pdf#page=3')
    e=add('penghu-2008','2008-04-12','補選','澎湖縣議員第3選舉區補選',files+'e1908349-7765-495c-b6b6-de7d2c05f982.pdf#page=2',extra=files+'cf582128-072d-4545-b6fc-cf52bd3ee4d7.pdf#page=2')
    transcription(e,'- 2 胡清旗1555@ 陳定國2006@')
    e=add('penghu-2007','2007-01-27','補選','澎湖縣議員第3選舉區補選',files+'2afc2918-ecba-4996-91ec-e86f54f2959d.pdf#page=12',ordinal=True,note='列當時投票結果。席次其後出缺，2008 年另行補選。')
    transcription(e,'- 1 陳富厚1817@ 洪榮郎595@')
    e=add('taichung-2007','2007-12-22','補選','臺中市議員第7選舉區補選',files+'e054b7fd-99cc-45a7-b219-cdefb7cdad86.pdf#page=63',extra=files+'e76a399a-7b65-4cdf-91b0-f4255f4657c9.pdf#page=10')
    transcription(e,'- 2 楊壽211@ 溫建華273@中國國民黨')
    for key,v in [('18846-1989-12-02',16254),('18791-1989-12-02',16543),('18795-1989-12-02',17357),('18789-1990-01-20',16565),('19166-1991-12-21',18085),('18789-1994-01-29',16570)]:
        byid['hist-'+key].update(extra='https://web.cec.gov.tw/tpcec/article/'+str(v),extraLabel='臺北縣原表（部分地區）')
    byid['by-1998-01-24-2']['note']='大事紀另列 1997 年 11 月 29 日。投票日依第 238 次委員會議第 4、6 頁所載辦理結果。'
    for d,a,b in [('1992-12-19',30,6),('1995-12-02',30,6),('1998-12-05',41,8),('2001-12-01',41,8),('2004-12-11',41,8),('1996-03-23',80,20)]:
        title,k=('第三屆國大代表','19166') if d.startswith('1996') else ('立法委員','18846')
        add('allocation-'+d,d,'改選',title+'席次分配（無獨立政黨票）',article+k,summary=f'全國不分區 {a} 席 · 僑選 {b} 席')

def early_returns():
    by_id = {e['id']: e for e in rows}
    for key, data in read(ROOT/'scripts/register-supplement.json').items():
        entry = by_id[key]
        assert not any(k in entry for k in ('count','local','total','file')), key
        if 'extra' in data and 'extra' in entry:
            data.setdefault('references', []).append([entry.pop('extra'), entry.pop('extraLabel', '補充來源')])
        if 'recall' in data:
            assert entry['summary'].startswith('否決')
            recall(entry, data.pop('recall'), 'N')
        if 'reportedTurnout' in data:
            assert 0 <= data['reportedTurnout'] <= 100
        if 'pollSummary' in data:
            assert 0 < data['pollSummary']['cast'] <= data['pollSummary']['eligible']
        if 'districtData' in data:
            areas = data.pop('districtData')
            for a in data.get('winnersOnly', []):
                assert data['partial'] and all(x[4]=='是' for x in areas[a]), a
            assert set(data.get('noRates', [])) <= areas.keys()
            if 'poll' in data:
                eligible, cast, invalid = data['poll']
                assert len(areas)==1 and 0 <= invalid <= cast <= eligible
                assert sum(row[3] for row in next(iter(areas.values()))) == cast - invalid
            if data.get('partial'):
                entry['partial'] = True
            candidates(entry, areas, separate=len(areas)>1)
        if 'allocation' in data:
            table = data['allocation']
            assert all(p and min(v,s,o)>=0 for p,v,s,o in table)
            assert [sum(row[i] for row in table) for i in (2,3)] == list(map(int,re.findall(r'\d+',entry['summary']))), key
        entry.update(data)

def finish():
    assert not any(re.search('村長|里長|鄉長|鎮長|鄉鎮市長|村里長|鄉鎮市民代表|鄉民代表|鎮民代表',e['name']) for e in rows)
    assert all(e.get('date') and len(e['date'])==10 for e in rows)
    assert len({e['id'] for e in rows})==len(rows)
    for e in rows:
        if e.get('partial'):
            e['status']='部分票數'
            continue
        if 'allocation' in e:
            e['status']='席次明細'
            continue
        e['status']='原始資料' if 'local' in e else '得票明細' if e.get('count') or e.get('total') else '結果摘要' if 'summary' in e else '公告原件' if 'published' in e and not e.get('missing') else '待補票數'
    rows.sort(key=lambda e:e['date'] or e['published'],reverse=True)
    assert not [e for e in rows if e['status']=='公告原件']
    save('index',rows)
    save('gaps',[e for e in rows if e['status'] not in ('原始資料','得票明細','席次明細')])
    print(len(rows),Counter(e['status'] for e in rows),Counter(e['kind'] for e in rows))
    print('notices with vote date',sum(bool(e['date']) for e in rows if e.get('published')))

entries=[e for e in read(ROOT/'dist/archive-catalog.json')['entries'] if not e['office'].startswith(('村里長','鄉鎮市民代表','鄉鎮市長'))]
linked()
recent()
referenda()
old()
indirect()
notices()
regional()
early_returns()
finish()
