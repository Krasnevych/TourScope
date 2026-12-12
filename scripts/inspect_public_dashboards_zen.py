"""Read-only public dashboard inspection, Zen only. No private API/restricted export access."""
import pathlib,json,time,os
from selenium import webdriver
from selenium.webdriver.firefox.service import Service
from selenium.webdriver.firefox.options import Options
ROOT=pathlib.Path(__file__).resolve().parents[1];OUT=ROOT/'docs/v2/source-evidence';OUT.mkdir(parents=True,exist_ok=True)
o=Options();o.binary_location=os.getenv('ZEN_BINARY','/opt/zen-browser-bin/zen-bin');o.add_argument('-headless');o.set_preference('zen.welcome-screen.seen',True)
d=webdriver.Firefox(service=Service(os.getenv('GECKODRIVER','/tmp/tourscope-geckodriver/geckodriver'),log_output='/tmp/tourscope-source-gecko.log'),options=o);d.set_page_load_timeout(35);d.set_window_size(1500,1100)
try:
 for name in ['tax-powerbi','ministry-looker']:
  url=json.loads((ROOT/f'data/raw/v2/{name}.html.metadata.json').read_text())['url']
  error=None
  try:d.get(url);time.sleep(12)
  except Exception as e:error=str(e)[:500]
  d.save_screenshot(str(OUT/(name+'-zen.png')))
  text=d.execute_script('return document.body.innerText')
  (OUT/(name+'-zen.json')).write_text(json.dumps({'url':url,'finalUrl':d.current_url,'title':d.title,'text':text,'error':error},ensure_ascii=False,indent=2))
  print(name,text[:1000],flush=True)
finally:d.quit()
