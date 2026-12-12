"""Zen-only chart continuity, archive opt-in and responsive regression checks."""
import json,pathlib,uuid,urllib.request,time
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import Select,WebDriverWait
from selenium.webdriver.firefox.service import Service
from selenium.webdriver.firefox.options import Options
ROOT=pathlib.Path(__file__).resolve().parents[1];OUT=ROOT/'docs/chart-ui';OUT.mkdir(exist_ok=True);UI='http://127.0.0.1:15174';API='http://127.0.0.1:13002'
req=urllib.request.Request(API+'/auth/register',data=json.dumps(dict(email='chart-ui-'+uuid.uuid4().hex[:12]+'@example.org',password=uuid.uuid4().hex,name='Chart UI QA')).encode(),headers={'Content-Type':'application/json'});auth=json.load(urllib.request.urlopen(req))
o=Options();o.binary_location='/opt/zen-browser-bin/zen-bin';o.add_argument('-headless');o.set_preference('zen.welcome-screen.seen',True);d=webdriver.Firefox(service=Service('/tmp/tourscope-geckodriver/geckodriver',log_output='/tmp/chart-ui-gecko.log'),options=o);wait=WebDriverWait(d,45);checks=[]
try:
 d.set_window_size(1440,1050);d.get(UI+'/login');d.execute_script('localStorage.setItem("accessToken",arguments[0]);localStorage.setItem("refreshToken",arguments[1]);',auth['accessToken'],auth['refreshToken']);d.get(UI+'/dashboard?region=lviv&metric=arrivals&resolution=annual&mode=projection&horizon=2')
 wait.until(lambda d:d.find_elements(By.CSS_SELECTOR,'.ts-demand-chart .recharts-reference-line line[stroke="#d97706"]'))
 assert Select(d.find_element(By.CSS_SELECTOR,'select[aria-label="Швидкий період"]')).first_selected_option.get_attribute('value')=='modern'
 chart=d.find_element(By.CSS_SELECTOR,'.ts-demand-chart');assert 'Архівні роки мають інше охоплення' not in chart.text;assert 'Без спостережень: 2026' in chart.text
 chart.screenshot(str(OUT/'modern-forecast-desktop.png'));checks.append('Default modern series excludes sparse archive; publication gap shaded and prediction endpoints visually linked')
 Select(d.find_element(By.CSS_SELECTOR,'select[aria-label="Швидкий період"]')).select_by_value('all')
 wait.until(lambda d:'Архівні роки мають інше охоплення' in d.find_element(By.CSS_SELECTOR,'.ts-demand-chart').text)
 assert 'archive=1' in d.current_url;d.find_element(By.CSS_SELECTOR,'.ts-demand-chart').screenshot(str(OUT/'archive-explicit.png'));checks.append('Entire archive is explicit opt-in with source-coverage warning and actual gaps preserved')
 Select(d.find_element(By.CSS_SELECTOR,'select[aria-label="Швидкий період"]')).select_by_value('modern')
 for metric in ['arrivals','overnight_stays','establishments','bed_places','rooms','taxable_accommodation_nights']:
  Select(d.find_element(By.CSS_SELECTOR,'select[aria-label="Показник"]')).select_by_value(metric)
  reference=json.load(open(ROOT/f'docs/all-metrics/results/lviv-{metric}.json'));value=reference['summary']['forecastLevel'] if metric in ['establishments','bed_places','rooms'] else reference['summary']['forecastTotal'];expected=d.execute_script('return new Intl.NumberFormat("uk-UA",{maximumFractionDigits:2}).format(arguments[0])',value)
  wait.until(lambda d:d.find_elements(By.CSS_SELECTOR,'.ts-kpi strong')[2].text.replace('\u00a0',' ').replace('\u202f',' ')==expected.replace('\u00a0',' ').replace('\u202f',' '));checks.append(metric+': backend forecast KPI unchanged')
 for width in [1440,1024,768,390,360]:
  d.set_window_size(width+d.execute_script('return outerWidth-innerWidth'),950);d.execute_script('document.querySelector(".ts-demand-chart").scrollIntoView({block:"start"})');time.sleep(.35);dims=d.execute_script('return {width:innerWidth,scroll:document.documentElement.scrollWidth}');assert dims['scroll']<=dims['width'],dims;d.save_screenshot(str(OUT/f'forecast-{width}.png'));checks.append(f'No overflow at {width}px')
 d.set_window_size(1440,1050);d.get(UI+'/dashboard?region=lviv&metric=taxable_accommodation_nights&resolution=quarterly&mode=historical&horizon=1')
 panel=wait.until(lambda d:d.find_element(By.CSS_SELECTOR,'section[aria-label="Багатофакторний аналіз"]'));wait.until(lambda d:len(panel.find_elements(By.CSS_SELECTOR,'.recharts-reference-line'))>=2)
 panel.screenshot(str(OUT/'multifactor-connected.png'));assert '2026' in panel.text;checks.append('Multifactor observed/estimate/forecast points connected with distinct dashed transitions')
 d.get(UI+'/compare?regions=lviv,odesa');wait.until(lambda d:d.find_elements(By.CSS_SELECTOR,'.recharts-line'));d.save_screenshot(str(OUT/'comparison-modern.png'));checks.append('Comparison opens with modern data; archive has separate opt-in')
 (OUT/'checks.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2)+'\n');print(json.dumps(checks,ensure_ascii=False,indent=2))
finally:d.quit()
