"""Zen-only rendered visual/interaction QA for the multifactor graph."""
import json,os,pathlib,urllib.request,uuid,time,csv,io
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait,Select
from selenium.webdriver.firefox.service import Service
from selenium.webdriver.firefox.options import Options
ROOT=pathlib.Path(__file__).resolve().parents[1];OUT=ROOT/'docs/v2/screenshots/multifactor';OUT.mkdir(parents=True,exist_ok=True)
BASE=os.getenv('TOURSCOPE_API','http://127.0.0.1:13002');UI=os.getenv('TOURSCOPE_UI','http://127.0.0.1:15174')
req=urllib.request.Request(BASE+'/auth/register',data=json.dumps(dict(email='mf-zen-'+uuid.uuid4().hex[:10]+'@example.org',password=uuid.uuid4().hex,name='Zen multifactor QA')).encode(),headers={'Content-Type':'application/json'})
auth=json.load(urllib.request.urlopen(req));opts=Options();opts.binary_location='/opt/zen-browser-bin/zen-bin';opts.add_argument('-headless');opts.set_preference('zen.welcome-screen.seen',True)
d=webdriver.Firefox(service=Service('/tmp/tourscope-geckodriver/geckodriver',log_output='/tmp/multifactor-gecko.log'),options=opts);wait=WebDriverWait(d,60);checks=[]
try:
 d.set_window_size(1440,1100);d.get(UI+'/login');d.execute_script('localStorage.setItem("accessToken",arguments[0]);localStorage.setItem("refreshToken",arguments[1]);',auth['accessToken'],auth['refreshToken'])
 d.get(UI+'/dashboard?region=lviv&metric=taxable_accommodation_nights&resolution=quarterly&mode=historical&horizon=1')
 panel=wait.until(lambda d:d.find_element(By.CSS_SELECTOR,'section[aria-label="Багатофакторний аналіз"]'))
 wait.until(lambda d:'Наступний повний майбутній квартал' in panel.text)
 assert '1 кв. 2027' in panel.text and '3 кв. 2026' in panel.text
 panel.screenshot(str(OUT/'initial-render.png'))
 assert len(panel.find_elements(By.CSS_SELECTOR,'.recharts-wrapper > svg.recharts-surface'))==1
 assert len(panel.find_elements(By.CSS_SELECTOR,'.recharts-errorBar'))>=2
 panel.screenshot(str(OUT/'lviv-desktop-panel.png'));checks.append('Lviv: rendered unified graph with Q3 2026 estimate and Q1 2027 future period')
 assert 'Чинники показані для контексту' in panel.text
 Select(panel.find_element(By.CSS_SELECTOR,'select')).select_by_value('usd_uah');time.sleep(.3)
 assert 'грн / USD' in panel.text;checks.append('Factor switching preserves native unit axis and context/model distinction')
 for width in [1920,1440,1280,1024,768,390,360]:
  d.set_window_size(width+d.execute_script('return outerWidth-innerWidth'),1000 if width>768 else 900);time.sleep(.3)
  panel=d.find_element(By.CSS_SELECTOR,'section[aria-label="Багатофакторний аналіз"]');d.execute_script('arguments[0].scrollIntoView({block:"start"})',panel)
  dims=d.execute_script('return {width:innerWidth,scroll:document.documentElement.scrollWidth}')
  d.save_screenshot(str(OUT/f'graph-{width}.png'));assert dims['scroll']<=dims['width'],dims
  checks.append(f'No page overflow with multifactor chart at {width}px')
 d.set_window_size(1440,1100)
 region=Select(d.find_element(By.CSS_SELECTOR,'select[aria-label="Регіон"]'));region.select_by_value('donetsk')
 wait.until(lambda d:'Донецька область' in d.find_element(By.CSS_SELECTOR,'section[aria-label="Багатофакторний аналіз"]').text)
 panel=d.find_element(By.CSS_SELECTOR,'section[aria-label="Багатофакторний аналіз"]');wait.until(lambda d:'Наступний повний майбутній квартал' in panel.text)
 assert 'Львівська область' not in panel.text;panel.screenshot(str(OUT/'donetsk-desktop-panel.png'));checks.append('Region switching updates graph without retaining Lviv context')
 (OUT/'checks.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2)+'\n');print(json.dumps(checks,ensure_ascii=False,indent=2))
finally:d.quit()
