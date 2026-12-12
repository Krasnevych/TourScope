"""Zen-only review against the supplied Rivne screenshot and forecast fallback behavior."""
import json,pathlib,uuid,urllib.request,time
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait,Select
from selenium.webdriver.firefox.service import Service
from selenium.webdriver.firefox.options import Options
ROOT=pathlib.Path(__file__).resolve().parents[1];OUT=ROOT/'docs/forecast-refinement';OUT.mkdir(exist_ok=True);API='http://127.0.0.1:13002';UI='http://127.0.0.1:15174'
req=urllib.request.Request(API+'/auth/register',data=json.dumps(dict(email='refinement-'+uuid.uuid4().hex[:10]+'@example.org',password=uuid.uuid4().hex,name='Forecast refinement QA')).encode(),headers={'Content-Type':'application/json'});auth=json.load(urllib.request.urlopen(req));headers={'Authorization':'Bearer '+auth['accessToken']}
r=json.load(urllib.request.urlopen(urllib.request.Request(API+'/analytics/analysis?regionId=rivne&metric=overnight_stays&granularity=annual&mode=projection&horizon=2&from=2015-01-01',headers=headers)))
assert r['forecast']['modelId']=='drift' and r['forecast']['points'][1]['value']>r['forecast']['points'][0]['value'];(OUT/'rivne-live.json').write_text(json.dumps(r,ensure_ascii=False,indent=2)+'\n')
registry=json.load(urllib.request.urlopen(urllib.request.Request(API+'/analytics/registry',headers=headers)));assert sum(c['records'] for c in registry['sourceCoverage'])==1920
opts=Options();opts.binary_location='/opt/zen-browser-bin/zen-bin';opts.add_argument('-headless');opts.set_preference('zen.welcome-screen.seen',True);d=webdriver.Firefox(service=Service('/tmp/tourscope-geckodriver/geckodriver',log_output='/tmp/forecast-refinement-gecko.log'),options=opts);wait=WebDriverWait(d,60);checks=[]
try:
 d.set_window_size(1920,1100);d.get(UI+'/login');d.execute_script('localStorage.setItem("accessToken",arguments[0]);localStorage.setItem("refreshToken",arguments[1]);',auth['accessToken'],auth['refreshToken']);d.get(UI+'/dashboard?region=rivne&metric=overnight_stays&resolution=annual&mode=forecast&horizon=2')
 wait.until(lambda d:'mode=projection' in d.current_url)
 wait.until(lambda d:'тренд' in d.find_element(By.CSS_SELECTOR,'.ts-forecast-meta').text)
 assert not d.find_elements(By.CSS_SELECTOR,'.ts-forecast-limitation')
 assert 'Для цієї області недостатньо актуальних спостережень для надійного прогнозу.' not in d.find_element(By.TAG_NAME,'body').text
 assert 'Чому прогноз недоступний?' not in d.find_element(By.TAG_NAME,'body').text
 chart=d.find_element(By.CSS_SELECTOR,'.ts-demand-chart');chart.screenshot(str(OUT/'rivne-desktop.png'));checks.append('Strict calibration shortage automatically opens approximate forecast; blocking banner removed')
 lines=chart.find_elements(By.CSS_SELECTOR,'g.recharts-line');dots=lines[-1].find_elements(By.CSS_SELECTOR,'circle.recharts-dot');assert len(dots)==2 and float(dots[1].get_attribute('cy'))<float(dots[0].get_attribute('cy'));checks.append('Rivne forecast visibly follows the backtested upward trend, with exactly two authoritative prediction points')
 for width in [1440,1024,768,390,360]:
  d.set_window_size(width+d.execute_script('return outerWidth-innerWidth'),950);d.execute_script('document.querySelector(".ts-demand-chart").scrollIntoView({block:"start"})');time.sleep(.3);dims=d.execute_script('return {width:innerWidth,scroll:document.documentElement.scrollWidth}');assert dims['scroll']<=dims['width'],dims;d.save_screenshot(str(OUT/f'forecast-{width}.png'));checks.append(f'No horizontal overflow at {width}px')
 Select(d.find_element(By.CSS_SELECTOR,'select[aria-label="Регіон"]')).select_by_value('donetsk');wait.until(lambda d:'Низька надійність' in d.find_element(By.CSS_SELECTOR,'.ts-forecast-meta').text);assert not d.find_elements(By.CSS_SELECTOR,'.ts-forecast-limitation');checks.append('Missing current Donetsk annual observations retain compact disclosure without fabricated values or blocking banner')
 (OUT/'zen-checks.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2)+'\n');print(json.dumps(checks,ensure_ascii=False,indent=2))
finally:d.quit()
