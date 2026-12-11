"""Strict official SDMX CSV -> versioned observations. Never disaggregate or impute.
XLS/XLSX/manual tables must first be mapped to the same SDMX columns; raw bytes retained.
"""
import argparse, csv, datetime as dt, hashlib, json, math, pathlib, re, sys, gzip
ROOT = pathlib.Path(__file__).resolve().parents[1]
PREFIXES = {'00':'ukraine-total','01':'crimea','05':'vinnytsia','07':'volyn','12':'dnipro','14':'donetsk','18':'zhytomyr','21':'zakarpattia','23':'zaporizhzhia','26':'ivano-frankivsk','32':'kyiv-oblast','35':'kirovohrad','44':'luhansk','46':'lviv','48':'mykolaiv','51':'odesa','53':'poltava','56':'rivne','59':'sumy','61':'ternopil','63':'kharkiv','65':'kherson','68':'khmelnytskyi','71':'cherkasy','73':'chernivtsi','74':'chernihiv','80':'kyiv-city','85':'sevastopol'}
NAMES = ['Україна','АР Крим','Вінницька область','Волинська область','Дніпропетровська область','Донецька область','Житомирська область','Закарпатська область','Запорізька область','Івано-Франківська область','Київська область','Кіровоградська область','Луганська область','Львівська область','Миколаївська область','Одеська область','Полтавська область','Рівненська область','Сумська область','Тернопільська область','Харківська область','Херсонська область','Хмельницька область','Черкаська область','Чернівецька область','Чернігівська область','м. Київ','м. Севастополь']
METRICS = {'NIGHTS_NUM':'overnight_stays','GUESTS_NUM':'arrivals','COL_ACCOM_NUM':'establishments','PLACES_NUM':'bed_places','HOTEL_ROOMS_NUM':'rooms'}
SOURCE_ID = 'sssu-accommodation'
SOURCE_URL = 'https://stat.gov.ua/uk/datasets/kolektyvni-zasoby-rozmishchennya'
def period(value, freq):
    if freq=='A' and re.fullmatch(r'\d{4}',value):
        y=int(value); return f'{y}-01-01',f'{y}-12-31','annual'
    if freq=='M' and re.fullmatch(r'\d{4}-M(0[1-9]|1[0-2])',value):
        y,m=map(int,value.replace('M','').split('-')); nxt=dt.date(y+(m==12),1 if m==12 else m+1,1)
        return f'{y}-{m:02}-01',(nxt-dt.timedelta(days=1)).isoformat(),'monthly'
    if freq=='Q' and re.fullmatch(r'\d{4}-Q[1-4]',value):
        y,q=map(int,value.replace('Q','').split('-'));m=(q-1)*3+1;nxt=dt.date(y+(q==4),1 if q==4 else m+3,1)
        return f'{y}-{m:02}-01',(nxt-dt.timedelta(days=1)).isoformat(),'quarterly'
    raise ValueError(f'Invalid period/frequency: {value}/{freq}')
def parse_rows(rows, raw_file, ingested_at):
    records=[]; seen=set()
    for i,r in enumerate(rows,2):
        if r.get('BREAKDOWN_CATEGORY')!='_T' or r.get('BREAKDOWN')!='_T': raise ValueError(f'Non-total breakdown at row {i}')
        indicator=r['INDICATOR']; match=next((k for k in METRICS if indicator==k+'_LEGAL'),None)
        # Different legal/entrepreneur/total universes must never be merged. This release selects legal entities only.
        if match is None: continue
        code=r['REGION']; prefix=code[2:4]
        if not re.fullmatch(r'UA\d{17}',code) or prefix not in PREFIXES: raise ValueError(f'Unknown region {code}')
        if r['UNITS_OF_MEASURE']!='1750': raise ValueError(f'Unexpected unit at row {i}')
        if r['SCALE'] not in ('0','3','6'): raise ValueError(f'Unknown scale at row {i}')
        start,end,gran=period(r['TIME_PERIOD'],r['FREQ']); flag=r.get('OBS_FLAG','');raw=r['OBS_VALUE'].strip()
        if flag=='c': value=None;status='SUPPRESSED'
        elif flag=='0': value=0;status='OBSERVED'
        elif flag=='n': value=None;status='MISSING' # censored small value, not a known zero
        elif flag not in ('','_N'): raise ValueError(f'Unsupported observation flag {flag!r} at row {i}')
        elif raw=='': value=None;status='MISSING'
        else:
            try: value=float(raw)*10**int(r['SCALE'])
            except ValueError as e: raise ValueError(f'Invalid numeric value at row {i}') from e
            if not math.isfinite(value) or value<0 or not value.is_integer(): raise ValueError(f'Invalid count at row {i}')
            status='OBSERVED'
        pub=dt.datetime.strptime(r['UPDATED'],'%d.%m.%Y').date().isoformat() if r.get('UPDATED') else None
        method='legal-entities:'+('pre-2018' if int(start[:4])<2018 else '2018-onward')
        coverage='legal_entities;'+('excludes_occupied_territories_and_some_combat_areas' if int(start[:4])>=2022 else 'excludes_crimea_sevastopol_and_occupied_parts_donetsk_luhansk')
        key='|'.join([SOURCE_ID,PREFIXES[prefix],METRICS[match],start,gran,coverage,method])
        if key in seen: raise ValueError(f'Duplicate observation at row {i}')
        seen.add(key)
        records.append(dict(id=hashlib.sha256(key.encode()).hexdigest(),regionId=PREFIXES[prefix],metric=METRICS[match],unit='count',periodStart=start,periodEnd=end,granularity=gran,value=value,status=status,sourceId=SOURCE_ID,sourceUrl=SOURCE_URL,publicationDate=pub,ingestedAt=ingested_at,coverage=coverage,methodologicalVersion=method,notes='; '.join(filter(None,[r.get('NOTES_DS'),r.get('NOTES_TS'),r.get('NOTES_OBS'), 'OBS_FLAG='+flag if flag else None])),rawFile=raw_file,rawRow=i))
    return records

def read_table(path):
    if path.suffix.lower()=='.csv':
        with path.open(encoding='utf-8-sig',newline='') as f:return list(csv.DictReader(f))
    if path.suffix.lower()=='.xlsx':
        import openpyxl
        wb=openpyxl.load_workbook(path,read_only=True,data_only=True); rows=list(wb.active.values);return [dict(zip(rows[0],r)) for r in rows[1:]]
    if path.suffix.lower()=='.xls':
        import xlrd
        sh=xlrd.open_workbook(path).sheet_by_index(0);return [dict(zip(sh.row_values(0),sh.row_values(i))) for i in range(1,sh.nrows)]
    raise ValueError('Supported mapped tables: CSV, XLS, XLSX')
def main():
    parser=argparse.ArgumentParser();parser.add_argument('--files',nargs='+',default=['data/raw/accommodation.csv','data/raw/accommodation-monthly.csv']);args=parser.parse_args()
    observations=[];raw_files=[];regions={}; publications=[]; retrieved=[]
    for filename in args.files:
        p=ROOT/filename;meta=json.loads(pathlib.Path(str(p)+'.metadata.json').read_text())
        digest=hashlib.sha256(p.read_bytes()).hexdigest()
        if digest!=meta['sha256']:raise ValueError(f'Raw file hash mismatch: {filename}')
        rows=read_table(p);records=parse_rows(rows,filename,meta['retrievedAt']);observations.extend(records);retrieved.append(meta['retrievedAt'])
        raw_files.append(dict(path=filename,sha256=digest,url=meta['url']))
        for row in rows:
            code=row['REGION'];prefix=code[2:4]
            if prefix in PREFIXES:regions[PREFIXES[prefix]]=dict(id=PREFIXES[prefix],name=NAMES[list(PREFIXES).index(prefix)],code=code)
        publications.extend(x['publicationDate'] for x in records if x['publicationDate'])
    keys=[x['id'] for x in observations]
    if len(keys)!=len(set(keys)): raise ValueError('Overlapping input files contain duplicate observations')
    version=hashlib.sha256(json.dumps({'normalizationVersion':'1','files':raw_files},sort_keys=True).encode()).hexdigest()
    limitations=['Legal entities and separate units only; individual entrepreneurs excluded.','Territorial coverage changes from 2022; unavailable/occupied areas are not zero demand.','Methodological break in 2018; annual and monthly series are independent.','Monthly regional totals unavailable in retrieved release; only national monthly observations.','Publication dates are dataset update dates, not original historical publication vintages.','Accommodation activity includes purposes other than recreational tourism.']
    source=dict(id=SOURCE_ID,name='Держстат — колективні засоби розміщення',url=SOURCE_URL,datasetId='SSSU:DF_COLLECTIVE_ACCOM_FACILITIES(8.0.0)',retrievedAt=max(retrieved),publicationDate=max(publications),license='Public access; retain attribution. Dataset-specific reuse license not confirmed.',methodology='Legal-entity totals (_T/_T); SDMX unit 1750, count, source scale applied; no imputation; missing and confidential values retained.',limitations=limitations,rawFiles=raw_files)
    bundle=dict(version=version,regions=list(regions.values()),sources=[source],observations=observations)
    (ROOT/'data/verified-dataset.json').write_text(json.dumps(bundle,ensure_ascii=False,indent=2)+'\n')
    with (ROOT/'docs/data-coverage.csv').open('w') as f:
        writer=csv.writer(f);writer.writerow(['region_id','metric','granularity','period','status','coverage'])
        writer.writerows([x['regionId'],x['metric'],x['granularity'],x['periodStart'],x['status'],x['coverage']] for x in observations)
    print(json.dumps(dict(version=version,observations=len(observations),regions=len(regions)),indent=2))
if __name__=='__main__':main()
