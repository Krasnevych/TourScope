"""Zen-only metric switching and actual rendered projection/KPI QA."""
import json,pathlib,uuid,urllib.request,time
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import Select,WebDriverWait
from selenium.webdriver.firefox.service import Service
from selenium.webdriver.firefox.options import Options
ROOT=pathlib.Path(__file__).resolve().parents[1];OUT=ROOT/'docs/all-metrics/screenshots';OUT.mkdir(parents=True,exist_ok=True);API='http://127.0.0.1:13002';UI='http://127.0.0.1:15174'
req=urllib.request.Request(API+'/auth/register',data=json.dumps(dict(email='metric-zen-'+uuid.uuid4().hex[:10]+'@example.org',password=uuid.uuid4().hex,name='All metrics Zen QA')).encode(),headers={'Content-Type':'application/json'});auth=json.load(urllib.request.urlopen(req))
o=Options();o.binary_location='/opt/zen-browser-bin/zen-bin';o.add_argument('-headless');o.set_preference('zen.welcome-screen.seen',True)
d=webdriver.Firefox(service=Service('/tmp/tourscope-geckodriver/geckodriver',log_output='/tmp/all-metrics-gecko.log'),options=o);wait=WebDriverWait(d,60);checks=[]
try:
 d.set_window_size(1440,1100);d.get(UI+'/login');d.execute_script('localStorage.setItem("accessToken",arguments[0]);localStorage.setItem("refreshToken",arguments[1]);',auth['accessToken'],auth['refreshToken']);d.get(UI+'/dashboard?region=lviv&metric=arrivals&resolution=annual&mode=projection&horizon=2')
 for metric in ['arrivals','overnight_stays','establishments','bed_places','rooms','taxable_accommodation_nights']:
  select=wait.until(lambda d:d.find_element(By.CSS_SELECTOR,'select[aria-label="Показник"]'));Select(select).select_by_value(metric)
  reference=json.load(open(ROOT/f'docs/all-metrics/results/lviv-{metric}.json'));value=reference['summary']['forecastLevel'] if metric in ['establishments','bed_places','rooms'] else reference['summary']['forecastTotal']
  expected=d.execute_script('return new Intl.NumberFormat("uk-UA",{maximumFractionDigits:2}).format(arguments[0])',value)
  wait.until(lambda d:d.find_elements(By.CSS_SELECTOR,'.ts-kpi strong')[2].text.replace('\u00a0',' ').replace('\u202f',' ')==expected.replace('\u00a0',' ').replace('\u202f',' '))
  assert 'Орієнтовний прогноз' in d.find_element(By.CSS_SELECTOR,'[role="tab"][aria-selected="true"]').text
  assert d.find_element(By.CSS_SELECTOR,'.ts-chart-body').is_displayed()
  d.find_element(By.CSS_SELECTOR,'.ts-demand-chart').screenshot(str(OUT/(metric+'-desktop.png')));checks.append(metric+': selected metric, approximate forecast, authoritative KPI and visible chart')
 for width in [1440,1024,768,390,360]:
  d.set_window_size(width+d.execute_script('return outerWidth-innerWidth'),900);time.sleep(.3);d.execute_script('document.querySelector(".ts-demand-chart").scrollIntoView({block:"start"})');time.sleep(.2)
  dims=d.execute_script('return {width:innerWidth,scroll:document.documentElement.scrollWidth}');d.save_screenshot(str(OUT/f'projection-{width}.png'));assert dims['scroll']<=dims['width'],dims;checks.append(f'No page overflow at {width}px')
 Select(d.find_element(By.CSS_SELECTOR,'select[aria-label="Регіон"]')).select_by_value('donetsk');Select(d.find_element(By.CSS_SELECTOR,'select[aria-label="Показник"]')).select_by_value('arrivals')
 wait.until(lambda d:'Для цієї області недостатньо актуальних' in d.find_element(By.TAG_NAME,'body').text);checks.append('Donetsk annual missing-data state retained; no prewar extrapolation')
 (OUT/'checks.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2)+'\n');print(json.dumps(checks,ensure_ascii=False,indent=2))
finally:d.quit()
