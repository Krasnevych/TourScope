"""V2 regression evidence from real authenticated API and identical CSV/JSON values."""
import urllib.request,urllib.parse,json,csv,io,pathlib,uuid,os
ROOT=pathlib.Path(__file__).resolve().parents[1];OUT=ROOT/'docs/v2/regional-results';OUT.mkdir(parents=True,exist_ok=True)
base=os.getenv('FLOWTRIP_API','http://127.0.0.1:13001');token=None

def call(path,body=None):
 headers={'Content-Type':'application/json'}
 if token:headers['Authorization']='Bearer '+token
 req=urllib.request.Request(base+path,data=json.dumps(body).encode() if body else None,headers=headers)
 with urllib.request.urlopen(req,timeout=120) as r:return r.read()
token=json.loads(call('/auth/register',{'email':'v2-'+uuid.uuid4().hex[:8]+'@example.org','password':uuid.uuid4().hex,'name':'V2 verification'}))['accessToken']
registry=json.loads(call('/analytics/registry'));assert sum(c['records'] for c in registry['sourceCoverage'])==1836;assert next(c for c in registry['sourceCoverage'] if c['sourceId']=='dps-public-dashboard')['records']==250;checks=[];summary=[]
for region in ['lviv','odesa','donetsk','dnipro','vinnytsia','volyn']:
 for metric,gran in [('arrivals','annual'),('overnight_stays','annual'),('taxable_accommodation_nights','quarterly')]:
  a=json.loads(call('/analytics/analysis?'+urllib.parse.urlencode(dict(regionId=region,metric=metric,granularity=gran,mode='forecast',horizon=1))))
  assert a['forecast']['status']=='INSUFFICIENT_DATA' and not a['forecast']['points']
  content=call('/analytics/runs/'+a['runId']+'/csv');rows=list(csv.DictReader(io.StringIO(content.decode('utf-8-sig'))));data=[r for r in rows if r['record_type']=='observation']
  assert len(data)==len(a['observations'])
  for r,o in zip(data,a['observations']):assert (float(r['value']) if r['value'] else None)==o['value'] and r['status']==o['status'] and r['metric']==metric
  metadata=json.loads(next(r['notes'] for r in rows if r['record_type']=='report_metadata'));assert metadata['intelligence']==a['intelligence'];assert metadata['summary']==a['summary']
  prefix=OUT/f'{region}-{metric}-{gran}';prefix.with_suffix('.json').write_text(json.dumps(a,ensure_ascii=False,indent=2));prefix.with_suffix('.csv').write_bytes(content);prefix.with_suffix('.pdf').write_bytes(call('/analytics/runs/'+a['runId']+'/pdf'))
  summary.append({'region':region,'metric':metric,'granularity':gran,'latestObservedPeriod':a['latestObservedPeriod'],'latestValue':a['summary']['latestValue'],'observedCount':sum(o['status']=='OBSERVED' for o in a['observations']),'forecastStatus':a['forecast']['status'],'modelVersion':a['forecast']['modelVersion'],'reasons':a['forecast']['reasons'],'evaluations':a['forecast']['evaluations']})
  checks.append(region+'/'+metric+': CSV equals backend observations, status, summary and intelligence; PDF exported')
for gran,metric in [('annual','arrivals'),('quarterly','taxable_accommodation_nights')]:
 m=json.loads(call('/analytics/map?'+urllib.parse.urlencode(dict(metric=metric,granularity=gran))));assert len(m['regions'])==28
 d=next(r for r in m['regions'] if r['regionId']=='donetsk');assert d['value']==(None if gran=='annual' else 28)
 (OUT/f'map-{gran}.json').write_text(json.dumps(m,ensure_ascii=False,indent=2))
comparison=json.loads(call('/analytics/compare?ids=lviv,donetsk&metric=arrivals&granularity=annual'));assert comparison['latestComparison']['period']=='2025-01-01';assert next(r for r in comparison['latestComparison']['values'] if r['regionId']=='donetsk')['value'] is None
checks.append('Comparison latest cards use one common backend period and preserve unavailable Donetsk as null')
checks.append('Common-period map retains all 27 ADM1 entities, Donetsk missing legal-entity annual demand and 28 directly reported Q2 taxable days remain separate')
(OUT/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2));(OUT/'checks.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2));print('\n'.join(checks));print('V2 RUNTIME PASSED: '+registry['datasetVersion'])
