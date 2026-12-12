"""Reproduce the versioned 25-region experiment; no network or generated targets."""
import argparse,collections,hashlib,json,pathlib,sys
ROOT=pathlib.Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'ml-service'))
from multifactor import run,VERSION

def main():
 parser=argparse.ArgumentParser();parser.add_argument('--as-of',default='2026-12-12');args=parser.parse_args()
 factors=json.loads((ROOT/'data/factors-dataset.json').read_text());target=json.loads((ROOT/'data/tax-dashboard-observations.json').read_text());out=ROOT/'docs/v2/multifactor-results';out.mkdir(exist_ok=True)
 summary=[]
 for region in sorted(set(r['regionId'] for r in target['observations'])):
  result=run(dict(regionId=region,asOf=args.as_of,factorVersion=factors['version'],observations=target['observations'],factors=factors['records']))
  (out/(region+'.json')).write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
  summary.append(dict(region=region,models={m['mode']:m['modelId'] for m in result['modes']},points={m['mode']:m['point'] for m in result['modes']}))
 manifest=dict(modelVersion=VERSION,asOf=args.as_of,modelCodeSHA256=hashlib.sha256((ROOT/'ml-service/multifactor.py').read_bytes()).hexdigest(),factorVersion=factors['version'],targetVersion=target['version'],regions=len(summary),modelSelections=dict(collections.Counter(m for row in summary for m in row['models'].values())),configuration={'ridgePenalty':10,'nowcastTargetLag':1,'futureTargetLag':3,'seasonalLag':4,'futureFactorLag':2,'assumedTargetPublicationDelayDays':90,'assumedFactorPublicationDelayDays':45,'intervalLevel':.8},evaluationKind='revised-data hindcast; unknown historical publication vintages; no prospective accuracy claim')
 (out/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n');(out/'experiment.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n');print(json.dumps(manifest,ensure_ascii=False,indent=2))
if __name__=='__main__':main()
