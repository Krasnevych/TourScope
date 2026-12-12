"""Capture only public rendered Power BI cells using Zen; no private API requests.
Snapshots are research inputs until period semantics and exact-count fields are validated.
"""
import datetime,json,pathlib,time,os,hashlib
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver import ActionChains
from selenium.webdriver.common.actions.wheel_input import ScrollOrigin
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.firefox.service import Service
from selenium.webdriver.firefox.options import Options
ROOT=pathlib.Path(__file__).resolve().parents[1];OUT=ROOT/'data/raw/v2/tax-public'/datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ');OUT.mkdir(parents=True,exist_ok=False)
url=json.loads((ROOT/'data/raw/v2/tax-powerbi.html.metadata.json').read_text())['url']
o=Options();o.binary_location=os.getenv('ZEN_BINARY','/opt/zen-browser-bin/zen-bin');o.add_argument('-headless');o.set_preference('zen.welcome-screen.seen',True)
d=webdriver.Firefox(service=Service(os.getenv('GECKODRIVER','/tmp/tourscope-geckodriver/geckodriver'),log_output='/tmp/tourscope-tax-gecko.log'),options=o);d.set_page_load_timeout(40);d.set_window_size(1500,1100);wait=WebDriverWait(d,40)
def popup():d.find_element(By.CSS_SELECTOR,'[role="combobox"][aria-label="Рік, Назва кварталу"]').click();time.sleep(.5)
def extract():
 return d.execute_script('''return Array.from(document.querySelectorAll('.row[role="row"]')).map(row=>Array.from(row.querySelectorAll('[aria-colindex]')).map(c=>({column:Number(c.getAttribute('aria-colindex')),text:c.innerText,label:c.getAttribute('aria-label')}))).filter(c=>c.length>=8)''')
def capture(year,quarter):
 # All selections go through the visible public hierarchy. Do not guess service filters.
 popup()
 for _ in range(12):
  selected=d.find_elements(By.CSS_SELECTOR,'[role="treeitem"][aria-level="2"][aria-selected="true"]')
  if not selected:break
  selected[0].find_element(By.CSS_SELECTOR,'.slicerCheckbox').click();time.sleep(.2)
 for node in d.find_elements(By.CSS_SELECTOR,'[role="treeitem"][aria-level="1"][aria-expanded="true"]'):
  if node.get_attribute('title')!=str(year):node.find_element(By.CSS_SELECTOR,'.expandButton').click();time.sleep(.2)
 yearnode=d.find_element(By.CSS_SELECTOR,f'[role="treeitem"][title="{year}"]')
 if yearnode.get_attribute('aria-expanded')!='true':yearnode.find_element(By.CSS_SELECTOR,'.expandButton').click();time.sleep(.5)
 target=d.find_element(By.CSS_SELECTOR,f'[role="treeitem"][data-row-id="0:{year-2023},1:{quarter}"]');label=target.get_attribute('title');target.find_element(By.CSS_SELECTOR,'.slicerCheckbox').click();time.sleep(.7)
 selected=[e.get_attribute('data-row-id') for e in d.find_elements(By.CSS_SELECTOR,'[role="treeitem"][aria-level="2"][aria-selected="true"]')]
 assert selected==[f'0:{year-2023},1:{quarter}'],selected
 popup();time.sleep(3)
 grid=d.find_element(By.CSS_SELECTOR,'.interactive-grid[role="grid"]')
 ActionChains(d).scroll_from_origin(ScrollOrigin.from_element(grid),0,-3000).perform();time.sleep(.5)
 title=d.find_element(By.CSS_SELECTOR,'[role="button"][aria-label^="Картка "][aria-label*="Період"]').get_attribute('aria-label')
 rows={};pages=[]
 for _ in range(5):
  cells=extract();pages.append(cells)
  for row in cells:
   name=next((c['text'] for c in row if c['column']==1),None)
   if name:rows[name]=row
  grid=d.find_element(By.CSS_SELECTOR,'.interactive-grid[role="grid"]')
  ActionChains(d).scroll_from_origin(ScrollOrigin.from_element(grid),0,500).perform();time.sleep(.5)
 assert len(rows)==26, f'Incomplete public table capture: {len(rows)-1} of 25 regions'
 headers=d.execute_script('return Array.from(document.querySelectorAll("[role=columnheader]")).map(e=>({column:e.getAttribute("aria-colindex"),text:e.innerText}))')
 snapshot={'url':url,'retrievedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'year':year,'quarter':quarter,'quarterLabel':label,'selectedLeafIds':selected,'periodLabel':title,'headers':headers,'rows':rows,'pages':pages,'integrationStatus':'RESEARCH_ONLY'}
 path=OUT/f'{year}-q{quarter}.json';path.write_text(json.dumps(snapshot,ensure_ascii=False,indent=2));digest=hashlib.sha256(path.read_bytes()).hexdigest();path.with_suffix('.metadata.json').write_text(json.dumps({'url':url,'retrievedAt':snapshot['retrievedAt'],'sha256':digest,'accessMethod':'Public Power BI UI in Zen Browser; visible DOM cells, quarter hierarchy and wheel scrolling'},indent=2));d.save_screenshot(str(OUT/f'{year}-q{quarter}.png'));print(year,quarter,title,'rows',len(rows),'lviv',rows.get('Львівська'),'donetsk',rows.get('Донецька'),flush=True)
try:
 d.get(url);time.sleep(12);wait.until(lambda d:d.find_elements(By.XPATH,"//*[@role='button' and normalize-space(.)='Таблиця']"));d.find_element(By.XPATH,"//*[@role='button' and normalize-space(.)='Таблиця']").click();time.sleep(3)
 for year,quarter in [(y,q) for y in [2024,2025,2026] for q in range(1,3 if y==2026 else 5)]:capture(year,quarter)
finally:d.quit()
