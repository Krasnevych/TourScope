"""Import only non-overlapping 2011–2014 observations from an official publication."""
import pathlib,json,re,hashlib,datetime as dt,decimal
ROOT=pathlib.Path(__file__).resolve().parents[1];DIR='data/raw/history-expansion/2026-12-12-more/';folder=ROOT/DIR
pdf=folder/'lviv-accommodation-2017.pdf';txt=folder/'lviv-accommodation-2017.txt';meta=folder/'lviv-accommodation-2017.pdf.metadata.json'
url='https://www.lv.ukrstat.gov.ua/ukr/publ/2018/ZB2120180101.pdf'
if not meta.exists():meta.write_text(json.dumps(dict(url=url,retrievedAt=dt.datetime.fromtimestamp(pdf.stat().st_mtime,dt.timezone.utc).isoformat(),sha256=hashlib.sha256(pdf.read_bytes()).hexdigest()),indent=2)+'\n')
metadata=json.loads(meta.read_text());assert hashlib.sha256(pdf.read_bytes()).hexdigest()==metadata['sha256']
source=dict(id='archive-lviv-collective-2011-2014',name='Львівстат — колективні засоби розміщування, 2011–2014',url=url,datasetId='Tables 2.1, 2.3, 2.4, 2.7; 2018 publication',retrievedAt=metadata['retrievedAt'],publicationDate=None,license='Public official publication; retain attribution; dataset-specific reuse licensing not independently confirmed.',methodology='Published regional collective accommodation including legal entities and individual entrepreneurs; annual values 2011–2014 only. Thousand bed-days scaled by the official factor 1000 with rounded-source flag.',limitations=['Архів охоплює юросіб і ФОП; сучасний ряд юросіб має інше охоплення.','Опубліковані ночівлі округлені до 0,1 тисячі ліжко-днів; це не унікальні туристи.','Роки 2015–2017 з цього ширшого джерела не підмінюють сучасний ряд.'],rawFiles=[dict(path=DIR+p.name,sha256=hashlib.sha256(p.read_bytes()).hexdigest(),url=url) for p in [pdf,txt,meta]])
text=txt.read_text();records=[];proofs=[]
for table,nexttable,metric,scale in [('2.1','2.2','establishments',1),('2.3','2.4','bed_places',1),('2.4','2.5','arrivals',1),('2.7','2.8','overnight_stays',1000)]:
 start=re.search(r'^'+re.escape(table)+r'\.\s+',text,re.M).start();end=re.search(r'^'+re.escape(nexttable)+r'\.\s+',text[start:],re.M).start()+start;section=text[start:end];match=re.search(r'^\s*Усього\s+([\d, ]+)',section,re.M);values=match[1].split()
 if len(values)!=7 or any(str(y) not in section for y in range(2011,2018)):raise ValueError('Archive table/year layout changed')
 if metric=='overnight_stays' and not re.search(r'тис\.\s*ліжко',section):raise ValueError('Overnight units differ')
 for i,year in enumerate(range(2011,2015)):
  value=decimal.Decimal(values[i].replace(',','.'))*scale
  if value!=int(value) or value<0:raise ValueError('Invalid archived count')
  id=hashlib.sha256(f"{source['id']}|{metric}|{year}".encode()).hexdigest()
  records.append(dict(id=id,regionId='lviv',metric=metric,unit='count',periodStart=f'{year}-01-01',periodEnd=f'{year}-12-31',granularity='annual',value=int(value),status='OBSERVED',sourceId=source['id'],sourceUrl=url,publicationDate=None,ingestedAt=source['retrievedAt'],coverage='collective_accommodation;legal_entities_and_individual_entrepreneurs;pre2018_archive',methodologicalVersion='published_2018_legal_and_fop',notes=f'Official table {table}; regional collective accommodation including FOP, not modern legal-only coverage.'+(' Published thousand bed-days, precision 100 bed-days.' if scale==1000 else ''),rawFile=DIR+txt.name,rawRow=text[:start+match.start()].count('\n')+1,qualityFlags=['ARCHIVAL_SCOPE_CHANGE']+(['ROUNDED_SOURCE_HUNDREDS'] if scale==1000 else [])))
  proofs.append(dict(id=id,table=table,column=i,sourceText=values[i],scale=scale))
output=dict(sources=[source],observations=records,extractionProofs=proofs);output['version']=hashlib.sha256(json.dumps(output,ensure_ascii=False,sort_keys=True).encode()).hexdigest();(ROOT/'data/collective-archive.json').write_text(json.dumps(output,ensure_ascii=False,indent=2)+'\n');print(json.dumps(dict(records=len(records),version=output['version'],firstYear=2011,lastYear=2014,metrics=sorted(set(r['metric'] for r in records))),indent=2))
