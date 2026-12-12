"""Explicit approximate projections for all metrics; calibrated intervals are optional.
A short series can support a point estimate without supporting an asserted 80% interval.
All comparisons and projections retain their own target units and latest coverage regime.
"""
import datetime as dt, math, statistics
from engine import VERSION,SEASONS,comparable_tail,regime_start,next_period,predict,evaluate,quantile_radius,validate_observations

def project(payload):
 validate_observations(payload)
 gran=payload['granularity'];season=SEASONS[gran];observations=payload['observations'];asof=dt.date.fromisoformat(payload['asOf']);horizon=payload['horizon']
 result=dict(status='INSUFFICIENT_DATA',kind='EXPLORATORY',reasons=[],modelId=None,modelVersion=VERSION,generatedAt=dt.datetime.now(dt.timezone.utc).isoformat(),origin=None,horizon=horizon,trainingPeriod=None,points=[],evaluations=[],limitations=[
  'Орієнтовне продовження спостереженої тенденції, не точний прогноз або гарантія.',
  'Історичні публікаційні версії невідомі; оцінювання на переглянутих даних.',
  'Використано останній порівнянний ряд; давніші роки показано в історії, але не змішано через зміни охоплення.',
  'За браку контрольних похибок числовий прогноз може бути доступний без каліброваного інтервалу.',
  'Повні майбутні періоди відокремлені від поточного незавершеного періоду й затримок публікацій.',
  'Модель не передбачає військові події або дату завершення війни.'],intervalMethod=None,selectedModelReason=None,scenarioAssumptions=None)
 tail=comparable_tail(observations)
 if not tail:
  result['reasons']=['Немає актуального спостереження цільового показника; відсутні та конфіденційні значення не заповнюються.'];return result
 if len(tail)==1:result['limitations'].append('Є лише одне актуальне спостереження: прогноз зберігає його рівень; тренд і сезонність не перевірені.')
 if tail[-1]['periodStart']<regime_start(asof.isoformat()):
  result['reasons']=['Після останніх спостережень змінилися воєнні або методологічні умови. Поточне значення з довоєнної історії не екстраполюється.'];return result
 first_current=f'{asof.year}-01-01' if gran=='annual' else f'{asof.year}-{(asof.month-1)//3*3+1:02}-01' if gran=='quarterly' else f'{asof.year}-{asof.month:02}-01'
 first_future=next_period(first_current,gran)[0]
 span={'annual':12,'quarterly':3,'monthly':1}[gran]
 lead=((int(first_future[:4])-int(tail[-1]['periodStart'][:4]))*12+int(first_future[5:7])-int(tail[-1]['periodStart'][5:7]))//span
 if lead<1:raise ValueError('Future target must follow the last observed period')
 models=['last_value','historical_mean','drift','damped_trend']+(['seasonal_naive'] if season>1 else [])
 evaluations=evaluate(tail,[lead],models)
 selection_horizon=lead
 # A long publication lead can exclude every trend model in a short annual series.
 # Use common one-step windows to compare identifiable dynamics, without claiming long-lead accuracy.
 if lead>1 and not any(e['modelId'] in ('drift','damped_trend','seasonal_naive') and e['folds']>=2 for e in evaluations):
  selection_horizon=1
  selection_evaluations=evaluate(tail,[1],models)
  evaluations+=selection_evaluations
  result['limitations'].append('Модель обрана за коротшими однокроковими перевірками; довший прогнозний горизонт має нижчу перевіреність.')
 else:selection_evaluations=evaluations
 # At least two common held-out errors for model selection; otherwise retain the identifiable level baseline.
 pool=[e for e in selection_evaluations if e['folds']>=2]
 while len(pool)>1 and len(set.intersection(*(set(e['periods']) for e in pool)))<2:
  pool.remove(min((e for e in pool if e['modelId']!='last_value'),key=lambda e:e['folds']))
 common=set.intersection(*(set(e['periods']) for e in pool)) if pool else set()
 def score(e):
  return statistics.mean(abs(p['actual']-p['predicted']) for p in e['validationPoints'] if p['period'] in common)
 winner=min(pool,key=lambda e:(score(e),e['modelId']!='last_value'))['modelId'] if pool and common else 'last_value'
 values=[r['value'] for r in tail];raw=predict(winner,values,lead+horizon-1,season)
 result.update(status='OK',modelId=winner,origin=tail[-1]['periodEnd'],trainingPeriod=[tail[0]['periodStart'],tail[-1]['periodEnd']],evaluations=evaluations,
  selectedModelReason='Найнижча MAE на однакових доступних періодах; без двох спільних перевірок збережено останнє відоме значення.',
  intervalMethod='80% empirical absolute-error interval only with finite chronological quantile; otherwise bounds and level are null.',
  projectionMetadata={'firstFuturePeriod':first_future,'leadFromLastObservation':lead,'comparablePeriods':len(tail),'selectionPeriods':sorted(common),'selectionHorizon':selection_horizon,'inputMetric':payload['metric']})
 for i in range(horizon):
  h=lead+i;value=raw[h-1];residuals=[]
  for origin in range(1,len(tail)-h+1):
   try:pred=predict(winner,[r['value'] for r in tail[:origin]],h,season)[-1]
   except (ValueError,ArithmeticError):continue
   residuals.append(tail[origin+h-1]['value']-pred)
  radius=quantile_radius(residuals);start,end=next_period(tail[-1]['periodStart'],gran,h)
  result['points'].append(dict(periodStart=start,periodEnd=end,value=value,status='FORECAST',lowerBound=max(0.,value-radius) if radius is not None else None,upperBound=value+radius if radius is not None else None,intervalLevel=.8 if radius is not None else None,scenarioId=None,**({'intervalOffsets':[value-max(0.,value-radius),radius]} if radius is not None else {})))
 if any(p['intervalLevel'] is None for p in result['points']):result['limitations'].append('Для частини або всіх періодів недостатньо похибок для 80% інтервалу. Відсутність інтервалу не означає високу точність.')
 # All available related metrics remain separate context, never summed or converted to visitors.
 support=payload.get('supportingObservations',[]);region=tail[-1]['regionId'];metrics={}
 for row in support:
  if row['regionId']==region and row['granularity']==gran and row['status']=='OBSERVED' and row['value'] is not None:
   metrics.setdefault(row['metric'],[]).append(row)
 result['crossMetricExperiment']=pooled_candidate(payload,tail,lead,horizon)
 result['relatedMetrics']=[dict(metric=m,observations=len(rows),firstPeriod=min(r['periodStart'] for r in rows),lastPeriod=max(r['periodEnd'] for r in rows),usedByModel=m==payload['metric']) for m,rows in sorted(metrics.items())]
 return result

RELATED=['arrivals','overnight_stays','establishments','bed_places','rooms']
def pooled_candidate(payload,tail,lead,horizon):
 """Optional approximate multivariate calculation; never promoted without validation."""
 import numpy as np
 metric=payload['metric'];gran=payload['granularity'];region=tail[-1]['regionId'];cutoff=tail[-1]['periodStart']
 result={'status':'INSUFFICIENT_DATA','usedMetrics':RELATED,'usedFactors':['usd_uah','cpi_growth','temperature_mean','precipitation_sum'],'points':[],'trainingPeriods':[],'validationFolds':0,'factorVersion':payload.get('factorVersion'),'limitations':['Експериментальний багатофакторний кандидат; часової перевірки недостатньо, тому він не замінює обрану базову модель.']}
 if gran!='annual':result['limitations'].append('Інші показники доступні річно, а не квартально/місячно; їх не розмножено на менші періоди.');return result
 records={}
 for r in payload.get('supportingObservations',[]):
  if r['status']=='OBSERVED' and r['value'] is not None and r['granularity']==gran and r['metric'] in RELATED and r['periodStart']>='2022-01-01' and r['periodStart']<=cutoff and r['sourceId']=='sssu-accommodation':records[r['regionId'],r['metric'],r['periodStart']]=r
 factors={(r['regionId'],r['indicator'],r['periodStart']):r for r in payload.get('supportingFactors',[]) if r['granularity']==gran and r['value'] is not None}
 regions=sorted({r for r,m,p in records});targetrecords=[r for (rr,m,p),r in records.items() if m==metric]
 def features(rr,start):
  previous=next_period(start,gran,-lead)[0];rows=[records.get((rr,m,previous)) for m in RELATED]
  if any(r is None for r in rows):return None
  if len({(r['coverage'],r['methodologicalVersion']) for r in rows})!=1:return None
  vals=[]
  for name in result['usedFactors']:
   r=factors.get((rr,name,previous)) or factors.get(('ukraine-total',name,previous))
   if r is None:return None
   if dt.date.fromisoformat(r['availableAt'][:10])>dt.date.fromisoformat(payload['asOf']):return None
   vals.append(r['value'])
  scale=max(1.,records[rr,metric,previous]['value'])
  return np.array([*[math.log1p(r['value']) for r in rows],*vals,*[float(rr==region) for region in regions]]),scale
 train=[]
 for r in targetrecords:
  f=features(r['regionId'],r['periodStart'])
  if f is not None:train.append((r['periodStart'],f[0],math.log1p(r['value']/f[1])))
 periods=sorted(set(r[0] for r in train));result['trainingPeriods']=periods
 if len(periods)<2 or len(train)<len(train[0][1])+1:
  result['limitations'].append('Недостатньо спільних навчальних спостережень для кількості коефіцієнтів регресії.');return result
 X=np.array([r[1] for r in train]);y=np.array([r[2] for r in train]);mean=X.mean(axis=0);std=X.std(axis=0);std[std<1e-10]=1;Z=np.column_stack([np.ones(len(X)),(X-mean)/std]);penalty=np.eye(Z.shape[1])*10;penalty[0,0]=0;beta=np.linalg.solve(Z.T@Z+penalty,Z.T@y)
 # The fitted direct lead is fixed. Later periods require unobserved inputs and stay unavailable.
 start,end=next_period(cutoff,gran,lead);f=features(region,start)
 if f is None:return result
 log=float(np.r_[1.,(f[0]-mean)/std]@beta)
 if log>=math.log(np.finfo(float).max/f[1]):return result
 value=max(0.,math.expm1(log)*f[1])
 result.update(status='OK',modelId='pooled_ridge_all_metrics',ridgePenalty=10,trainingRows=len(train),points=[dict(periodStart=start,periodEnd=end,value=value,status='FORECAST',lowerBound=None,upperBound=None,intervalLevel=None,scenarioId=None)])
 if horizon>1:result['limitations'].append('Підтримано лише перший майбутній період: наступні лагові входи ще не спостерігалися.')
 return result
