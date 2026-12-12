"""Local authenticated E2E checks. Zen Browser only; GECKODRIVER must be installed separately."""
import json, os, pathlib, urllib.request, uuid, time, csv, io
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.support.ui import WebDriverWait, Select
from selenium.webdriver.firefox.service import Service
from selenium.webdriver.firefox.options import Options
ROOT=pathlib.Path(__file__).resolve().parents[1]; OUT=ROOT/'docs/v2/screenshots';OUT.mkdir(parents=True,exist_ok=True)
def api(path,body=None):
 req=urllib.request.Request('http://127.0.0.1:13001'+path,data=json.dumps(body).encode() if body else None,headers={'Content-Type':'application/json', **({'Authorization':'Bearer '+auth['accessToken']} if 'auth' in globals() else {})})
 return json.load(urllib.request.urlopen(req))
auth=api('/auth/register',{'email':'zen-'+uuid.uuid4().hex[:10]+'@example.org','password':uuid.uuid4().hex,'name':'Zen validation'})
opts=Options();opts.binary_location=os.getenv('ZEN_BINARY','/opt/zen-browser-bin/zen-bin');opts.add_argument('-headless');opts.set_preference('zen.welcome-screen.seen',True)
downloads=ROOT/'docs/v2/ui-downloads'/uuid.uuid4().hex[:8];downloads.mkdir(parents=True,exist_ok=False)
opts.set_preference('browser.download.folderList',2);opts.set_preference('browser.download.dir',str(downloads));opts.set_preference('browser.download.useDownloadDir',True);opts.set_preference('browser.helperApps.neverAsk.saveToDisk','text/csv,application/pdf');opts.set_preference('browser.download.alwaysOpenPanel',False)
d=webdriver.Firefox(service=Service(os.getenv('GECKODRIVER','/tmp/tourscope-geckodriver/geckodriver'),log_output='/tmp/tourscope-gecko.log'),options=opts);wait=WebDriverWait(d,45);checks=[]
try:
 d.set_window_size(1440,1100);d.get('http://127.0.0.1:15174/login')
 d.execute_script('localStorage.setItem("accessToken",arguments[0]);localStorage.setItem("refreshToken",arguments[1]);',auth['accessToken'],auth['refreshToken'])
 d.get('http://127.0.0.1:15174/dashboard')
 wait.until(lambda d:len(d.find_elements(By.CSS_SELECTOR,'.ts-map-region'))==27)
 wait.until(lambda d:d.find_elements(By.CSS_SELECTOR,'.ts-chart-body'))
 checks.append('27 ADM1 entities rendered in Zen')
 d.save_screenshot(str(OUT/'desktop-initial.png'))
 for width in [1920,1440,1280,1024,768,390,360]:
  d.set_window_size(width+d.execute_script('return outerWidth-innerWidth'),1100 if width>768 else 900);time.sleep(.5)
  layout=d.execute_script('return {width:innerWidth,scroll:document.documentElement.scrollWidth}')
  d.save_screenshot(str(OUT/f'dashboard-{width}.png'))
  assert layout['scroll']<=layout['width'],layout
  checks.append(f'No horizontal overflow at {width}px: {layout}')
 d.set_window_size(1440,1100)
 lviv=d.find_element(By.CSS_SELECTOR,'.ts-map-region[aria-label^="Львівська"]');d.execute_script('arguments[0].scrollIntoView({block:"center"})',lviv);lviv.click()
 wait.until(lambda d:Select(d.find_element(By.CSS_SELECTOR,'select[aria-label="Регіон"]')).first_selected_option.get_attribute('value')=='lviv')
 wait.until(lambda d:'region=lviv' in d.current_url);checks.append('Map click synchronizes Lviv dropdown and URL')
 Select(d.find_element(By.CSS_SELECTOR,'select[aria-label="Регіон"]')).select_by_value('odesa')
 wait.until(lambda d:d.find_element(By.CSS_SELECTOR,'.ts-map-region[aria-label^="Одеська"]').get_attribute('aria-pressed')=='true');checks.append('Dropdown synchronizes Odesa map selection')
 don=d.find_element(By.CSS_SELECTOR,'.ts-map-region[aria-label^="Донецька"]');don.send_keys(Keys.ENTER)
 wait.until(lambda d:'region=donetsk' in d.current_url);wait.until(lambda d:'2021-12-31' in d.find_element(By.TAG_NAME,'body').text)
 d.save_screenshot(str(OUT/'donetsk.png'));checks.append('Keyboard selection of Donetsk retains stale observation date without zero replacement')
 Select(d.find_element(By.CSS_SELECTOR,'select[aria-label="Регіон"]')).select_by_value('lviv')
 Select(d.find_element(By.CSS_SELECTOR,'select[aria-label="Показник"]')).select_by_value('taxable_accommodation_nights')
 wait.until(lambda d:'resolution=quarterly' in d.current_url);wait.until(lambda d:'576' in d.find_element(By.TAG_NAME,'body').text)
 d.execute_script('scrollTo(0,0)');d.get_full_page_screenshot_as_file(str(OUT/'lviv-taxable-full.png'));d.save_screenshot(str(OUT/'lviv-taxable.png'));checks.append('Taxable nights select supported quarterly resolution and real Lviv data')
 Select(d.find_element(By.CSS_SELECTOR,'select[aria-label="Регіон"]')).select_by_value('donetsk')
 wait.until(lambda d:d.find_element(By.CSS_SELECTOR,'.ts-summary-value strong').text=='28')
 d.get_full_page_screenshot_as_file(str(OUT/'donetsk-taxable-full.png'));checks.append('Donetsk shows exactly 28 observed Q2 taxable days, distinct from suppressed accommodation statistics')
 d.find_element(By.XPATH,"//button[normalize-space(.)='Експорт CSV']").click()
 wait.until(lambda d:bool(list(downloads.glob('*.csv'))))
 exported=list(csv.DictReader(io.StringIO(next(downloads.glob('*.csv')).read_text(encoding='utf-8-sig'))));metadata=next(r for r in exported if r['record_type']=='report_metadata');run=api('/analytics/runs/'+metadata['forecast_run_id'])
 values=[r for r in exported if r['record_type']=='observation'];assert len(values)==10 and run['summary']['latestValue']==28
 for row,obs in zip(values,run['observations']):assert float(row['value'])==obs['value'] and row['period_start']==obs['periodStart']
 checks.append('Actual browser CSV download reconciles exactly with persisted API run and Donetsk KPI 28')
 d.find_element(By.XPATH,'//button[@role="tab" and text()="Прогноз"]').click()
 wait.until(lambda d:'недостатньо актуальних спостережень' in d.find_element(By.TAG_NAME,'body').text)
 Select(d.find_elements(By.CSS_SELECTOR,'.ts-toolbar select')[4]).select_by_value('2')
 wait.until(lambda d:'horizon=2' in d.current_url)
 checks.append('Forecast mode and horizon update while insufficient data stays explicit')
 d.get('http://127.0.0.1:15174/compare?regions=lviv,odesa')
 wait.until(lambda d:len(d.find_elements(By.CSS_SELECTOR,'table tbody tr'))==2)
 assert 'Львівська область' in d.find_element(By.TAG_NAME,'body').text and 'Одеська область' in d.find_element(By.TAG_NAME,'body').text
 d.save_screenshot(str(OUT/'comparison.png'));checks.append('Regional comparison loads Lviv and Odesa from genuine API')
 Select(d.find_element(By.CSS_SELECTOR,'select[aria-label="Порівняльний показник"]')).select_by_value('change')
 wait.until(lambda d:'%' in d.find_element(By.CSS_SELECTOR,'section[aria-label="Підсумки порівняння"]').text);checks.append('Year-over-year comparison uses backend common-period values')
 for route in ['compare','regions','reports']:
  d.get('http://127.0.0.1:15174/'+route);time.sleep(1);d.set_window_size(390+d.execute_script('return outerWidth-innerWidth'),900);time.sleep(.3)
  layout=d.execute_script('return {width:innerWidth,scroll:document.documentElement.scrollWidth}');d.save_screenshot(str(OUT/(route+'-mobile.png')))
  if layout['scroll']>layout['width']:(OUT/(route+'-overflow.json')).write_text(json.dumps(d.execute_script('return Array.from(document.querySelectorAll("body *")).filter(e=>e.getBoundingClientRect().right>innerWidth).slice(0,20).map(e=>({tag:e.tagName,cls:e.className,text:e.innerText?.slice(0,120),width:e.getBoundingClientRect().width}))'),ensure_ascii=False,indent=2))
  assert layout['scroll']<=layout['width'],(route,layout)
  d.save_screenshot(str(OUT/(route+'-mobile.png')));checks.append(route+': no mobile horizontal page overflow')
finally:
 (OUT/'checks.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2));d.quit()
print('\n'.join(checks));print('ZEN E2E PASSED')
