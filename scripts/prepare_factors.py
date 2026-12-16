"""Strict normalization of real explanatory variables, kept apart from tourism targets."""
import argparse,calendar,collections,csv,datetime as dt,hashlib,io,json,math,pathlib,re,urllib.parse
ROOT=pathlib.Path(__file__).resolve().parents[1]
VERSION='1.1.0'
def iso_day(value):return dt.datetime.strptime(value,'%d.%m.%Y').date().isoformat()
def periods(day):
 d=dt.date.fromisoformat(day);q=(d.month-1)//3+1
 return [('quarterly',f'{d.year}-{(q-1)*3+1:02}-01',f'{d.year}-{q*3:02}-{calendar.monthrange(d.year,q*3)[1]}'),('annual',f'{d.year}-01-01',f'{d.year}-12-31')]
def finite(value):return isinstance(value,(int,float)) and not isinstance(value,bool) and math.isfinite(value)
def usd_per_unit(row):
 if row.get('cc')!='USD' or row.get('r030')!=840:raise ValueError('Wrong currency')
 units=row.get('units');rate=row.get('rate');value=row.get('rate_per_unit')
 if not finite(units) or units<=0 or int(units)!=units or not finite(rate) or not finite(value) or value<=0:raise ValueError('Invalid FX quote units/value')
 if not math.isclose(rate/units,value,rel_tol=1e-10,abs_tol=1e-9):raise ValueError('Official per-unit FX quote disagrees with rate/units')
 return value

def main(manifest_path,context=None):
 manifest_path=pathlib.Path(manifest_path).resolve();manifest=json.loads(manifest_path.read_text());start,end=manifest['dates']['start'],manifest['dates']['end']
 if manifest['status']!='ACQUIRED_REQUIRES_VALIDATION':raise ValueError('Incomplete factor acquisition')
 entries=manifest['entries'];records=[];sources={};findings=[]
 definitions={
 'usd_uah':dict(name='Офіційний курс гривні за 1 USD',unit='UAH_per_USD',kind='economic',aggregation='Mean of complete published effective-date daily rates; explicit quote units normalized to 1 USD'),
 'cpi_growth':dict(name='Зміна споживчих цін за період',unit='percent_change',kind='economic',aggregation='(Product of monthly previous-month CPI indices / 100 - 1) * 100; not a tourist count'),
 'temperature_mean':dict(name='Температура у довідковій точці області',unit='celsius',kind='environmental',aggregation='Daily ERA5 grid-cell means averaged over a complete period; not an oblast area mean'),
 'precipitation_sum':dict(name='Опади у довідковій точці області',unit='mm',kind='environmental',aggregation='Sum of complete daily ERA5 grid-cell precipitation; not an oblast area mean'),
 'reporting_tax_agents':dict(name='Податкові агенти, що подали декларацію',unit='reporting_agents',kind='reporting_coverage',aggregation='Direct quarterly table column 2; not hotels, unique tourists, or additive across quarters')}
 def add(region,indicator,gran,begin,finish,value,status,source,raw,meta,notes,extra=None):
  if value is not None and not finite(value):raise ValueError('Non-finite factor')
  records.append(dict(regionId=region,indicator=indicator,granularity=gran,periodStart=begin,periodEnd=finish,value=value,status=status,unit=definitions[indicator]['unit'],sourceId=source,sourceUrl=meta['url'],publicationDate=None,availableAt=meta['retrievedAt'],availabilityStatus='RETRIEVED_VINTAGE; original historical publication timestamp unavailable',rawFile=str(raw.relative_to(ROOT)),notes=notes,metadata=extra or {}))
 for entry in entries:
  raw=manifest_path.parent/entry['file'];payload=raw.read_bytes()
  if hashlib.sha256(payload).hexdigest()!=entry['sha256']:raise ValueError('Factor source checksum mismatch')
  meta=entry;kind=entry['kind'];raw_ref=dict(path=str(raw.relative_to(ROOT)),sha256=entry['sha256'],url=entry['url'])
  source={'usd_uah':'nbu-official-usd','cpi_previous_month':'sssu-cpi','weather_grid_proxy':'open-meteo-era5'}[kind]
  sources.setdefault(source,dict(id=source,name={'nbu-official-usd':'НБУ — офіційний курс USD/UAH','sssu-cpi':'Держстат — індекс споживчих цін','open-meteo-era5':'Open-Meteo / Copernicus ERA5 — історична погода у довідкових точках'}[source],url=entry['url'],datasetId=kind,retrievedAt=entry['retrievedAt'],publicationDate=None,license='Public access verified; retain provider attribution. Check dataset-specific terms before redistribution.',methodology='Explicit period aggregation from immutable public raw snapshots; not tourism observations. Historical publication vintages unavailable.',limitations=['No causal interpretation of association with demand.','Revised-data hindcasts are not prospective real-time accuracy.'],rawFiles=[]))['rawFiles'].append(raw_ref)
  groups=collections.defaultdict(list)
  if kind=='usd_uah':
   data=json.loads(payload);seen=set();hundreds=0
   for row in data:
    day=iso_day(row['exchangedate']);value=usd_per_unit(row)
    if day in seen or not start<=day<=end:raise ValueError('Duplicate/out-of-range FX date')
    seen.add(day);hundreds+=row['units']==100
    for key in periods(day):groups[key].append((day,value))
   findings.append(dict(sourceId=source,normalization='Official USD quotes use both 100 and 1 currency units; validated rate_per_unit equals rate/units.',hundredUnitRows=hundreds))
   for (gran,begin,finish),values in groups.items():
    if finish>end:continue
    expected=(dt.date.fromisoformat(finish)-dt.date.fromisoformat(begin)).days+1;complete=len(values)==expected
    add('ukraine-total','usd_uah',gran,begin,finish,math.fsum(v for _,v in values)/len(values) if complete else None,'ESTIMATED' if complete else 'MISSING',source,raw,meta,'Derived mean of official daily rates; no missing dates filled.',dict(method='daily_mean',expectedDays=expected,validDays=len(values),vintage='latest_retrieved'))
  elif kind=='cpi_previous_month':
   rows=list(csv.DictReader(io.StringIO(payload.decode('utf-8-sig'))));seen=set()
   for row in rows:
    if (row['INDICATOR'],row['BASE_PERIOD'],row['REGION'],row['GOODS_SERVICES_TYPE'],row['FREQ'],row['UNITS_OF_MEASURE'],row['SCALE'])!=('INDEX_CONSUMPRICE','PREV_MONTH','UA00000000000000000','0','M','1010','0'):raise ValueError('Unsupported CPI schema/units/population')
    match=re.fullmatch(r'(\d{4})-M(\d{2})',row['TIME_PERIOD'])
    if not match:raise ValueError('Invalid CPI month')
    day=f'{match[1]}-{match[2]}-01'
    if day in seen or not start<=day<=end or row['OBS_FLAG'] not in ('','0'):raise ValueError('Duplicate or flagged CPI month requires review')
    seen.add(day);value=float(row['OBS_VALUE'])
    if not math.isfinite(value) or value<=0:raise ValueError('Invalid CPI index')
    for key in periods(day):groups[key].append((day,value))
   for (gran,begin,finish),values in groups.items():
    if finish>end:continue
    count=3 if gran=='quarterly' else 12;complete=len(values)==count
    value=(math.prod(v/100 for _,v in values)-1)*100 if complete else None
    add('ukraine-total','cpi_growth',gran,begin,finish,value,'ESTIMATED' if complete else 'MISSING',source,raw,meta,'Derived compounded price change from published previous-month CPI indices; not a directly published quarterly tourist statistic.',dict(method='monthly_compound',expectedMonths=count,validMonths=len(values)))
  else:
   data=json.loads(payload)
   if data['daily_units']!={'time':'iso8601','temperature_2m_mean':'°C','precipitation_sum':'mm'} or urllib.parse.parse_qs(urllib.parse.urlsplit(entry['url']).query).get('models')!=['era5'] or data.get('timezone')!='Europe/Kyiv':raise ValueError('Unsupported weather model/units')
   daily=data['daily'];dates=daily['time'];expected=(dt.date.fromisoformat(end)-dt.date.fromisoformat(start)).days+1
   if dates!=[(dt.date.fromisoformat(start)+dt.timedelta(days=i)).isoformat() for i in range(expected)]:raise ValueError('Incomplete weather date axis')
   for indicator,field in [('temperature_mean','temperature_2m_mean'),('precipitation_sum','precipitation_sum')]:
    groups=collections.defaultdict(list)
    if len(daily[field])!=len(dates):raise ValueError('Weather length mismatch')
    for day,value in zip(dates,daily[field]):
     if value is not None and (not finite(value) or indicator=='precipitation_sum' and value<0):raise ValueError('Invalid weather value')
     for key in periods(day):groups[key].append(value)
    for (gran,begin,finish),values in groups.items():
     if finish>end:continue
     valid=[v for v in values if v is not None];complete=len(valid)==len(values)
     value=(math.fsum(valid)/len(valid) if indicator=='temperature_mean' else math.fsum(valid)) if complete else None
     add(entry['regionId'],indicator,gran,begin,finish,value,'ESTIMATED' if complete else 'MISSING',source,raw,meta,'Derived from ERA5 reanalysis estimates at a documented reference grid cell; no missing precipitation becomes zero.',dict(method='daily_mean' if indicator=='temperature_mean' else 'daily_sum',expectedDays=len(values),validDays=len(valid),requestedLatitude=entry['requestedLatitude'],requestedLongitude=entry['requestedLongitude'],gridLatitude=data['latitude'],gridLongitude=data['longitude'],coordinateMethod=entry['coordinateMethod'],reanalysis=True))
 # Direct reporting-coverage indicator, kept separate from target taxable days.
 target=json.loads((ROOT/'data/tax-dashboard-observations.json').read_text());source=target['sources'][0];sources[source['id']]=source;loaded={}
 for row in target['observations']:
  raw=ROOT/row['rawFile']
  if raw not in loaded:loaded[raw]=json.loads(raw.read_text())
  snapshot=loaded[raw];region=next(r for r in json.loads((ROOT/'data/verified-dataset.json').read_text())['regions'] if r['id']==row['regionId']);label='Київ' if row['regionId']=='kyiv-city' else region['name'].replace(' область','')
  text=next(c['text'] for c in snapshot['rows'][label] if c['column']==2).split('\n')[0]
  if not re.fullmatch(r'[\d\s]+',text):raise ValueError('Rounded/missing tax-agent count')
  value=int(re.sub(r'\s','',text));add(row['regionId'],'reporting_tax_agents','quarterly',row['periodStart'],row['periodEnd'],value,'OBSERVED',source['id'],raw,{'url':snapshot['url'],'retrievedAt':snapshot['retrievedAt']},'Direct published tax-reporting agent count; lagged reporting coverage, not accommodation capacity.',dict(method='direct_column_2',upstreamLineage=row['upstreamLineage']))
 if context:
  from context_factors import build
  extra,origins,rows=build(context,ROOT,json.loads((ROOT/'data/verified-dataset.json').read_text())['regions']);definitions.update(extra);sources.update((x['id'],x) for x in origins);records+=rows
 keys=[(r['regionId'],r['indicator'],r['granularity'],r['periodStart']) for r in records]
 if len(keys)!=len(set(keys)):raise ValueError('Duplicate factor period')
 records.sort(key=lambda r:(r['regionId'],r['indicator'],r['granularity'],r['periodStart']))
 output={'methodVersion':VERSION,'definitions':definitions,'sources':list(sources.values()),'records':records,'qualityFindings':findings,'manifest':str(manifest_path.relative_to(ROOT)),'limitations':['Explanatory records do not represent tourist counts.','ERA5 is estimated grid-cell weather, not observed oblast-wide weather.','Aggregation is labelled ESTIMATED/derived; raw observations remain intact.','Historical release timing/revision vintages are not fully known; no real-time backtest claim.']}
 version=hashlib.sha256(json.dumps(output,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()).hexdigest();output['version']=version
 for i,row in enumerate(records):row['id']=hashlib.sha256(f"{version}|{row['regionId']}|{row['indicator']}|{row['granularity']}|{row['periodStart']}".encode()).hexdigest()
 folder=ROOT/'data/factors';folder.mkdir(exist_ok=True);raw=json.dumps(output,ensure_ascii=False,indent=2)+'\n';path=folder/(version+'.json')
 if path.exists() and path.read_text()!=raw:raise ValueError('Factor version collision')
 path.write_text(raw);(ROOT/'data/factors-dataset.json').write_text(raw)
 summary={'version':version,'records':len(records),'statusCounts':dict(collections.Counter(r['status'] for r in records)),'indicatorCounts':dict(collections.Counter(r['indicator'] for r in records)),'sources':len(sources),'manifest':str(manifest_path.relative_to(ROOT))};(ROOT/'docs/v2/factor-coverage.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2));print(json.dumps(summary,indent=2))
if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--manifest',required=True);parser.add_argument('--context');args=parser.parse_args();main(args.manifest,args.context)
