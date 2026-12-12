"""Release-aware quarterly experiments; unknown vintages are disclosed, never backdated.
No future target or realized future explanatory value enters a training fold.
"""
from datetime import date, timedelta, datetime, timezone
import math
import numpy as np

VERSION = 'multifactor-1.0.0'
INDICATORS = ['usd_uah', 'cpi_growth', 'temperature_mean', 'precipitation_sum', 'reporting_tax_agents']
MODELS = ['last_value', 'seasonal_naive', 'pooled_ridge']

def quarter(s):
    d = date.fromisoformat(s[:10]); return d.year * 4 + (d.month - 1) // 3

def period(q):
    y, m = q // 4, (q % 4) * 3 + 1
    end = date(y + (m == 10), 1 if m == 10 else m + 3, 1) - timedelta(days=1)
    return f'{y:04d}-{m:02d}-01', end.isoformat()

def run(payload):
    region = payload['regionId']; asof = date.fromisoformat(payload['asOf'][:10])
    rows = payload['observations']; factors = payload['factors']
    targets = {}
    for r in rows:
        if r['metric'] != 'taxable_accommodation_nights' or r['granularity'] != 'quarterly': continue
        if r['status'] != 'OBSERVED' or r['value'] is None: continue
        if not math.isfinite(r['value']) or r['value'] < 0: raise ValueError('Invalid target')
        key = (r['regionId'], quarter(r['periodStart']))
        if key in targets: raise ValueError('Duplicate target')
        targets[key] = float(r['value'])
    xs = {}
    for f in factors:
        if f['granularity'] != 'quarterly' or f['value'] is None: continue
        if f['indicator'] not in INDICATORS: continue
        if not math.isfinite(f['value']): raise ValueError('Invalid factor')
        key = (f['regionId'], quarter(f['periodStart']), f['indicator'])
        if key in xs: raise ValueError('Duplicate factor')
        xs[key] = f
    regions = sorted({r for r, _ in targets})
    def xvalue(r, q, name, cutoff=None):
        f = xs.get((r, q, name)) or xs.get(('ukraine-total', q, name))
        if not f: return None
        if cutoff and date.fromisoformat(f['availableAt'][:10]) > cutoff: return None
        return f['value']
    def features(r, q, mode, cutoff=None):
        lag = 1 if mode == 'nowcast' else 3
        ylag, seasonal = targets.get((r, q-lag)), targets.get((r, q-4))
        if ylag is None or seasonal is None: return None
        fq = q if mode == 'nowcast' else q-2
        values = [xvalue(r, fq, i, cutoff) for i in INDICATORS[:-1]]
        agents = xvalue(r, q-lag, 'reporting_tax_agents', cutoff)
        if any(v is None for v in values) or agents is None: return None
        # Target scale uses only the available seasonal observation, not full-series statistics.
        scale = max(1., seasonal)
        return np.array([math.log1p(ylag), math.log1p(seasonal), *values,
                         math.log1p(agents), math.sin(2*math.pi*(q%4)/4),
                         math.cos(2*math.pi*(q%4)/4),
                         *[float(r == rr) for rr in regions]]), scale
    def predict(r, q, mode, cutoff=None):
        lag = 1 if mode == 'nowcast' else 3
        base = {'last_value': targets.get((r,q-lag)), 'seasonal_naive': targets.get((r,q-4))}
        current = features(r,q,mode,cutoff)
        # With assumed 90-day target release, at historical cutoff only q-lag targets exist.
        train = []
        if current:
            for (rr, tq), y in sorted(targets.items()):
                if tq > q-lag: continue
                f = features(rr,tq,mode)
                if f is not None: train.append((tq,f[0],math.log1p(y/f[1])))
        if current and len({t[0] for t in train}) >= 2:
            X=np.array([t[1] for t in train]); y=np.array([t[2] for t in train])
            mean=X.mean(axis=0); std=X.std(axis=0); std[std<1e-10]=1
            X=(X-mean)/std; xx=(current[0]-mean)/std
            X=np.column_stack([np.ones(len(X)),X]); xx=np.r_[1.,xx]
            penalty=np.eye(X.shape[1])*10.; penalty[0,0]=0
            beta=np.linalg.solve(X.T@X+penalty,X.T@y)
            log_value=float(xx@beta)
            if log_value < math.log(np.finfo(float).max / current[1]):
                value=math.expm1(log_value)*current[1]
                if math.isfinite(value): base['pooled_ridge']=max(0.,value)
        return {m:float(v) for m,v in base.items() if v is not None}
    latest=max((q for r,q in targets if r==region),default=None)
    result={'version':VERSION,'asOf':asof.isoformat(),'regionId':region,
            'factorVersion':payload['factorVersion'],'targetMetric':'taxable_accommodation_nights',
            'generatedAt':datetime.now(timezone.utc).isoformat(), 'modes':[],
            'limitations':[
                'Ретроспективна перевірка використовує переглянуті дані: історичні версії публікацій невідомі.',
                'Припущення перевірки: публікація цільових даних із затримкою 90 днів; чинників — 45 днів. Це не виміряні дати публікацій.',
                'Погода ERA5 — оцінка у довідковій точці, а не середня погода області.',
                'Коефіцієнти й асоціації не доводять причинності. Оподатковувані доби не є кількістю туристів.',
                'Невелика кількість часових контрольних періодів: результати попередні, не підтверджена точність у реальному часі.',
                'Модель описує податковий ряд воєнного періоду 2024–2026; не оцінює причинний ефект війни або військові події.']}
    if latest is None: return result
    for mode in ['nowcast','forecast']:
        history=[]
        for q in sorted({q for r,q in targets if r==region}):
            pred=predict(region,q,mode)
            if not all(m in pred for m in (MODELS if mode=='nowcast' else MODELS[:2])): continue
            actual=targets[region,q]
            history.append({'periodStart':period(q)[0], 'actual':actual,'predictions':pred})
        evaluations=[]
        for model in MODELS:
            errors=[h['predictions'][model]-h['actual'] for h in history if model in h['predictions']]
            actuals=[h['actual'] for h in history if model in h['predictions']]
            scales=[]
            lag=1 if mode=='nowcast' else 3
            for h in history:
                if model not in h['predictions']: continue
                origin=quarter(h['periodStart'])-lag
                differences=[abs(v-targets[rr,tq-4]) for (rr,tq),v in targets.items() if rr==region and tq<=origin and (rr,tq-4) in targets]
                scales.append(float(np.mean(differences)) if differences else None)
            mase=float(np.mean([abs(e)/scale for e,scale in zip(errors,scales)])) if errors and all(scale is not None and scale>0 for scale in scales) else None
            evaluations.append({'modelId':model,'folds':len(errors),
                'wape':float(sum(abs(e) for e in errors)/sum(actuals)*100) if actuals and sum(actuals)>0 else None,
                'mase':mase, 'intervalCoverage':None,
                'mae':float(np.mean(np.abs(errors))) if errors else None,
                'rmse':float(np.sqrt(np.mean(np.square(errors)))) if errors else None,
                'bias':float(np.mean(errors)) if errors else None,
                'periods':[h['periodStart'] for h in history if model in h['predictions']]})
        # Only compare candidates on identical periods. A sparse ridge experiment stays excluded.
        eligible=[e for e in evaluations if e['folds']>=4 and e['folds']==len(history)]
        selected=min(eligible,key=lambda e:(e['mae'],MODELS.index(e['modelId'])))['modelId'] if eligible else None
        targetq=latest+1 if mode=='nowcast' else quarter(asof.isoformat())+1
        start,end=period(targetq)
        pred=predict(region,targetq,mode,asof)
        reasons=[]; point=None
        if mode=='nowcast' and end>=asof.isoformat(): reasons.append('Період ще не завершився; це не nowcast.')
        if not selected: reasons.append('Недостатньо спільних часових контрольних періодів для калібрування.')
        if selected not in pred: reasons.append('Немає потрібних опублікованих цільових лагів або чинників.')
        if mode=='nowcast' and (asof-date.fromisoformat(end)).days<45: reasons.append('Чинники завершеного кварталу ще не мають достатньої затримки доступності.')
        if not reasons:
            # Maximum model error per temporal origin guards the finite candidate selection.
            errors=sorted(max(abs(h['predictions'][e['modelId']]-h['actual']) for e in eligible) for h in history)
            rank=math.ceil((len(errors)+1)*.8)
            if rank>len(errors): reasons.append('Немає скінченного 80% емпіричного інтервалу.')
            else:
                width=errors[rank-1]; value=pred[selected]
                point={'periodStart':start,'periodEnd':end,'value':value,
                       'lowerBound':max(0.,value-width),'upperBound':value+width,'intervalLevel':.8,
                       'status':'ESTIMATED' if mode=='nowcast' else 'FORECAST',
                       'intervalOffsets':[value-max(0.,value-width),width]}
        result['modes'].append({'mode':mode,'status':'OK' if point else 'INSUFFICIENT_DATA',
            'modelId':selected,'point':point,'reasons':reasons,'evaluations':evaluations,
            'backtest':history,'comparisonPeriods':[h['periodStart'] for h in history],
            'selectionCandidates':[e['modelId'] for e in eligible],
            'usedFactors':INDICATORS if selected=='pooled_ridge' else [],
            'featureRecipe':{'targetLag':1 if mode=='nowcast' else 3,'seasonalLag':4,
                             'factorLag':0 if mode=='nowcast' else 2,'ridgePenalty':10},
            'intervalMethod':'80% finite-sample rank of maximum candidate absolute error per temporal origin; revised-data, exchangeability uncertain'})
    return result
