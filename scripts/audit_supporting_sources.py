"""Public accessibility audit only. HTTP success does not imply verified dataset integration."""
import concurrent.futures,datetime,hashlib,json,pathlib,urllib.request
ROOT=pathlib.Path(__file__).resolve().parents[1];OUT=ROOT/'data/raw/v2/supporting';OUT.mkdir(parents=True,exist_ok=True)
SOURCES={
'regional-odesa':'https://od.ukrstat.gov.ua/stat_info/tyrizm/tyrizm1.htm',
'regional-lviv':'https://www.lv.ukrstat.gov.ua/',
'regional-vinnytsia':'https://vn.ukrstat.gov.ua/',
'municipal-lviv':'https://lviv.travel/ua/sustainable-tourism/turyzm-u-lvovi-2025-zvit',
'mobility-kyivstar':'https://kyivstar.ua/business',
'hotelmatrix':'https://hotelmatrix.report/',
'google-trends-api':'https://developers.google.com/search/apis/trends',
'google-trends':'https://trends.google.com/',
'rail-transport-hub':'https://transport-hub.mindev.gov.ua/',
'nbu-exchange':'https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?valcode=USD&date=20261211&json',
'open-meteo-archive-docs':'https://open-meteo.com/en/docs/historical-weather-api',
'iom-displacement':'https://dtm.iom.int/ukraine',
'official-reintegration':'https://minregion.gov.ua/en/reintegration',
}
def fetch(item):
 key,url=item;result={'id':key,'url':url,'retrievedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'integrated':False}
 try:
  with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'TourScope public source audit; academic research'}),timeout=20) as r:
   data=r.read(2_000_001);result.update(status=r.status,finalUrl=r.url,contentType=r.headers.get('Content-Type'),truncated=len(data)>2_000_000)
  if not result['truncated']:(OUT/(key+'.raw')).write_bytes(data);result.update(sha256=hashlib.sha256(data).hexdigest(),bytes=len(data))
 except Exception as e:result['error']=str(e)
 return result
if __name__=='__main__':
 with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:results=list(pool.map(fetch,SOURCES.items()))
 (OUT/'manifest.json').write_text(json.dumps(results,ensure_ascii=False,indent=2));print(json.dumps(results,ensure_ascii=False,indent=2))
