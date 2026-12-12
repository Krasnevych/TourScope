"""Reproducible extraction of reviewed official hotel archives, never annual disaggregation."""
import pathlib,json,re,hashlib,datetime as dt
ROOT=pathlib.Path(__file__).resolve().parents[1];FOLDER='data/raw/history-expansion/2026-12-12/';P=ROOT/FOLDER

def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def prepare():
 sources=[];records=[];proofs=[]
 def source(id,name,url,files,method):
  s=dict(id=id,name=name,url=url,datasetId=id,retrievedAt=(json.loads((P/'dnipro-hotels.json').read_text())['retrievedAt'] if id.startswith('dnipro') else json.loads((P/'lviv-hotels-2010.pdf.metadata.json').read_text())['retrievedAt']),publicationDate=None,license='Public official publication; attribution required. Dataset-specific reuse terms not independently confirmed.',methodology=method,limitations=['Архів готелів та інших місць тимчасового проживання; охоплення вужче за сучасні колективні засоби розміщення.','Архівні значення не додаються до сучасного ряду з іншим охопленням при обчисленні порівнянного підсумку.','Пропущені роки не інтерполюються; довоєнні ряди не визначають поточний прогноз.'],rawFiles=[dict(path=FOLDER+f,sha256=digest(P/f),url=url) for f in files]);sources.append(s);return s
 def add(s,region,metric,years,values,raw,row,scale,locator):
  if len(years)!=len(values):raise ValueError('Archive year/value length mismatch')
  for year,text in zip(years,values):
   value=float(str(text).replace(',','.'))*scale
   if not value.is_integer() or value<0:raise ValueError('Invalid published count')
   key=f"{s['id']}|{region}|{metric}|{year}"
   records.append(dict(id=hashlib.sha256(key.encode()).hexdigest(),regionId=region,metric=metric,unit='count',periodStart=f'{year}-01-01',periodEnd=f'{year}-12-31',granularity='annual',value=value,status='OBSERVED',sourceId=s['id'],sourceUrl=s['url'],publicationDate=None,ingestedAt=s['retrievedAt'],coverage='historical_hotels_and_other_temporary_accommodation;'+('legal_entities' if region=='lviv' else 'population_not_specified_in_table'),methodologicalVersion='historical_hotel_survey_pre_collective_2011',notes=locator+('; published in thousands with one decimal, scaled by official factor 1000; rounded to hundreds, not precise individual counts' if scale==1000 else ''),rawFile=FOLDER+raw,rawRow=row,qualityFlags=['ARCHIVAL_SCOPE_CHANGE']+(['ROUNDED_SOURCE_HUNDREDS'] if scale==1000 else [])))
   proofs.append(dict(observationId=records[-1]['id'],sourceText=str(text),officialScale=scale,rawFile=FOLDER+raw,locator=locator))
 raw=json.loads((P/'dnipro-hotels.json').read_text());
 if 'dneprstat.gov.ua' not in raw['finalUrl'] or 'ДНІПРОПЕТРОВСЬКІЙ' not in raw['text']:raise ValueError('Wrong archived region page')
 tables=[t for t in raw['tables'] if t and t[0][1:]==[str(y) for y in range(2000,2011)] and len(t)==6]
 if len(tables)!=1:raise ValueError('Ambiguous hotel table')
 table=tables[0];s=source('dnipro-hotels-2000-2010','Дніпропетровськстат — готелі, 2000–2010',raw['url'],['dnipro-hotels.html','dnipro-hotels.json'],'Direct official hotel archive table; detailed institutional population not specified in this table. Published thousand-person guest counts scaled to counts with explicit rounding flag.')
 mapping=[(1,'establishments',1),(2,'rooms',1),(4,'bed_places',1),(5,'arrivals',1000)]
 for row,metric,scale in mapping:add(s,'dnipro',metric,list(range(2000,2011)),table[row][1:],'dnipro-hotels.json',row,scale,'Official hotel archive table; '+table[row][0])
 pdf='lviv-hotels-2010.pdf';txt='lviv-hotels-2010.txt';text=(P/txt).read_text();s=source('lviv-hotels-2000-2010','Львівстат — готельне господарство, збірник 2011 року','https://www.lv.ukrstat.gov.ua/ukr/publ/2011/ZB212010Y11_1.pdf',[pdf,txt,pdf+'.metadata.json'],'Machine-readable official publication, printed pages 24 and 36, legal-entity hotel tables 3.1 and 4.9; FOP chapter excluded.')
 years=[2000,2005,2007,2008,2009,2010];begin=text.index('3.1. Основні показники готельних закладів');section=text[begin:text.index('У міських поселеннях',begin)]
 patterns={'establishments':r'Кількість закладів, одиниць\s+([\d ]+)','bed_places':r'Одноразова місткість, місць\s+([\d ]+)','rooms':r'Кількість номерів на кінець року,\s*одиниць\s+([\d ]+)'}
 for metric,pattern in patterns.items():
  match=re.search(pattern,section)
  if not match:raise ValueError('Missing PDF hotel row '+metric)
  add(s,'lviv',metric,years,match[1].split(),txt,text[:begin+match.start()].count('\n')+1,1,'Publication printed p24, table 3.1, total legal-entity hotels')
 begin=text.index('4.9. Обслуговано приїжджих у готельних закладах');section=text[begin:text.index('4.10.',begin)];match=re.search(r'^Усього\s+([\d ]+)$',section,re.M)
 if not match:raise ValueError('Missing guest row')
 add(s,'lviv','arrivals',years,match[1].split(),txt,text[:begin+match.start()].count('\n')+1,1,'Publication printed p36, table 4.9, all guests in legal-entity hotels; not all recreational tourists')
 output=dict(sources=sources,observations=records,extractionProofs=proofs,limitations=['No annual-to-monthly disaggregation.','No overlap replacement: only 2000–2010 historical hotel population; current collective accommodation series retained.'])
 output['version']=hashlib.sha256(json.dumps(output,sort_keys=True,ensure_ascii=False).encode()).hexdigest();(ROOT/'data/historical-archive.json').write_text(json.dumps(output,ensure_ascii=False,indent=2)+'\n');print(json.dumps(dict(version=output['version'],observations=len(records),regions=['lviv','dnipro'],metrics=['arrivals','establishments','bed_places','rooms'],years=sorted(set(r['periodStart'][:4] for r in records))),indent=2))
if __name__=='__main__':prepare()
