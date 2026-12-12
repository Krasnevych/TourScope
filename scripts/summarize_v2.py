"""Generate coverage and descriptive evaluation artifacts from verified release/run outputs."""
import json,pathlib,csv,collections,hashlib,io
ROOT=pathlib.Path(__file__).resolve().parents[1];OUT=ROOT/'docs/v2';base=json.loads((ROOT/'data/verified-dataset.json').read_text());extra=json.loads((ROOT/'data/additional-observations.json').read_text());direct=json.loads((ROOT/'data/tax-dashboard-observations.json').read_text());keys={(o['regionId'],o['periodStart'],o['metric'],o['granularity']) for o in direct['observations']};obs=base['observations']+[o for o in extra['observations'] if (o['regionId'],o['periodStart'],o['metric'],o['granularity']) not in keys]+direct['observations']
with (OUT/'data-coverage.csv').open('w',newline='') as f:
 w=csv.writer(f);w.writerow(['region_id','metric','granularity','period_start','period_end','status','value','source_id','quality_flags','coverage','publication_date'])
 for o in sorted(obs,key=lambda o:(o['regionId'],o['metric'],o['granularity'],o['periodStart'])):w.writerow([o.get(k) if k!='qualityFlags' else ';'.join(o.get(k,[])) for k in ['regionId','metric','granularity','periodStart','periodEnd','status','value','sourceId','qualityFlags','coverage','publicationDate']])
summary=json.loads((OUT/'regional-results/summary.json').read_text())
with (OUT/'model-evaluations.csv').open('w',newline='') as f:
 w=csv.writer(f);w.writerow(['region','metric','granularity','model','horizon','folds','mae','rmse','mase','wape','bias','baseline_mae','periods','interpretation'])
 for a in summary:
  for e in a['evaluations']:
   if not e['folds']:continue
   m=e['metrics'];w.writerow([a['region'],a['metric'],a['granularity'],e['modelId'],e['horizon'],e['folds'],m['mae'],m['rmse'],m['mase'],m['wape'],m['bias'],e['baselineMAE'],';'.join(e['periods']),'Revised-data historical hindcast; compare models only on identical periods; NOT current forecast accuracy'])
regions=[]
for region in ['lviv','odesa','donetsk','dnipro','vinnytsia','volyn']:
 old=pathlib.Path('/home/user/Downloads')/f'flowtrip-{region}-2015-01_2024-12-report.csv'
 raw=old.read_bytes() if old.exists() else b''
 text=raw.decode('utf-8-sig') if raw else '';r=list(csv.reader(io.StringIO(text)))
 oldavg=next((row[1] for row in r if row and row[0]=='Середній очікуваний попит'),None)
 current=[a for a in summary if a['region']==region]
 regions.append({'region':region,'originalFile':str(old),'originalSha256':hashlib.sha256(raw).hexdigest() if raw else None,'originalExpectedMonthlyDemandLabel':oldavg,'current':[{k:v for k,v in a.items() if k!='evaluations'} for a in current],'comparisonLimitation':'Original synthetic monthly forecasts mixed targets and were scaled; real annual arrivals/nights and quarterly taxable nights have incompatible populations/frequencies. No numeric forecast-error or growth claim between them is valid.'})
(OUT/'before-after.json').write_text(json.dumps(regions,ensure_ascii=False,indent=2))
counts={'records':len(obs),'statusCounts':dict(collections.Counter(o['status'] for o in obs)),'metrics':dict(collections.Counter(o['metric'] for o in obs)),'revisionFlagged':sum(bool(o.get('qualityFlags')) for o in obs),'directTaxRecords':len(direct['observations']),'retainedDartRecords':sum(o['sourceId']=='dart-tax-declarations' for o in obs)}
(OUT/'dataset-counts.json').write_text(json.dumps(counts,ensure_ascii=False,indent=2));print(json.dumps(counts,ensure_ascii=False,indent=2))
# Comparable retrospective candidate ranking, never relabelled a current forecast selection.
comparisons=[]
for a in summary:
 if a['metric']!='taxable_accommodation_nights':continue
 eligible=[e for e in a['evaluations'] if e['horizon']==1 and e['folds']>=4]
 common=sorted(set.intersection(*(set(e['periods']) for e in eligible))) if eligible else []
 candidates=[]
 for e in eligible:
  points=[p for p in e['validationPoints'] if p['period'] in common]
  if points:candidates.append({'modelId':e['modelId'],'mae':sum(abs(p['actual']-p['predicted']) for p in points)/len(points)})
 candidates.sort(key=lambda e:e['mae']);comparisons.append({'region':a['region'],'periods':common,'folds':len(common),'candidates':candidates,'bestRetrospectiveCandidate':candidates[0]['modelId'] if candidates else None,'currentProductionModel':None,'currentForecastStatus':a['forecastStatus'],'limitation':'Exploratory revised-data hindcast and model ranking on six common targets; no independent prospective accuracy claim, no current forecast across publication gap.'})
(OUT/'common-window-comparisons.json').write_text(json.dumps(comparisons,ensure_ascii=False,indent=2))
import statistics,itertools
region_ids=['lviv','odesa','donetsk','dnipro','vinnytsia','volyn'];series={r:[o['value'] for o in direct['observations'] if o['regionId']==r] for r in region_ids}
pairs=[{'a':a,'b':b,'observedTaxQuarterCorrelation':statistics.correlation(series[a],series[b])} for a,b in itertools.combinations(region_ids,2)]
(OUT/'regional-correlations.json').write_text(json.dumps({'metric':'taxable_accommodation_nights','period':'2024Q1–2026Q2','n':10,'meaning':'Observed quarterly source data, not forecasts. Descriptive correlation only; no causal or dissimilarity acceptance claim.','pairs':pairs},indent=2))
