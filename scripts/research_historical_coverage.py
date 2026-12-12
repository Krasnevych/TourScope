"""Capture official archival pages in Zen; no statistics inferred from link titles."""
import pathlib,json,datetime,hashlib,urllib.request,os
from selenium import webdriver
from selenium.webdriver.firefox.service import Service
from selenium.webdriver.firefox.options import Options
ROOT=pathlib.Path(__file__).resolve().parents[1];OUT=ROOT/'data/raw/history-expansion'/datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ');OUT.mkdir(parents=True,exist_ok=False)
o=Options();o.binary_location='/opt/zen-browser-bin/zen-bin';o.add_argument('-headless');o.set_preference('zen.welcome-screen.seen',True)
d=webdriver.Firefox(service=Service('/tmp/tourscope-geckodriver/geckodriver',log_output='/tmp/history-zen.log'),options=o);d.set_page_load_timeout(30)
urls={'dnipro-collective':'http://www.dneprstat.gov.ua/statinfo/tur/2020/tur5.shtml','dnipro-hotels':'http://www.dneprstat.gov.ua/statinfo/tur/tur3.shtml','vinnytsia-2014':'https://vn.ukrstat.gov.ua/index.php/statistical-information/-2014.html','lviv-tourism':'https://www.lv.ukrstat.gov.ua/ukr/themes/21/theme_21.php'}
try:
 for name,url in urls.items():
  try:
   d.get(url);result={'url':url,'finalUrl':d.current_url,'title':d.title,'retrievedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'text':d.execute_script('return document.body.innerText'),'tables':d.execute_script('return Array.from(document.querySelectorAll("table")).map(t=>Array.from(t.rows).map(r=>Array.from(r.cells).map(c=>c.innerText)))'),'links':d.execute_script('return Array.from(document.querySelectorAll("a[href]")).map(a=>({text:a.innerText,url:a.href})).filter(a=>a.text.trim())')}
   raw=d.page_source.encode();(OUT/(name+'.html')).write_bytes(raw);result['sha256']=hashlib.sha256(raw).hexdigest();(OUT/(name+'.json')).write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(name,result['title'],'tables',len(result['tables']),flush=True)
  except Exception as e:print(name,'FAILED',str(e)[:120],flush=True)
finally:d.quit()
url='https://stat.gov.ua/sdmx/workspaces/default:integration/registry/sdmx/2.1/data/DF_COLLECTIVE_ACCOM_FACILITIES/*.*._T._T.A/SSSU?startPeriod=2010&endPeriod=2014'
try:
 with urllib.request.urlopen(urllib.request.Request(url,headers={'Accept':'text/csv'}),timeout=60) as response:raw=response.read();meta={'url':url,'status':response.status,'bytes':len(raw),'sha256':hashlib.sha256(raw).hexdigest(),'retrievedAt':datetime.datetime.now(datetime.timezone.utc).isoformat()}
 (OUT/'sssu-2010-2014.csv').write_bytes(raw);(OUT/'sssu-2010-2014.metadata.json').write_text(json.dumps(meta,indent=2)+'\n');print('sssu',meta['status'],meta['bytes'])
except Exception as e:print('sssu archive query',str(e)[:180])
