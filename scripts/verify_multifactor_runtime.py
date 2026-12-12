"""Authenticated live API/database-backed report consistency; no browser dependency."""
import json,urllib.request,urllib.error,uuid,csv,io,pathlib,os,math
ROOT=pathlib.Path(__file__).resolve().parents[1];BASE=os.getenv('TOURSCOPE_API','http://127.0.0.1:13002');OUT=ROOT/'docs/v2/multifactor-results'
token=None

def request(path,body=None,raw=False):
 headers={'Content-Type':'application/json'}
 if token:headers['Authorization']='Bearer '+token
 req=urllib.request.Request(BASE+path,data=json.dumps(body).encode() if body is not None else None,headers=headers)
 with urllib.request.urlopen(req,timeout=90) as response:
  data=response.read();return data if raw else json.loads(data)
auth=request('/auth/register',dict(email='mf-'+uuid.uuid4().hex[:12]+'@example.org',password=uuid.uuid4().hex,name='Multifactor QA'));token=auth['accessToken'];checks=[]
catalog=request('/analytics/registry')['factorCatalog'];assert catalog['records']==3266 and sum(c['records'] for c in catalog['coverage'])==3266
checks.append('Separate factor catalog counts reconcile to 3266; target observation counts are not inflated')
for region in ['lviv','odesa','donetsk','dnipro','vinnytsia','volyn']:
 query='?regionId='+region+'&metric=taxable_accommodation_nights&granularity=quarterly'
 factors=request('/analytics/factors'+query);assert factors['records'] and all(f['regionId'] in [region,'ukraine-total'] for f in factors['records'])
 run=request('/analytics/multifactor'+query)
 raw=request('/analytics/multifactor-runs/'+run['runId']+'/csv',raw=True)
 persisted=request('/analytics/multifactor-runs/'+run['runId']);assert persisted['modes']==run['modes']
 rows=list(csv.DictReader(io.StringIO(raw.decode('utf-8-sig'))));assert rows and all(len(r)==24 for r in rows)
 for m in run['modes']:
  p=m['point']
  if not p:continue
  exported=next(r for r in rows if r['role']==m['mode'])
  assert float(exported['value'])==p['value'];assert float(exported['lower_bound'])==p['lowerBound'];assert float(exported['upper_bound'])==p['upperBound'];assert exported['status']==p['status'];assert exported['model_id']==m['modelId']
  assert p['lowerBound']<=p['value']<=p['upperBound'] and p['lowerBound']>=0
  assert p['periodStart']=='2027-01-01' if m['mode']=='forecast' else p['periodEnd']=='2026-09-30'
 for r in rows:
  assert r['factor_version']==run['factorVersion'] and r['run_id']==run['runId'] and r['dataset_version']==persisted['datasetVersion'] and r['as_of']==run['asOf']
  assert json.loads(r['model_evaluations'])[0]['evaluations']==run['modes'][0]['evaluations']
 for f in factors['records']:
  if f['granularity']!='quarterly':continue
  r=next(r for r in rows if r['role']=='context_factor' and r['region_id']==f['regionId'] and r['metric']==f['indicator'] and r['period_start']==f['periodStart'])
  assert (float(r['value']) if r['value'] else None)==f['value']
 (OUT/(region+'-live.json')).write_text(json.dumps(run,ensure_ascii=False,indent=2)+'\n');(OUT/(region+'-live.csv')).write_bytes(raw)
 checks.append(region+': factors/API/persisted CSV numeric equality, correct status/units/dates/intervals')
# View filters scope the exported history, never the training data or predicted magnitude.
view=request('/analytics/multifactor?regionId=volyn&metric=taxable_accommodation_nights&granularity=quarterly&from=2025-01-01&to=2025-12-31')
assert [m['point'] for m in view['modes']]==[m['point'] for m in run['modes']]
viewrows=list(csv.DictReader(io.StringIO(request('/analytics/multifactor-runs/'+view['runId']+'/csv',raw=True).decode('utf-8-sig'))))
assert len([r for r in viewrows if r['role']=='target'])==4
assert all(r['period_start']>='2025-01-01' for r in viewrows if r['role']=='context_factor')
checks.append('Historical view/export filters agree and cannot alter full-history model predictions')
# Real user isolation: a second account cannot retrieve another user's run.
other=request('/auth/register',dict(email='mf-other-'+uuid.uuid4().hex[:10]+'@example.org',password=uuid.uuid4().hex,name='Isolation QA'));token=other['accessToken']
try:request('/analytics/multifactor-runs/'+run['runId']+'/csv',raw=True);raise AssertionError('Cross-user export allowed')
except urllib.error.HTTPError as e:assert e.code==404
checks.append('Persisted multifactor export requires owning authenticated user')
for query in ['?regionId=lviv&metric=arrivals&granularity=annual','?regionId=unknown&metric=taxable_accommodation_nights&granularity=quarterly']:
 try:request('/analytics/multifactor'+query);raise AssertionError('Invalid target accepted')
 except urllib.error.HTTPError as e:assert e.code==400
checks.append('Unsupported metric and unknown region rejected; no overnight-to-arrivals conversion')
(OUT/'runtime-checks.json').write_text(json.dumps({'api':BASE,'checks':checks},ensure_ascii=False,indent=2)+'\n');print(json.dumps(checks,ensure_ascii=False,indent=2))
