"""Exploratory pooled ridge vs identical last-value/seasonal-naive targets.
Real public DPS data only. Not a production model or an independent final-test result.
"""
import hashlib,json,pathlib,statistics,numpy as np
ROOT=pathlib.Path(__file__).resolve().parents[1]
def predict_prefix(series,periods,origin):
 ids=sorted(series);n=len(ids);scales={r:max(1,statistics.mean(series[r][:origin])) for r in ids};x=[];y=[]
 def features(r,index):
  season=(int(periods[index][5:7])-1)//3
  return [1]+[int(r==other) for other in ids]+[int(season==q) for q in range(4)]+[series[r][index-l]/scales[r] for l in [1,2]]
 for r in ids:
  for t in range(2,origin):x.append(features(r,t));y.append(series[r][t]/scales[r])
 x=np.asarray(x,dtype=float);y=np.asarray(y,dtype=float);penalty=np.eye(x.shape[1]);penalty[0,0]=0
 beta=np.linalg.solve(x.T@x+penalty,x.T@y)
 return {r:max(0,float(np.asarray(features(r,origin))@beta)*scales[r]) for r in ids}
def main():
 source=ROOT/'data/tax-dashboard-observations.json';data=json.loads(source.read_text());rows=data['observations'];ids=sorted({r['regionId'] for r in rows});periods=sorted({r['periodStart'] for r in rows});series={r:[next(o['value'] for o in rows if o['regionId']==r and o['periodStart']==p) for p in periods] for r in ids};points=[]
 for origin in range(4,len(periods)):
  prediction=predict_prefix(series,periods,origin)
  changed={r:[v if i<origin else v+99999 for i,v in enumerate(values)] for r,values in series.items()}
  assert prediction==predict_prefix(changed,periods,origin),'Future data leakage'
  for r in ids:points.append(dict(region=r,period=periods[origin],actual=series[r][origin],pooledRidge=prediction[r],lastValue=series[r][origin-1],seasonalNaive=series[r][origin-4]))
 results=[]
 for r in ids:
  selected=[p for p in points if p['region']==r];mae={model:statistics.mean(abs(p['actual']-p[model]) for p in selected) for model in ['lastValue','seasonalNaive','pooledRidge']};results.append(dict(region=r,folds=len(selected),mae=mae,pooledBeatsBothBaselines=mae['pooledRidge']<min(mae['lastValue'],mae['seasonalNaive'])))
 out=dict(sourceSha256=hashlib.sha256(source.read_bytes()).hexdigest(),method='Pooled ridge; alpha=1 fixed; training-prefix regional mean normalization; region effects; quarter indicators; two lag features; nonnegative count output',target='taxable_accommodation_nights',periods=periods[4:],regions=len(ids),results=results,points=points,leakageCheck='Changing every current/future actual leaves predictions exactly unchanged at each origin',limitations=['Only six independent temporal origins; 25 regions are not 25 independent time replications.','Exploratory revised-data hindcast; no original publication vintages, nested tuning or independent prospective holdout.','This experiment does not authorize a current forecast across unpublished Q3 2026.','Not integrated as a selectable production model; no CatBoost/LightGBM dependency introduced without sufficient independent temporal validation.'])
 (ROOT/'docs/v2/pooled-regional-evaluation.json').write_text(json.dumps(out,ensure_ascii=False,indent=2));print(json.dumps({'origins':len(periods)-4,'regionalPredictions':len(points),'pooledBeatsBothBaselinesRegions':sum(r['pooledBeatsBothBaselines'] for r in results),'regions':len(ids)},indent=2))
if __name__=='__main__':main()
