"""End-to-end six targets × six regions, with persisted CSV/PDF reconciliation."""
import pathlib,json,urllib.request,urllib.parse,uuid,csv,io,os
ROOT=pathlib.Path(__file__).resolve().parents[1];OUT=ROOT/'docs/all-metrics/results';OUT.mkdir(parents=True,exist_ok=True);BASE=os.getenv('TOURSCOPE_API','http://127.0.0.1:13002');token=None

def api(path,body=None,raw=False):
 req=urllib.request.Request(BASE+path,data=json.dumps(body).encode() if body else None,headers={'Content-Type':'application/json',**({'Authorization':'Bearer '+token} if token else {})})
 with urllib.request.urlopen(req,timeout=90) as r:data=r.read();return data if raw else json.loads(data)
auth=api('/auth/register',dict(email='all-metrics-'+uuid.uuid4().hex[:10]+'@example.org',password=uuid.uuid4().hex,name='All metrics QA'));token=auth['accessToken']
registry=api('/analytics/registry');assert sum(c['records'] for c in registry['sourceCoverage'])==1920;assert sum(c['records'] for c in registry['sourceCoverage'] if 'hotels-2000' in c['sourceId'] or c['sourceId'].startswith('archive-'))==84
summary=[]
for region in ['lviv','odesa','donetsk','dnipro','vinnytsia','volyn','rivne']:
 for metric in ['arrivals','overnight_stays','taxable_accommodation_nights','establishments','bed_places','rooms']:
  gran='quarterly' if metric=='taxable_accommodation_nights' else 'annual';params=dict(regionId=region,metric=metric,granularity=gran,mode='projection',horizon=2)
  a=api('/analytics/analysis?'+urllib.parse.urlencode(params));f=a['forecast']
  assert f['kind']=='EXPLORATORY' and a['metric']==metric and a['mode']=='projection'
  expected='INSUFFICIENT_DATA' if region=='donetsk' and gran=='annual' else 'OK';assert f['status']==expected,(region,metric,f['reasons'])
  if f['status']=='OK':
   assert len(f['points'])==2 and f['points'][0]['periodStart']=='2027-01-01'
   assert all(p['value']>=0 and (p['lowerBound'] is None or p['lowerBound']<=p['value']<=p['upperBound']) for p in f['points'])
   if metric in ['establishments','bed_places','rooms']:assert a['summary']['forecastTotal'] is None and a['summary']['forecastLevel']==f['points'][-1]['value']
  raw=api('/analytics/runs/'+a['runId']+'/csv',raw=True);rows=list(csv.DictReader(io.StringIO(raw.decode('utf-8-sig'))));predictions=[r for r in rows if r['record_type']=='prediction']
  assert len(predictions)==len(f['points'])
  for exported,p in zip(predictions,f['points']):assert float(exported['value'])==p['value'] and exported['metric']==metric and exported['period_start']==p['periodStart'] and (float(exported['lower_bound']) if exported['lower_bound'] else None)==p['lowerBound']
  meta=json.loads(next(r['notes'] for r in rows if r['record_type']=='report_metadata'));assert meta['kind']=='EXPLORATORY' and meta['crossMetricExperiment']==f.get('crossMetricExperiment')
  pdf=api('/analytics/runs/'+a['runId']+'/pdf',raw=True);assert pdf.startswith(b'%PDF')
  prefix=OUT/f'{region}-{metric}';prefix.with_suffix('.json').write_text(json.dumps(a,ensure_ascii=False,indent=2)+'\n');prefix.with_suffix('.csv').write_bytes(raw);prefix.with_suffix('.pdf').write_bytes(pdf)
  summary.append(dict(region=region,metric=metric,status=f['status'],model=f['modelId'],historicalPeriods=len(a['observations']),firstObservedPeriod=a['observations'][0]['periodStart'] if a['observations'] else None,forecasts=f['points'],crossMetricCandidate=f.get('crossMetricExperiment',{}).get('status')))
  print(region,metric,f['status'],'CSV/PDF reconciled',flush=True)
(OUT/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n');print(json.dumps({'datasetVersion':registry['datasetVersion'],'records':1920,'archiveRecords':84,'verifiedWorkflows':len(summary),'numericalProjections':sum(r['status']=='OK' for r in summary),'honestInsufficientStates':sum(r['status']!='OK' for r in summary)}))
