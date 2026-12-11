"""Documented manual import adapter: official XLS/XLSX/CSV mapped to SDMX headers.
No guessed sheet layout, unit conversion or region-name fuzzy matching.
The input metadata sidecar must provide official url, retrievedAt and sha256.
"""
import argparse,csv,hashlib,json,pathlib,sys
from prepare_data import read_table,parse_rows
p=argparse.ArgumentParser();p.add_argument('file',type=pathlib.Path);a=p.parse_args()
meta=json.loads(pathlib.Path(str(a.file)+'.metadata.json').read_text());raw=a.file.read_bytes()
if hashlib.sha256(raw).hexdigest()!=meta['sha256']:raise SystemExit('Raw hash mismatch')
if not meta['url'].startswith('https://stat.gov.ua/'):raise SystemExit('Unregistered source: review methodology and add a source adapter first')
rows=[{k:str(v) if v is not None else '' for k,v in row.items()} for row in read_table(a.file)]
parse_rows(rows,str(a.file),meta['retrievedAt']) # strict validation before writing
out=a.file.with_suffix('.canonical.csv')
with out.open('w',encoding='utf-8',newline='') as f:
 writer=csv.DictWriter(f,fieldnames=list(rows[0]));writer.writeheader();writer.writerows(rows)
meta.update(sha256=hashlib.sha256(out.read_bytes()).hexdigest(),originalRaw={'path':str(a.file),'sha256':hashlib.sha256(raw).hexdigest()})
pathlib.Path(str(out)+'.metadata.json').write_text(json.dumps(meta,indent=2));print(out)
