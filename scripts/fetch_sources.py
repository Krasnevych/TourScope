"""Refresh official snapshots explicitly. A failed request never replaces existing bytes.
Run prepare_data.py and review the generated coverage diff before restarting ingestion.
"""
import datetime as dt, hashlib, json, pathlib, urllib.request, sys
ROOT=pathlib.Path(__file__).resolve().parents[1]
BASE='https://stat.gov.ua/sdmx/workspaces/default:integration/registry/sdmx/2.1/'
SOURCES={'accommodation.csv':BASE+'data/DF_COLLECTIVE_ACCOM_FACILITIES/*.*._T._T.A/SSSU','accommodation-monthly.csv':BASE+'data/DF_COLLECTIVE_ACCOM_FACILITIES/*.*._T._T.M/SSSU'}
def main():
    pending=[]
    for name,url in SOURCES.items():
        try:
            with urllib.request.urlopen(urllib.request.Request(url,headers={'Accept':'text/csv'}),timeout=60) as r:
                data=r.read(20*1024*1024+1)
                if len(data)>20*1024*1024 or not data.lstrip(b'\xef\xbb\xbf').startswith(b'DATAFLOW,'):raise ValueError('Unexpected API response format or oversized body')
                meta=dict(url=url,httpStatus=r.status,contentType=r.headers.get('Content-Type'),retrievedAt=dt.datetime.now(dt.timezone.utc).isoformat(),sha256=hashlib.sha256(data).hexdigest(),bytes=len(data))
                pending.append((name,data,meta))
        except Exception as e:raise SystemExit(f'Official source refresh FAILED: {url}: {e}. Existing snapshots unchanged.')
    for name,data,meta in pending:
        # Keep every source revision addressable by content hash.
        archive=ROOT/'data/raw/revisions'/meta['sha256'];archive.mkdir(parents=True,exist_ok=True)
        (archive/name).write_bytes(data);(archive/(name+'.metadata.json')).write_text(json.dumps(meta,indent=2))
        (ROOT/'data/raw'/name).write_bytes(data);(ROOT/'data/raw'/(name+'.metadata.json')).write_text(json.dumps(meta,indent=2))
        print(name,meta['sha256'])
if __name__=='__main__':main()
