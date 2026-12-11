"""Actual Nest -> PostgreSQL -> Python -> JSON/CSV/PDF integration verification.
Run only against an isolated validation deployment. No credentials are printed.
"""
import urllib.request,urllib.parse,urllib.error,json,csv,io,pathlib,uuid,hashlib,os
BASE=os.environ.get('FLOWTRIP_API','http://127.0.0.1:13001');ROOT=pathlib.Path(__file__).resolve().parents[1];OUT=ROOT/'docs/evidence/runtime';OUT.mkdir(parents=True,exist_ok=True)
checks=[]
def call(path,method='GET',body=None,token=None):
    headers={'Content-Type':'application/json'}
    if token:headers['Authorization']='Bearer '+token
    req=urllib.request.Request(BASE+path,data=json.dumps(body).encode() if body is not None else None,headers=headers,method=method)
    with urllib.request.urlopen(req,timeout=120) as r:return r.status,r.read(),r.headers

def expect_status(path,status,token=None):
    try:code,_,_=call(path,token=token)
    except urllib.error.HTTPError as e:code=e.code
    assert code==status,(path,code,status);checks.append(f'{path}: HTTP {status}')
expect_status('/analytics/registry',401)
email='validation-'+uuid.uuid4().hex[:10]+'@example.org';password='Validation-'+uuid.uuid4().hex
_,body,_=call('/auth/register','POST',{'email':email,'password':password,'name':'Перевірка TourScope'})
auth=json.loads(body);token=auth['accessToken']
_,raw,_=call('/analytics/registry',token=token);registry=json.loads(raw);assert len(registry['regions'])==28
expect_status('/analytics/analysis?regionId=not-a-region',404,token)
for path in ['/analytics/analysis?horizon=NaN','/analytics/analysis?horizon=0','/analytics/analysis?metric=tourists','/analytics/analysis?model=synthetic','/analytics/analysis?regionId=lviv&from=2025-01-01&to=2020-01-01']:
    expect_status(path,400,token)
regions=['lviv','odesa','donetsk','dnipro','vinnytsia','volyn'];analyses=[]
for region in regions:
    params=urllib.parse.urlencode(dict(regionId=region,metric='overnight_stays',granularity='annual',mode='forecast',horizon=1))
    _,body,_=call('/analytics/analysis?'+params,token=token);a=json.loads(body);analyses.append(a)
    assert len(a['observations'])==11
    assert a['latestObservedPeriod']==('2021-12-31' if region=='donetsk' else '2025-12-31')
    assert a['forecast']['status']=='INSUFFICIENT_DATA' and not a['forecast']['points']
    assert all(o['sourceId']=='sssu-accommodation' and o['unit']=='count' for o in a['observations'])
    assert [o['periodStart'] for o in a['observations']]==[f'{y}-01-01' for y in range(2015,2026)]
    for fmt in ['csv','pdf']:
        _,contents,headers=call(f"/analytics/runs/{a['runId']}/{fmt}",token=token)
        (OUT/f'tourscope-{region}-overnight_stays-annual.{fmt}').write_bytes(contents)
        if fmt=='pdf':assert contents.startswith(b'%PDF-') and headers['Content-Type'].startswith('application/pdf')
        else:
            rows=list(csv.DictReader(io.StringIO(contents.decode('utf-8-sig'))));observed=[r for r in rows if r['record_type']=='observation'];assert len(observed)==11
            assert not any(r['status']=='FORECAST' for r in rows)
            for r,o in zip(observed,a['observations']):
                assert r['status']==o['status'] and r['period_start']==o['periodStart']
                assert (float(r['value']) if r['value'] else None)==o['value']
            assert float(observed[-1]['value'])==a['summary']['latestValue'] if observed[-1]['value'] else a['summary']['latestValue']==306081
    (OUT/f'{region}-analysis.json').write_text(json.dumps(a,ensure_ascii=False,indent=2))
    checks.append(region+': real history, insufficient forecast, CSV numeric roundtrip, genuine PDF verified')
    _,_,_=call('/analytics/reports','POST',{'runId':a['runId'],'title':'Verified '+region},token)
# User ownership prevents another account from reading a saved run.
_,body,_=call('/auth/register','POST',{'email':'other-'+uuid.uuid4().hex[:10]+'@example.org','password':'Validation-'+uuid.uuid4().hex,'name':'Other validation account'});other=json.loads(body)['accessToken']
expect_status('/analytics/runs/'+analyses[0]['runId'],404,other)
_,body,_=call('/analytics/reports',token=token);saved=json.loads(body);assert len(saved)==6
call('/analytics/reports/'+saved[0]['id'],'DELETE',token=token)
expect_status('/regions/lviv/nights',404,token);expect_status('/forecasts/lviv',404,token)
for mode in ['nowcast','scenarios']:
    _,body,_=call('/analytics/analysis?regionId=lviv&mode='+mode,token=token);a=json.loads(body);assert a['forecast']['status']=='INSUFFICIENT_DATA' and not a['forecast']['points'];checks.append(mode+': explicit unsupported input state, no fabricated values')
_,body,_=call('/analytics/analysis?regionId=lviv&granularity=monthly',token=token);assert not json.loads(body)['observations']
_,body,_=call('/analytics/analysis?regionId=ukraine-total&granularity=monthly',token=token);assert len(json.loads(body)['observations'])==9
_,body,_=call('/analytics/compare?ids=lviv,odesa&metric=overnight_stays',token=token);assert len(json.loads(body)['analyses'])==2
# Real observations include 2021 and suppressed data remain null.
d=next(a for a in analyses if a['region']['id']=='donetsk');assert [(o['status'],o['value']) for o in d['observations'][-4:]]==[('SUPPRESSED',None),('SUPPRESSED',None),('MISSING',None),('MISSING',None)]
# Save a private validation-only login for optional Zen UI testing.
credentials=pathlib.Path('/tmp/flowtrip-validation-login.json');credentials.write_text(json.dumps({'email':email,'password':password}));credentials.chmod(0o600)
(OUT/'checks.json').write_text(json.dumps({'checks':checks,'regionCount':len(analyses),'datasetVersion':registry['datasetVersion'],'status':'passed'},indent=2));print('\n'.join(checks));print('RUNTIME VERIFICATION PASSED')
