"""Generate reproducible regional/evaluation tables from saved actual API responses."""
import pathlib,json,csv,itertools,math,statistics
ROOT=pathlib.Path(__file__).resolve().parents[1];p=ROOT/'docs/evidence/runtime'
analyses=[json.loads(f.read_text()) for f in sorted(p.glob('*-analysis.json'))]
with (ROOT/'docs/model-evaluations.csv').open('w') as f:
 w=csv.writer(f);w.writerow(['region','metric','model','horizon','folds','mae','rmse','mase','wape','smape','bias','baseline_mae','interval_coverage','interval_width','test_periods'])
 for a in analyses:
  for e in a['forecast']['evaluations']:
   m=e['metrics'];w.writerow([a['region']['id'],a['metric'],e['modelId'],e['horizon'],e['folds'],*[m[k] if e['folds'] else None for k in ['mae','rmse','mase','wape','smape','bias']],e['baselineMAE'] if e['folds'] else None,m['intervalCoverage'],m['intervalWidth'],';'.join(e['periods'])])
summary=[]
for a in analyses:
 o=a['observations'];e=[e for e in a['forecast']['evaluations'] if e['horizon']==1 and e['folds']]
 summary.append(dict(region=a['region'],latestObserved=a['latestObservedPeriod'],latestValue=a['summary']['latestValue'],observed=sum(x['status']=='OBSERVED' for x in o),missing=[x['periodStart'] for x in o if x['status']=='MISSING'],suppressed=[x['periodStart'] for x in o if x['status']=='SUPPRESSED'],forecastStatus=a['forecast']['status'],reasons=a['forecast']['reasons'],baseline=next((x for x in e if x['modelId']=='last_value'),None),lowestHindcastMAE=min(e,key=lambda x:x['metrics']['mae']) if e else None))
(ROOT/'docs/regional-results.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2))
correlations=[]
for a,b in itertools.combinations(analyses,2):
 x={o['periodStart']:o for o in a['observations'] if o['status']=='OBSERVED' and '2018-01-01'<=o['periodStart']<'2022-01-01'};y={o['periodStart']:o for o in b['observations'] if o['status']=='OBSERVED' and '2018-01-01'<=o['periodStart']<'2022-01-01'}
 keys=sorted(x.keys()&y.keys());xx=[x[k]['value'] for k in keys];yy=[y[k]['value'] for k in keys]
 if len(keys)>=3:
  mx=statistics.mean(xx);my=statistics.mean(yy);den=math.sqrt(sum((v-mx)**2 for v in xx)*sum((v-my)**2 for v in yy));r=sum((u-mx)*(v-my) for u,v in zip(xx,yy))/den if den else None
  correlations.append(dict(regions=[a['region']['id'],b['region']['id']],periods=keys,r=r,limitation='Only four comparable annual points; shared COVID disruption; not evidence of model duplication or stable correlation.'))
(ROOT/'docs/evidence/historical-correlations.json').write_text(json.dumps(correlations,indent=2))
print('Regional summary, model evaluations and short-sample historical correlations written.')
