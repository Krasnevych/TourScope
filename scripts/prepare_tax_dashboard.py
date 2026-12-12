"""Normalize exact public-quarter tax cells. No revenue-to-tourist conversions or YTD differencing."""
import calendar,hashlib,json,pathlib,re,datetime
ROOT=pathlib.Path(__file__).resolve().parents[1]
LINEAGE='state-tax-service:tourism-tax-declarations'
def exact_count(text):
 value=text.split('\n')[0]
 if not re.fullmatch(r'[0-9\s\xa0\u202f]+',value):raise ValueError('Rounded, missing or invalid count cell: '+value)
 return int(re.sub(r'\s','',value))
def normalize(snapshot,raw_path):
 year,quarter=snapshot['year'],snapshot['quarter'];expected=f'0:{year-2023},1:{quarter}'
 if snapshot['selectedLeafIds']!=[expected]:raise ValueError('Non-independent or wrong quarter selection')
 roman=['I','II','III','IV'][quarter-1]
 if f'Дані за {roman} квартал {year} року' not in snapshot['periodLabel']:raise ValueError('Displayed period mismatch')
 headers={int(h['column']):h['text'] for h in snapshot['headers']}
 if 'Кількість діб' not in headers.get(3,'') or 'Кількість діб' not in headers.get(5,''):raise ValueError('Unsupported column schema')
 base=json.loads((ROOT/'data/verified-dataset.json').read_text());names={r['name'].replace(' область',''):r['id'] for r in base['regions']};names['Київ']='kyiv-city'
 start=f'{year}-{(quarter-1)*3+1:02}-01';end=f'{year}-{quarter*3:02}-{calendar.monthrange(year,quarter*3)[1]}'
 result=[]
 for ordinal,(name,cells) in enumerate(snapshot['rows'].items(),1):
  if name=='Область':continue
  if name not in names or names[name]=='ukraine-total':raise ValueError('Unsupported geographic row '+name)
  columns={c['column']:c['text'] for c in cells};domestic=exact_count(columns[3]);inbound=exact_count(columns[5]);region=names[name]
  result.append(dict(id=hashlib.sha256(f'{LINEAGE}|{region}|{start}|dashboard'.encode()).hexdigest(),regionId=region,metric='taxable_accommodation_nights',unit='count',periodStart=start,periodEnd=end,granularity='quarterly',value=domestic+inbound,status='OBSERVED',sourceId='dps-public-dashboard',sourceUrl=snapshot['url'],publicationDate=None,ingestedAt=snapshot['retrievedAt'],coverage='taxable_nonexempt_stays;legal_entities_and_individual_entrepreneurs;DPS_reported_region',methodologicalVersion='DPS-public-dashboard-independent-quarters',notes=f'Exact displayed domestic days {domestic} + inbound days {inbound}. Independent selected quarter; not cumulative revenue or unique tourists. Reported regional tax geography; destination-wide recreational coverage is not established. Publication vintage unavailable; snapshot retrieval is not publication date.',rawFile=raw_path,rawRow=ordinal,upstreamLineage=LINEAGE,isCumulative=False,qualityFlags=[]))
 if len({r['regionId'] for r in result})!=len(result):raise ValueError('Duplicate region')
 return result

def main():
 records=[];raw_files=[];quarters=[]
 capture_root=ROOT/'data/raw/v2/tax-public';selection=json.loads((capture_root/'current.json').read_text());selected=(capture_root/selection['directory']).resolve()
 if not selected.is_relative_to(capture_root.resolve()):raise ValueError('Unsafe selected snapshot path')
 for p in sorted(selected.glob('20??-q?.json')):
  meta=json.loads(p.with_suffix('.metadata.json').read_text());digest=hashlib.sha256(p.read_bytes()).hexdigest()
  if digest!=meta['sha256']:raise ValueError('Snapshot checksum mismatch')
  snapshot=json.loads(p.read_text());relative=str(p.relative_to(ROOT));rows=normalize(snapshot,relative)
  if len(rows)!=25:raise ValueError('Incomplete public capture; expected 25 published regional rows')
  records.extend(rows);quarters.append({'year':snapshot['year'],'quarter':snapshot['quarter'],'regions':len(rows)});raw_files.append(dict(path=relative,sha256=digest,url=snapshot['url']))
 if len(quarters)!=selection['expectedQuarters']:raise ValueError('Incomplete selected capture run')
 if not records:raise ValueError('No public quarter snapshots')
 source=dict(id='dps-public-dashboard',name='ДПС — аналітика туристичного збору, квартальні доби розміщення',url=records[0]['sourceUrl'],datasetId='DPS public Power BI; independent year/quarter hierarchy; visible exact domestic/inbound day cells',retrievedAt=max(o['ingestedAt'] for o in records),publicationDate=None,license='Public dashboard accessible without authentication; dataset-specific reuse license not confirmed. Retain official attribution; no implied license grant.',methodology='Public rendered table in Zen. One independent quarter selected and verified through visible period title and hierarchy. Total taxable days = exact domestic + inbound day counts. No cumulative differencing. Tax geography is source-reported; not comprehensive recreational visitors.',limitations=['Taxable accommodation days are not unique tourists, all overnight stays or recreational trips.','Exempt accommodation days are excluded; businesses include legal entities and individual entrepreneurs.','Regional allocation follows the public tax dashboard; a complete destination-location methodology has not been confirmed.','Snapshots are revised-data vintages; original publication dates and historical revision timelines are unavailable.','Crimea and Sevastopol are retained geographically but have no separately published rows. Explicit displayed zero is retained as a tax observation, not proof of no tourism.','Rounded monetary cells, tax rates, taxpayer and establishment counts are not converted into tourist counts.','Latest direct dashboard vintage supersedes overlapping DART republications for the same upstream quarters; older files and revision differences remain preserved.'],rawFiles=raw_files,upstreamLineage=LINEAGE)
 previous=json.loads((ROOT/'data/additional-observations.json').read_text());lookup={(o['regionId'],o['periodStart']):o for o in records};revisions=[dict(regionId=o['regionId'],periodStart=o['periodStart'],earlierValue=o['value'],currentValue=lookup[(o['regionId'],o['periodStart'])]['value'],earlierSource=o['sourceId'],currentSource='dps-public-dashboard') for o in previous['observations'] if (o['regionId'],o['periodStart']) in lookup and o['value']!=lookup[(o['regionId'],o['periodStart'])]['value']]
 output=dict(sources=[source],observations=records,quarterCoverage=quarters,revisionDifferences=revisions,selectionPolicy='Current direct DPS quarterly snapshot preferred over overlapping older DART republications from the same upstream declarations; never sum both. National DART release remains independently attributed.')
 output['version']=hashlib.sha256(json.dumps(output,sort_keys=True,ensure_ascii=False).encode()).hexdigest();(ROOT/'data/tax-dashboard-observations.json').write_text(json.dumps(output,ensure_ascii=False,indent=2)+'\n');print(json.dumps({'observations':len(records),'quarters':quarters,'revisionDifferences':len(revisions)},indent=2))
if __name__=='__main__':main()
