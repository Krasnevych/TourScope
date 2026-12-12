"""Acquire immutable public factor snapshots. No zero fill, target generation or silent fallback.
Review manifest and run prepare_factors.py before selecting a dataset for production.
"""
import datetime as dt,hashlib,json,pathlib,time,urllib.request,urllib.parse,calendar
from zoneinfo import ZoneInfo
ROOT=pathlib.Path(__file__).resolve().parents[1]
def centroid(feature):
 g=feature['geometry'];polygons=[g['coordinates']] if g['type']=='Polygon' else g['coordinates']
 def area(ring):return sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(ring,ring[1:]))/2
 ring=max((p[0] for p in polygons),key=lambda r:abs(area(r)));a=area(ring)
 x=sum((p[0]+q[0])*(p[0]*q[1]-q[0]*p[1]) for p,q in zip(ring,ring[1:]))/(6*a)
 y=sum((p[1]+q[1])*(p[0]*q[1]-q[0]*p[1]) for p,q in zip(ring,ring[1:]))/(6*a)
 return round(y,5),round(x,5)
def fetch(url,path,headers=None):
 meta={'url':url,'retrievedAt':dt.datetime.now(dt.timezone.utc).isoformat()}
 try:
  with urllib.request.urlopen(urllib.request.Request(url,headers=headers or {}),timeout=60) as response:
   raw=response.read();meta.update(httpStatus=response.status,contentType=response.headers.get('Content-Type'),sha256=hashlib.sha256(raw).hexdigest(),bytes=len(raw))
  path.write_bytes(raw)
 except Exception as e:meta['error']=str(e)
 pathlib.Path(str(path)+'.metadata.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n')
 return meta

def main():
 today=dt.datetime.now(ZoneInfo('Europe/Kyiv')).date();end=dt.date(today.year,((today.month-1)//3)*3+1,1)-dt.timedelta(days=1)
 out=ROOT/'data/raw/factors'/dt.datetime.now(dt.timezone.utc).strftime('%Y%m%dT%H%M%SZ');out.mkdir(parents=True,exist_ok=False)
 dates={'start':'2015-01-01','end':end.isoformat()};entries=[]
 nbu='https://bank.gov.ua/NBU_Exchange/exchange_site?'+urllib.parse.urlencode(dict(start='20150101',end=end.strftime('%Y%m%d'),valcode='usd',sort='exchangedate',order='asc',json=''))
 meta=fetch(nbu,out/'nbu-usd.json');entries.append({'kind':'usd_uah','file':'nbu-usd.json',**meta});print('NBU',meta.get('httpStatus',meta.get('error')),flush=True)
 cpi='https://stat.gov.ua/sdmx/workspaces/default:integration/registry/sdmx/2.1/data/DF_PRICE_CHANGE_CONSUMER_GOODS_SERVICE/INDEX_CONSUMPRICE.PREV_MONTH.UA00000000000000000.0.M/SSSU?'+urllib.parse.urlencode(dict(startPeriod='2015-01',endPeriod=end.strftime('%Y-%m')))
 meta=fetch(cpi,out/'cpi.csv',{'Accept':'text/csv'});entries.append({'kind':'cpi_previous_month','file':'cpi.csv',**meta});print('CPI',meta.get('httpStatus',meta.get('error')),flush=True)
 targets=json.loads((ROOT/'data/tax-dashboard-observations.json').read_text());ids={o['regionId'] for o in targets['observations']}
 geometry=json.loads((ROOT/'frontend/src/assets/ukraine-adm1.json').read_text())
 for feature in geometry['features']:
  region=feature['properties']['regionId']
  if region not in ids:continue
  lat,lon=centroid(feature)
  url='https://archive-api.open-meteo.com/v1/archive?'+urllib.parse.urlencode(dict(latitude=lat,longitude=lon,start_date=dates['start'],end_date=dates['end'],daily='temperature_2m_mean,precipitation_sum',timezone='Europe/Kyiv',models='era5'))
  filename='weather-'+region+'.json';meta=fetch(url,out/filename);entries.append({'kind':'weather_grid_proxy','regionId':region,'requestedLatitude':lat,'requestedLongitude':lon,'coordinateMethod':'Planar centroid of largest ADM1 exterior ring; ERA5 nearest grid cell, not an oblast area mean','file':filename,**meta});print(region,meta.get('httpStatus',meta.get('error')),flush=True)
  time.sleep(6)  # Respect weighted free-API request limits for long historical queries.
 manifest={'createdAt':dt.datetime.now(dt.timezone.utc).isoformat(),'dates':dates,'entries':entries,'status':'ACQUIRED_REQUIRES_VALIDATION' if all('error' not in e for e in entries) else 'INCOMPLETE_SOURCE_FAILURE','publicationVintage':'latest retrieved; original historical publication vintages unavailable'}
 (out/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n');print('MANIFEST',str(out/'manifest.json'),manifest['status'],flush=True)
if __name__=='__main__':main()
