"""Regional context for the overview chart. Never a model input and never a tourist count."""
import calendar,collections,csv,datetime as dt,gzip,hashlib,io,json,pathlib
from zoneinfo import ZoneInfo

KYIV=ZoneInfo('Europe/Kyiv')
DEFINITIONS={
 'air_alert_hours':dict(name='Повітряні тривоги',unit='hours',kind='security',aggregation='Mean hours per raion: overlapping oblast-wide and raion alerts counted once, hromada-only alerts excluded; country = mean of oblasts'),
 'average_wage':dict(name='Середня зарплата',unit='UAH',kind='economic',aggregation='Annual = published January-December average; quarters recovered from published year-to-date averages assuming stable headcount'),
 'hospitality_wage':dict(name='Зарплата в готелях і ресторанах',unit='UAH',kind='economic',aggregation='Published directly for NACE section I'),
 'retail_turnover':dict(name='Роздрібна торгівля',unit='million_UAH',kind='economic',aggregation='Difference of published year-to-date totals, current prices'),
 'fuel_price':dict(name='Бензин А-95',unit='UAH_per_litre',kind='economic',aggregation='Mean of published monthly consumer prices, complete periods only'),
 'bus_passengers':dict(name='Пасажири автобусів',unit='million_passengers',kind='mobility',aggregation='Difference of published year-to-date road passenger totals'),
 'rail_passengers':dict(name='Пасажири залізниці',unit='million_passengers',kind='mobility',aggregation='Difference of published year-to-date rail passenger totals; country level only')}
STAT='Держстат — '
SOURCES={'sirens':('air-alerts','Повітряні тривоги — відкритий набір Vadimkin (офіційний канал)','MIT License'),
 'labor':('sssu-wages',STAT+'середня зарплата','Public official statistics; retain attribution.'),
 'hospitality-wages':('sssu-hospitality-wages',STAT+'зарплата в готелях і ресторанах','Public official statistics; retain attribution.'),
 'retail':('sssu-retail',STAT+'роздрібна торгівля','Public official statistics; retain attribution.'),
 'fuel':('sssu-fuel',STAT+'середні ціни на пальне','Public official statistics; retain attribution.'),
 'landM':('sssu-transport',STAT+'перевезення пасажирів','Public official statistics; retain attribution.')}
# Declared by the alert dataset's own README; a touched period is incomplete, not quiet.
ALERT_START=dt.datetime(2022,3,15,16,10,tzinfo=dt.timezone.utc)
ALERT_GAPS=[('2026-08-29','2026-09-02'),('2026-09-07','2026-11-01')]

def span(gran,start):
 y,m=int(start[:4]),int(start[5:7]);last=m+2 if gran=='quarterly' else 12
 return f'{y}-{last:02}-{calendar.monthrange(y,last)[1]}'
def merge(intervals):
 result=[]
 for start,end in sorted(intervals):
  if end<start:raise ValueError('Reversed alert interval')
  if result and start<=result[-1][1]:result[-1]=(result[-1][0],max(end,result[-1][1]))
  else:result.append((start,end))
 return result
def hours_by_quarter(intervals):
 result=collections.defaultdict(float)
 for start,end in merge(intervals):
  while start<end:
   local=start.astimezone(KYIV);month=(local.month-1)//3*3+1
   edge=dt.datetime(local.year+(month==10),1 if month==10 else month+3,1,tzinfo=KYIV).astimezone(dt.timezone.utc)
   stop=min(edge,end);result[f'{local.year}-{month:02}-01']+=(stop-start).total_seconds()/3600;start=stop
 return result
def from_cumulative(months,average=False):
 """Year-to-date totals (or averages) -> {(granularity, start): (value, derived)}; gaps stay gaps."""
 result={}
 for year in {k[:4] for k in months}:
  at=lambda m:0. if m==0 else months.get(f'{year}-{m:02}')
  if at(12) is not None:result['annual',f'{year}-01-01']=(at(12),False)
  for q in range(1,5):
   now,before=at(q*3),at(q*3-3)
   if now is None or before is None:continue
   value=now*q-before*(q-1) if average else now-before
   if value<0:raise ValueError('Year-to-date series decreased')
   result['quarterly',f'{year}-{q*3-2:02}-01']=(value,q>1)
 return result
def means(months):
 result={}
 for year in {k[:4] for k in months}:
  for gran,start,size in [('annual',1,12),*(('quarterly',m,3) for m in (1,4,7,10))]:
   values=[months.get(f'{year}-{m:02}') for m in range(start,start+size)]
   if None not in values:result[gran,f'{year}-{start:02}-01']=(sum(values)/size,True)
 return result
def alerts(rows,names,last):
 oblast=collections.defaultdict(list);raions=collections.defaultdict(lambda:collections.defaultdict(list))
 for r in rows:
  if r['level'] not in ('oblast','raion'):continue
  interval=(dt.datetime.fromisoformat(r['started_at']),dt.datetime.fromisoformat(r['finished_at']))
  (oblast[r['oblast']] if r['level']=='oblast' else raions[r['oblast']][r['raion']]).append(interval)
 gaps=[(dt.date.fromisoformat(a),dt.date.fromisoformat(b)) for a,b in ALERT_GAPS]
 result={}
 for name in set(oblast)|set(raions):
  # A permanent siren since April 2022 is not listed in the dataset.
  if name=='Луганська область':continue
  areas=raions[name] or {'':[]};total=collections.Counter()
  for own in areas.values():total.update(hours_by_quarter(oblast[name]+own))
  quarters={k:v/len(areas) for k,v in total.items()}
  series={}
  for year in range(2022,last.year+1):
   for gran,starts in (('quarterly',(1,4,7,10)),('annual',(1,))):
    for m in starts:
     start=f'{year}-{m:02}-01';a,b=dt.date.fromisoformat(start),dt.date.fromisoformat(span(gran,start))
     if a<=ALERT_START.date() or b>=last or any(x<=b and y>=a for x,y in gaps):continue
     series[gran,start]=(sum(quarters.get(f'{year}-{q:02}-01',0.) for q in ((m,) if gran=='quarterly' else (1,4,7,10))),True)
  result[names[name]]=series
 keys={k for s in result.values() for k in s}
 result['ukraine-total']={k:(sum(s[k][0] for s in result.values())/len(result),True) for k in keys}
 return result
def statistics(rows,codes,**match):
 series=collections.defaultdict(dict)
 for r in rows:
  if any(r[k]!=v for k,v in match.items()) or r['REGION'] not in codes or r['OBS_VALUE']=='':continue
  months=series[codes[r['REGION']]];key=r['TIME_PERIOD'].replace('-M','-')
  if key in months:raise ValueError('Duplicate statistical period')
  months[key]=float(r['OBS_VALUE'])
 return series
def direct(series):
 return {('annual',k+'-01-01') if len(k)==4 else ('quarterly',f'{k[:4]}-{int(k[-1])*3-2:02}-01'):(v,False) for k,v in series.items()}

def consistent(series):
 """Drops a published annual average lying outside its own four quarters (Kharkiv hospitality wages, 2021)."""
 def fits(key,value):
  quarters=[series.get(('quarterly',f'{key[1][:4]}-{m:02}-01')) for m in (1,4,7,10)]
  return key[0]!='annual' or None in quarters or min(quarters)[0]<=value<=max(quarters)[0]
 return {k:v for k,v in series.items() if fits(k,v[0])}

def build(folder,root,regions):
 """Returns (definitions, sources, records without ids)."""
 folder=pathlib.Path(folder).resolve();manifest=json.loads((folder/'manifest.json').read_text())
 codes={r['code']:r['id'] for r in regions};names={r['name']:r['id'] for r in regions};sources=[];records=[]
 for entry in manifest['entries']:
  raw=folder/entry['file'];payload=raw.read_bytes()
  if hashlib.sha256(payload).hexdigest()!=entry['sha256']:raise ValueError('Context source checksum mismatch')
  rows=list(csv.DictReader(io.StringIO(gzip.decompress(payload).decode('utf-8-sig'))));kind=entry['kind']
  if kind=='sirens':
   last=max(dt.datetime.fromisoformat(r['finished_at']) for r in rows).date()
   output={'air_alert_hours':alerts(rows,names,last)}
  elif kind=='labor':output={'average_wage':{k:from_cumulative(v,True) for k,v in statistics(rows,codes,FREQ='M').items()}}
  elif kind=='hospitality-wages':
   pick=dict(INDICATOR='AVG_MTH_SALARY_UAH',NACE='I')
   yearly,quarterly=(statistics(rows,codes,FREQ=f,**pick) for f in 'AQ')
   output={'hospitality_wage':{k:consistent(direct({**yearly.get(k,{}),**quarterly.get(k,{})})) for k in {*yearly,*quarterly}}}
  elif kind=='retail':output={'retail_turnover':{k:from_cumulative({m:x for m,x in v.items() if m>='2017'}) for k,v in statistics(rows,codes).items()}}  # 2016 used a wider survey scope
  elif kind=='fuel':output={'fuel_price':{k:means(v) for k,v in statistics(rows,codes,GOODS_SERVICES_TYPE='07_2_2_269').items()}}
  else:output={name:{k:from_cumulative(v) for k,v in statistics(rows,codes,TRANSPORT_TYPE=t).items()} for name,t in (('bus_passengers','ROAD'),('rail_passengers','RAIL'))}
  sid,title,licence=SOURCES[kind];path=str(raw.relative_to(root))
  sources.append(dict(id=sid,name=title,url=entry['url'],datasetId=kind,retrievedAt=entry['retrievedAt'],publicationDate=None,license=licence,methodology='Context only: shown next to demand, not used by the forecast.',limitations=['Спільний рух із попитом не доводить впливу.'],rawFiles=[dict(path=path,sha256=entry['sha256'],url=entry['url'])]))
  for indicator,by_region in output.items():
   for region,series in by_region.items():
    for (gran,start),(value,derived) in series.items():
     records.append(dict(regionId=region,indicator=indicator,granularity=gran,periodStart=start,periodEnd=span(gran,start),value=round(value,4),status='ESTIMATED' if derived else 'OBSERVED',unit=DEFINITIONS[indicator]['unit'],sourceId=sid,sourceUrl=entry['url'],publicationDate=None,availableAt=entry['retrievedAt'],availabilityStatus='RETRIEVED_VINTAGE',rawFile=path,notes='',metadata={}))
 return DEFINITIONS,sources,records
