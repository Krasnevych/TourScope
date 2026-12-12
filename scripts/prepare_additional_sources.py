"""Reproducible, hash-verified official publication import; no inferred tourist counts.
DART republishes DPS declarations: the shared lineage key prevents independent counting.
Quarterly direct observations are kept separate from H1 cumulative audit values.
"""
import datetime as dt,hashlib,html,json,pathlib,re
ROOT=pathlib.Path(__file__).resolve().parents[1]
LABELS={'Львівська':'lviv','Івано-Франківська':'ivano-frankivsk','м. Київ':'kyiv-city','Закарпатська':'zakarpattia','Київська':'kyiv-oblast','Дніпропетровська':'dnipro','Одеська':'odesa','Хмельницька':'khmelnytskyi','Полтавська':'poltava','Черкаська':'cherkasy','Рівненська':'rivne','Вінницька':'vinnytsia','Чернівецька':'chernivtsi','Волинська':'volyn','Житомирська':'zhytomyr','Харківська':'kharkiv','Тернопільська':'ternopil','Чернігівська':'chernihiv','Запорізька':'zaporizhzhia','Миколаївська':'mykolaiv','Сумська':'sumy','Кіровоградська':'kirovohrad'}
LINEAGE='state-tax-service:tourism-tax-declarations'
def content(filename):
 p=ROOT/'data/raw/v2'/filename;meta=json.loads(pathlib.Path(str(p)+'.metadata.json').read_text());raw=p.read_bytes()
 if hashlib.sha256(raw).hexdigest()!=meta['sha256']:raise ValueError('Raw publication hash mismatch')
 text=html.unescape(re.sub('<[^>]+>',' ',raw.decode('utf-8')));text=re.sub(r'\s+',' ',text)
 return text,meta

def extract_region_values(text):
 out={}
 for label,region in LABELS.items():
  matches=re.findall(r'(?<![\w-])'+re.escape(label)+r':\s*([\d\s\xa0]+)\s+ноч',text)
  if len(matches)!=1:raise ValueError(f'Expected one observation for {label}, got {len(matches)}')
  value=int(re.sub(r'\s','',matches[0]));out[region]=value
 return out

def deduplicate(records):
 chosen={}
 for r in records:
  key=(r['upstreamLineage'],r['regionId'],r['metric'],r['periodStart'],r['periodEnd'],r['coverage'])
  if key in chosen:
   if chosen[key]['value']!=r['value']:raise ValueError('Conflicting publications from one upstream lineage; source revision review required')
   continue
  chosen[key]=r
 return list(chosen.values())

def cumulative_increment(previous,current):
 """Only explicit cumulative, aligned-snapshot records may be differenced.
 This function is NOT used for DART releases because their revisions differ.
 """
 dimensions=['regionId','metric','unit','coverage','upstreamLineage','revisionVintage','cumulativeStart']
 if not previous.get('isCumulative') or not current.get('isCumulative'):raise ValueError('Cumulative semantics not confirmed')
 if any(not current.get(k) or current[k]!=previous.get(k) for k in dimensions):raise ValueError('Incompatible scope/vintage')
 if previous['periodEnd']>=current['periodEnd']:raise ValueError('Non-increasing cumulative periods')
 if current['value']<previous['value']:raise ValueError('Negative increment: revision/refund or scope change needs review')
 start=(dt.date.fromisoformat(previous['periodEnd'])+dt.timedelta(days=1)).isoformat()
 return {**current,'periodStart':start,'value':current['value']-previous['value'],'isCumulative':False,'status':'ESTIMATED','notes':'Derived period increment from same-vintage cumulative published totals; original records retained.'}

def main():
 q1,m1=content('dart-q1-2026.html');spring,m2=content('dart-spring-2026.html')
 q1text=q1.split('Перелік областей за кількістю ночівель')[1].split('Водночас')[0]
  # Explicit region rankings exclude the later community/city tables.
 h1start=spring.index('Рейтинг областей');q2start=spring.index('Рейтинг областей',h1start+1)
 h1=extract_region_values(spring[h1start:q2start]);q2=extract_region_values(spring[q2start:spring.index('Абсолютним лідером',q2start)])
 q1values=extract_region_values(q1text)
 records=[]
 for values,start,end,pub,filename,meta in [(q1values,'2026-01-01','2026-03-31','2026-06-18','dart-q1-2026.html',m1),(q2,'2026-04-01','2026-06-30','2026-09-01','dart-spring-2026.html',m2)]:
  for region,value in values.items():
   identity='|'.join([LINEAGE,region,'taxable_accommodation_nights',start,end])
   records.append(dict(id=hashlib.sha256(identity.encode()).hexdigest(),regionId=region,metric='taxable_accommodation_nights',unit='count',periodStart=start,periodEnd=end,granularity='quarterly',value=value,status='OBSERVED',sourceId='dart-tax-declarations',sourceUrl=meta['url'],publicationDate=pub,ingestedAt=meta['retrievedAt'],coverage='taxable_nonexempt_stays;legal_entities_and_individual_entrepreneurs;published_regional_totals',methodologicalVersion='DPS-tax-declarations-2026',notes='Published directly by DART from State Tax Service declarations. Taxable nights are not visitors, unique tourists or all accommodation nights. Earlier quarterly releases may differ due to revisions; do not combine with cumulative totals.',rawFile='data/raw/v2/'+filename,rawRow=list(values).index(region)+1,upstreamLineage=LINEAGE,isCumulative=False))
 # National Q1 is explicitly published; H1-minus-Q1 national is not manufactured.
 match=re.search(r'у І кварталі 2026 року ([\d ]+) туристичних ночівель',q1)
 if not match:raise ValueError('National Q1 observation missing')
 national={**records[0], 'id':hashlib.sha256((LINEAGE+'|ukraine-total|2026-Q1').encode()).hexdigest(),'regionId':'ukraine-total','value':int(match[1].replace(' ','')),'rawRow':0}
 records=deduplicate(records+[national])
 conflicts=[dict(regionId=r,publishedQ1=q1values[r],h1Cumulative=h1[r],publishedQ2=q2[r],impliedQ1=h1[r]-q2[r],difference=(h1[r]-q2[r])-q1values[r],resolution='Preserve direct published quarter values; no cumulative differencing; original releases may contain revisions or errors.') for r in LABELS.values() if h1[r]-q2[r]!=q1values[r]]
 source=dict(id='dart-tax-declarations',name='ДАРТ / ДПС — ночівлі зі сплатою туристичного збору',url=m2['url'],datasetId='DPS declarations republished by DART: 2026 Q1 and Q2',retrievedAt=max(m1['retrievedAt'],m2['retrievedAt']),publicationDate='2026-09-01',license='DART site states CC BY 4.0 unless otherwise indicated; retain attribution and tax-declaration lineage.',methodology='Direct published quarterly taxable-night regional rankings. H1 cumulative values excluded from additive series. Legal entities and entrepreneurs; exempt nights excluded.',limitations=['Not unique tourists, arrivals or all accommodation nights.','22 separately named oblast/city regions; Donetsk, Luhansk, Kherson, Crimea and Sevastopol not separately identified. Other-region totals not allocated.','Revisions/conflicts between earlier Q1 and later H1/Q2 publications are recorded; no silent reconciliation.','Two quarters are insufficient to estimate seasonal dynamics or validate a regional forecast.','Shares denominator: direct national Q1 observation; no invented national Q2 total.'],rawFiles=[dict(path='data/raw/v2/'+filename,sha256=meta['sha256'],url=meta['url']) for filename,meta in [('dart-q1-2026.html',m1),('dart-spring-2026.html',m2)]],upstreamLineage=LINEAGE)
 for row in records:
  if row['periodStart']=='2026-01-01' and any(c['regionId']==row['regionId'] for c in conflicts):
   row['qualityFlags']=['REVISION_CONFLICT']
   row['notes']+=' Earlier Q1 publication conflicts with the Q1 implied by later H1 minus direct Q2. Preserve the published observation; exclude unresolved values from cross-period totals and training.'
 output=dict(version=hashlib.sha256(json.dumps(source['rawFiles'],sort_keys=True).encode()).hexdigest(),sources=[source],observations=records,qualityFindings=conflicts,cumulativeAudit={r:dict(periodStart='2026-01-01',periodEnd='2026-06-30',value=v,isCumulative=True) for r,v in h1.items()})
 output['version']=hashlib.sha256(json.dumps({k:v for k,v in output.items() if k!='version'},sort_keys=True,ensure_ascii=False).encode()).hexdigest()
 (ROOT/'data/additional-observations.json').write_text(json.dumps(output,ensure_ascii=False,indent=2)+'\n')
 print(json.dumps({'observations':len(records),'directQuarterlyRegions':len(q1values),'conflicts':len(conflicts)},indent=2))
if __name__=='__main__':main()
