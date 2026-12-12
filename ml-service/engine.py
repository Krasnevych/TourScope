"""Versioned, deterministic forecasting from caller-supplied verified observations.
No synthetic data, network fetching, war multipliers, interpolation or global preprocessing.
"""
import calendar, datetime as dt, math, statistics, warnings
from typing import Any
VERSION = '3.3.0'
SEASONS = {'annual':1,'quarterly':4,'monthly':12}
EVENTS = [('2014-01-01','Conflict/occupation; source coverage excludes affected areas'),('2018-01-01','Accommodation methodology change'),('2020-01-01','COVID-19 disruption'),('2022-01-01','Full-scale invasion; annual period includes February 24')]

def next_period(value, granularity, steps=1):
    d=dt.date.fromisoformat(value);months={'annual':12,'quarterly':3,'monthly':1}[granularity]*steps
    i=d.year*12+d.month-1+months;y,m=divmod(i,12);m+=1
    start=dt.date(y,m,1);i+= {'annual':12,'quarterly':3,'monthly':1}[granularity];ey,em=divmod(i,12)
    return start.isoformat(),(dt.date(ey,em+1,1)-dt.timedelta(days=1)).isoformat()

def regime_start(period):
    return max((date for date,_ in EVENTS if date<=period),default='0001-01-01')

def comparable_tail(observations):
    """Use only contiguous observed values in the latest comparable regime.
    Missing/latest suppressed rows are preserved by caller and block freshness checks.
    Every backtest invokes this with its training prefix only.
    """
    if not observations:return []
    last=observations[-1];tail=[];threshold=regime_start(last['periodStart'])
    for row in reversed(observations):
        if row['status']!='OBSERVED' or row['value'] is None or 'REVISION_CONFLICT' in row.get('qualityFlags',[]):break
        if row['coverage']!=last['coverage'] or row['methodologicalVersion']!=last['methodologicalVersion'] or row['periodStart']<threshold:break
        if tail and next_period(row['periodStart'],row['granularity'])[0]!=tail[-1]['periodStart']:break
        tail.append(row)
    return list(reversed(tail))

def minimum_calibration_size(level):
    """Smallest n for which ceil((n+1)*level) <= n, no invented tail quantile."""
    if not 0 < level < 1: raise ValueError('Interval level must be between zero and one')
    n=1
    while math.ceil((n+1)*level-1e-12)>n:n+=1
    return n

def fit_requirement(model, season):
    """Identifiability/initialization requirements, not a universal sample cutoff."""
    if model in ('last_value','historical_mean'):return 1, 'One observed level identifies a level forecast; empirical interval calibration is a separate eligibility requirement.'
    if model=='drift':return 2, 'An observed difference requires two values.'
    if model=='damped_trend':return 3, 'At least two observed changes are needed for a robust median slope.'
    if model=='seasonal_naive':return max(2,season), 'One complete observed seasonal cycle is needed to repeat its positions.'
    if model in ('ets','holt_winters'):return max(8,2*season), 'Estimate level/trend/damping/smoothing and initialize two seasonal cycles where seasonal.'
    if model=='sarima':return max(12,3*season), 'Differencing and AR/MA estimation require residual degrees of freedom and seasonal initialization.'
    if model=='ridge_lags':
        lags=set([1,2,season]);return max(lags)+3*(len(lags)+1), 'At least three training rows per intercept/lag coefficient after lag construction.'
    raise ValueError('Unregistered model')

def predict(model, values, horizon, season):
    minimum,reason=fit_requirement(model,season)
    if len(values)<minimum:raise ValueError(f'{model}: {len(values)} comparable observations; {minimum} required. {reason}')
    if model=='last_value':p=[values[-1]]*horizon
    elif model=='historical_mean':p=[statistics.mean(values)]*horizon
    elif model=='drift':p=[values[-1]+h*(values[-1]-values[0])/(len(values)-1) for h in range(1,horizon+1)]
    elif model=='damped_trend':
        slope=statistics.median([b-a for a,b in zip(values,values[1:])]);p=[values[-1]+slope*sum(.8**i for i in range(1,h+1)) for h in range(1,horizon+1)]
    elif model=='seasonal_naive':
        if season<=1 or len(values)<season:raise ValueError('One full seasonal cycle required')
        p=[values[-season+(h%season)] for h in range(horizon)]
    elif model in ('ets','holt_winters'):
        if len(values)<max(8,2*season):raise ValueError('Insufficient observations for ETS/Holt-Winters')
        from statsmodels.tsa.holtwinters import ExponentialSmoothing
        with warnings.catch_warnings():
            warnings.simplefilter('ignore')
            fit=ExponentialSmoothing(values,trend='add',damped_trend=True,seasonal='add' if season>1 else None,seasonal_periods=season if season>1 else None,initialization_method='estimated').fit(optimized=True)
        p=list(fit.forecast(horizon))
    elif model=='sarima':
        if len(values)<max(12,3*season):raise ValueError('Insufficient observations for SARIMA')
        from statsmodels.tsa.statespace.sarimax import SARIMAX
        with warnings.catch_warnings():
            warnings.simplefilter('ignore')
            fit=SARIMAX(values,order=(1,1,0),seasonal_order=(0,1,1,season) if season>1 else (0,0,0,0),enforce_stationarity=False,enforce_invertibility=False).fit(disp=False,maxiter=100)
        if not fit.mle_retvals.get('converged',True):raise ValueError('SARIMA did not converge')
        p=list(fit.forecast(horizon))
    elif model=='ridge_lags':
        # Scale/fit exclusively on the current training prefix. No future factors.
        # Eligibility is derived from lag count and residual degrees of freedom above.
        import numpy as np
        lags=sorted(set([1,2,season]));start=max(lags)
        X=np.array([[values[i-l] for l in lags] for i in range(start,len(values))]);y=np.array(values[start:])
        mean=X.mean(axis=0);scale=X.std(axis=0);scale[scale==0]=1;Z=np.c_[np.ones(len(X)),(X-mean)/scale]
        penalty=np.eye(Z.shape[1]);penalty[0,0]=0;beta=np.linalg.solve(Z.T@Z+penalty,Z.T@y)
        seq=list(values);p=[]
        for _ in range(horizon):
            z=np.r_[1,(np.array([seq[-l] for l in lags])-mean)/scale];v=max(0,float(z@beta));seq.append(v);p.append(v)
    else:raise ValueError('Unregistered model')
    if not all(math.isfinite(float(x)) for x in p):raise ValueError('Non-finite model result')
    return [max(0,float(x)) for x in p]

def metrics(actual,predicted,scales=None,intervals=None):
    if not actual:return None
    errors=[p-a for a,p in zip(actual,predicted)];n=len(actual);total=sum(abs(x) for x in actual)
    pairs=[(abs(a-p)/s) for a,p,s in zip(actual,predicted,scales or []) if s is not None and s>0]
    # Do not hide undefined MASE folds by averaging only defined folds.
    mase=statistics.mean(pairs) if len(pairs)==n else None
    ratios=[2*abs(a-p)/(abs(a)+abs(p)) if abs(a)+abs(p)>0 else 0 for a,p in zip(actual,predicted)]
    valid=[(a,bounds) for a,bounds in zip(actual,intervals or []) if bounds is not None]
    return dict(mae=sum(abs(e) for e in errors)/n,rmse=math.sqrt(sum(e*e for e in errors)/n),mase=mase,wape=sum(abs(e) for e in errors)/total*100 if total>0 else None,smape=statistics.mean(ratios)*100,bias=statistics.mean(errors),intervalCoverage=statistics.mean(lo<=a<=hi for a,(lo,hi) in valid) if valid else None,intervalWidth=statistics.mean(hi-lo for _,(lo,hi) in valid) if valid else None)

def quantile_radius(errors,level=.8):
    # Finite-sample conformal rank, calibrated only from earlier origin errors.
    rank=math.ceil((len(errors)+1)*level-1e-12)
    if rank>len(errors):return None
    return sorted(abs(e) for e in errors)[rank-1]

def evaluate(observations,horizons,model_ids):
    evaluations=[];season=SEASONS[observations[0]['granularity']] if observations else 1
    for horizon in horizons:
        for model in model_ids:
            actual=[];predicted=[];scales=[];baselines=[];periods=[];groups={};errors=[];calibration=[];bounds=[];calibration_key=None
            for origin in range(1,len(observations)-horizon+1):
                train=comparable_tail(observations[:origin]);test=observations[origin+horizon-1];last=observations[origin-1]
                if len(train)<1 or test['status']!='OBSERVED' or test['value'] is None or 'REVISION_CONFLICT' in test.get('qualityFlags',[]):continue
                if next_period(last['periodStart'],last['granularity'],horizon)[0]!=test['periodStart']:continue
                # A forecast cannot use the actual future regime to train; the test remains a genuine disruption error.
                try:p=predict(model,[x['value'] for x in train],horizon,season)[-1]
                except (ValueError,ImportError,ArithmeticError) as e:
                    if str(e) not in errors:errors.append(str(e))
                    continue
                values=[x['value'] for x in train];lag=season
                scale=statistics.mean(abs(values[i]-values[i-lag]) for i in range(lag,len(values))) if len(values)>lag else None
                key=(train[-1]['coverage'],train[-1]['methodologicalVersion'],regime_start(train[-1]['periodStart']))
                if key!=calibration_key:calibration=[];calibration_key=key
                radius=quantile_radius(calibration)
                bounds.append((max(0,p-radius),p+radius) if radius is not None else None)
                actual.append(test['value']);predicted.append(p);scales.append(scale);baselines.append(values[-1]);periods.append(test['periodStart'])
                group=regime_start(test['periodStart']);groups.setdefault(group,([],[],[]));groups[group][0].append(test['value']);groups[group][1].append(p);groups[group][2].append(scale)
                if (test['coverage'],test['methodologicalVersion'],regime_start(test['periodStart']))==key:
                    calibration.append(test['value']-p)
            if actual:
                result=metrics(actual,predicted,scales,bounds);baseline=sum(abs(a-b) for a,b in zip(actual,baselines))/len(actual)
                evaluations.append(dict(modelId=model,horizon=horizon,folds=len(actual),metrics=result,baselineMAE=baseline,beatsBaseline=result['mae']<baseline,periods=periods,disruptionMetrics={g:metrics(*v) for g,v in groups.items()},errors=errors,validationPoints=[dict(period=period,actual=a,predicted=p,baseline=b,scale=scale) for period,a,p,b,scale in zip(periods,actual,predicted,baselines,scales)]))
            else:
                evaluations.append(dict(modelId=model,horizon=horizon,folds=0,metrics=dict(mae=None,rmse=None,mase=None,wape=None,smape=None,bias=None,intervalCoverage=None,intervalWidth=None),baselineMAE=None,beatsBaseline=False,periods=[],disruptionMetrics={},errors=errors or ['No eligible chronological folds; error metrics are undefined']))
    return evaluations

def validate_observations(payload):
    observations=payload['observations']; gran=payload['granularity']; asof=dt.date.fromisoformat(payload.get('asOf',dt.date.today().isoformat()))
    ids=set();last=None
    for row in observations:
        if row.get('isCumulative'):raise ValueError('Cumulative values cannot enter period-demand training')
        if row['id'] in ids:raise ValueError('Duplicate observation')
        ids.add(row['id'])
        if last and row['periodStart']<=last:raise ValueError('Observations must be strictly chronological')
        last=row['periodStart']
        if row['granularity']!=gran or row['metric']!=payload['metric']:raise ValueError('Mixed metric or granularity')
        if row['regionId']!=observations[0]['regionId'] or row['unit']!=observations[0]['unit']:raise ValueError('Mixed region or unit')
        if dt.date.fromisoformat(row['periodEnd'])>asof:raise ValueError('Future observation cannot be a training target')
        if row['status']=='OBSERVED' and (row['value'] is None or not math.isfinite(row['value']) or row['value']<0):raise ValueError('Invalid observed value')
        if row['status'] not in ('OBSERVED','MISSING','SUPPRESSED','NOT_APPLICABLE'):raise ValueError('Estimated or synthetic observations cannot train production models')
        if not row.get('sourceId') or not (row.get('sourceUrl','').startswith('https://') or row.get('sourceUrl','').startswith('http://www.dneprstat.gov.ua/')):raise ValueError('Missing provenance')
        # Training cannot use a publication not available at the requested as-of.
        if row.get('publicationDate') and dt.date.fromisoformat(row['publicationDate'])>asof:raise ValueError('Observation publication is later than as-of date')

def forecast(payload):
    observations=payload['observations'];horizon=payload['horizon'];gran=payload['granularity'];mode=payload.get('mode','forecast');asof=dt.date.fromisoformat(payload.get('asOf',dt.date.today().isoformat()))
    generated=dt.datetime.now(dt.timezone.utc).isoformat();season=SEASONS[gran]
    limits=['Revised-data hindcasts: historical publication vintages unavailable; not real-time accuracy.','No forecast of military developments or the end of war.','Prediction intervals are empirical; coverage can change under structural breaks.']
    result=dict(status='INSUFFICIENT_DATA',reasons=[],modelId=None,modelVersion=VERSION,generatedAt=generated,origin=None,horizon=horizon,trainingPeriod=None,points=[],evaluations=[],limitations=limits,intervalMethod=None,selectedModelReason=None,scenarioAssumptions=None)
    if not observations:result['reasons']=['Немає перевірених спостережень для вибраного регіону, показника та періодичності.'];return result
    validate_observations(payload)
    model_ids=['last_value','historical_mean','drift','damped_trend','ets','sarima','ridge_lags']
    if season>1:model_ids.extend(['seasonal_naive','holt_winters'])
    horizons=[h for h in ([1,2] if gran=='annual' else [1,3,6,12]) if h<=max(1,len(observations)//3)]
    if horizon not in horizons:horizons.append(horizon)
    result['evaluations']=evaluate(observations,horizons,model_ids)
    observed=[r for r in observations if r['status']=='OBSERVED']
    if observed:result['origin']=observed[-1]['periodEnd']
    tail=comparable_tail(observations)
    if mode=='historical':result['status']='UNSUPPORTED';result['reasons']=['Historical mode does not request predicted values.'];return result
    if mode=='nowcast':
        result['reasons']=['Для оцінки завершених неопублікованих періодів (nowcast) ще немає перевіреної моделі з актуальними допоміжними показниками.'];return result
    if mode=='scenarios':
        result['scenarioAssumptions']=payload.get('scenarioAssumptions')
        result['reasons']=['Вплив сценарних припущень на регіональний попит ще не перевірено на достатніх порівнянних даних. Числові сценарії недоступні.'];return result
    calibration_min=minimum_calibration_size(.8)
    result['eligibility']={
        'comparablePeriods':len(tail),'requiredCalibrationResiduals80':calibration_min,
        'requiredCalibrationResiduals95':minimum_calibration_size(.95),
        'models':[dict(modelId=m,minimumTrainingPeriods=fit_requirement(m,season)[0],reason=fit_requirement(m,season)[1],fitEligible=len(tail)>=fit_requirement(m,season)[0]) for m in model_ids],
    }
    if not tail:result['reasons'].append('Останні періоди відсутні або конфіденційні. Їх не можна заповнити вигаданою історією.')
    max_horizon={'annual':2,'quarterly':4,'monthly':12}[gran]
    if horizon>max_horizon:result['reasons'].append(f'Horizon exceeds validated limit of {max_horizon} {gran} periods.')
    if tail and next_period(tail[-1]['periodStart'],gran,horizon)[1]<asof.isoformat():result['reasons'].append('Запитаний прогноз повністю стосується минулого; немає перевіреної оцінки (nowcast), яка покриває затримку публікації.')
    if tail:
        first_start=next_period(tail[-1]['periodStart'],gran)[0]
        # Do not relabel already completed periods as future forecasts.
        if next_period(tail[-1]['periodStart'],gran)[1]<asof.isoformat():result['reasons'].append('Спершу потрібна перевірена оцінка (nowcast) завершених неопублікованих періодів; їх не можна називати майбутнім прогнозом.')
    # Current model selection uses only the latest comparable regime. Full-history
    # disruption hindcasts above remain disclosure, not current-regime calibration.
    recent=evaluate(tail,[horizon],model_ids) if tail else []
    pool=[e for e in recent if e['folds']>=calibration_min]
    baseline=next((e for e in pool if e['modelId']=='last_value'),None)
    if baseline is None:
        result['reasons'].append(f'У порівнянному актуальному ряді ({len(tail)} періодів) недостатньо перевірок для горизонту {horizon}: 80% інтервал потребує щонайменше {calibration_min} попередніх похибок. Це вимога скінченної квантильної калібрації, а не універсальний поріг історії.')
        return result
    common=set(baseline['periods'])
    for e in pool:common &= set(e['periods'])
    while len(common)<calibration_min and len(pool)>1:
        remove=min((e for e in pool if e['modelId']!='last_value'),key=lambda e:e['folds'])
        pool.remove(remove);common=set.intersection(*(set(e['periods']) for e in pool))
    if result['reasons']:return result
    def common_mae(e):
        points=[p for p in e['validationPoints'] if p['period'] in common]
        return statistics.mean(abs(p['actual']-p['predicted']) for p in points)
    winner=min(pool,key=lambda e:(common_mae(e),e['modelId']!='last_value'))
    if common_mae(winner)>=common_mae(baseline):winner=baseline
    result['selectionValidation']={'periods':sorted(common),'candidateMAE':{e['modelId']:common_mae(e) for e in pool},'regimeOnly':True}
    values=[r['value'] for r in tail];points=predict(winner['modelId'],values,horizon,season)
    # Horizon-specific residuals from comparable recent-regime origins only.
    residuals={}
    for h in range(1,horizon+1):
        es=[]
        for i in range(1,len(tail)-h+1):
            train=tail[:i]
            try:p=predict(winner['modelId'],[r['value'] for r in train],h,season)[-1]
            except (ValueError,ImportError,ArithmeticError):continue
            es.append(tail[i+h-1]['value']-p)
        residuals[h]=es
        if quantile_radius(es) is None:
            result['reasons']=['Insufficient recent-regime horizon-specific residuals for prediction intervals.'];return result
    result.update(status='OK',modelId=winner['modelId'],trainingPeriod=[tail[0]['periodStart'],tail[-1]['periodEnd']],intervalMethod='Finite-sample absolute residual quantiles, chronological recent-regime hindcasts. 80% needs 4 errors; 95% needs 19. Coverage not guaranteed after structural changes.',selectedModelReason='Lowest MAE on identical chronological windows; retain last-value baseline unless improved.')
    for i,value in enumerate(points,1):
        start,end=next_period(tail[-1]['periodStart'],gran,i);radius=quantile_radius(residuals[i])
        intervals=[]
        for level in (.8,.95):
            bound=quantile_radius(residuals[i],level)
            if bound is not None:intervals.append(dict(level=level,lowerBound=max(0,value-bound),upperBound=value+bound))
        result['points'].append(dict(periodStart=start,periodEnd=end,value=value,status='FORECAST',lowerBound=max(0,value-radius),upperBound=value+radius,intervalLevel=.8,scenarioId=None,intervals=intervals))
    return result
