"""Demand paths from growth pooled across regions.
One region has four comparable years, so its own errors cannot calibrate a range.
All regions together give dozens of observed changes; their quantiles set the three paths.
"""
import datetime as dt, math, statistics
from engine import SEASONS, comparable_tail, next_period, predict, quantile_radius, regime_start

MODEL='panel_growth'
MIN_ERRORS=15
SPAN={'annual':12,'quarterly':3,'monthly':1}

def period_start(day,gran):
    month=(day.month-1)//SPAN[gran]*SPAN[gran]+1
    return f'{day.year}-{month:02}-01'

def quantile(values,q):
    values=sorted(values);i=q*(len(values)-1);low=math.floor(i);high=math.ceil(i)
    return values[low]+(values[high]-values[low])*(i-low)

def base_model(size,season):return 'seasonal_naive' if season>1 and size>=season else 'last_value'

def one_step(tail,season):
    """(target period, actual, base forecast), each from its training prefix only."""
    rows=[]
    for i in range(1,len(tail)):
        values=[r['value'] for r in tail[:i]]
        if season>1 and len(values)<season:continue
        guess=predict(base_model(i,season),values,1,season)[0]
        if guess>0 and tail[i]['value']>0:rows.append((tail[i]['periodStart'],tail[i]['value'],guess))
    return rows

def panel(payload,regime):
    groups={}
    for r in payload.get('supportingObservations') or []:
        if r['metric']==payload['metric'] and r['granularity']==payload['granularity'] and r['regionId']!='ukraine-total':
            groups.setdefault(r['regionId'],[]).append(r)
    tails={k:comparable_tail(sorted(v,key=lambda r:r['periodStart'])) for k,v in groups.items()}
    return {k:t for k,t in tails.items() if t and t[-1]['periodStart']>=regime}

def backtest(checks,region):
    """Each forecast uses only growth observed before its target period."""
    actual=[];model=[];naive=[];points=[]
    for period in sorted({p for rows in checks.values() for p,_,_ in rows}):
        past=[math.log(a/g) for rows in checks.values() for p,a,g in rows if p<period]
        if len(past)<MIN_ERRORS:continue
        shift=math.exp(statistics.median(past)/2)
        for key,rows in checks.items():
            for p,a,g in rows:
                if p!=period:continue
                actual.append(a);model.append(g*shift);naive.append(g)
                if key==region:points.append(dict(period=p,actual=a,predicted=g*shift))
    if not actual:return None
    wape=lambda predicted:100*sum(abs(a-p) for a,p in zip(actual,predicted))/sum(actual)
    return dict(checks=len(actual),errorPct=wape(model),baselineErrorPct=wape(naive),points=points)

def enrich(payload,result):
    """Attach three paths; leave the result untouched when there is nothing comparable to extend."""
    gran=payload['granularity'];season=SEASONS[gran];mode=payload['mode'];asof=dt.date.fromisoformat(payload['asOf'])
    if mode=='historical' or (mode=='forecast' and result['status']=='OK'):return result
    tail=comparable_tail(payload['observations']);regime=regime_start(asof.isoformat())
    if not tail or tail[-1]['periodStart']<regime or tail[-1]['value']<=0:return result
    region=tail[-1]['regionId'];tails=panel(payload,regime)
    checks={k:one_step(t,season) for k,t in tails.items()}
    errors=[math.log(a/g) for rows in checks.values() for _,a,g in rows]
    if len(errors)>=MIN_ERRORS:
        middle=statistics.median(errors);growth=middle/2
        low,high,outer_low,outer_high=(quantile(errors,q)-middle for q in (.2,.8,.1,.9))
        basis=f'Зміни показника в {len(tails)} регіонах України з 2022 року: {len(errors)} спостережень.'
    else:
        # A single national series: symmetric range from its own one-step changes, no assumed trend.
        own=[math.log(b['value']/a['value']) for a,b in zip(tail,tail[1:]) if a['value']>0 and b['value']>0]
        if quantile_radius(own) is None:return result
        growth=0.;high=quantile_radius(own,.6);outer_high=quantile_radius(own);low=-high;outer_low=-outer_high;errors=own
        basis=f'Власні коливання ряду за {len(own)} періодів.'
    current=period_start(asof,gran);future=next_period(current,gran)[0]
    lead=1
    while next_period(tail[-1]['periodStart'],gran,lead)[0]<future:lead+=1
    first,last=(1,lead-1) if mode=='nowcast' else (lead,lead+payload['horizon']-1)
    if last<first:return result
    def path(values,offset):
        """Growth accumulates with each repeated cycle; the spread grows with its square root."""
        model=base_model(len(values),season);points=[]
        for i,guess in enumerate(predict(model,values,last,season),1):
            cycles=math.ceil(i/season) if model=='seasonal_naive' else i
            points.append(guess*math.exp(growth*cycles+offset*math.sqrt(cycles)))
        return points
    values=[r['value'] for r in tail]
    lines={name:path(values,o) for name,o in (('pessimistic',low),('baseline',0.),('optimistic',high))}
    bounds=list(zip(path(values,outer_low),path(values,outer_high)))
    chosen=((payload.get('scenarioAssumptions') or {}).get('type') or 'baseline') if mode=='scenarios' else 'baseline'
    def point(name,i):
        start,end=next_period(tail[-1]['periodStart'],gran,i);ranged=name=='baseline'
        return dict(periodStart=start,periodEnd=end,value=lines[name][i-1],status='FORECAST' if start>=future else 'ESTIMATED',
            lowerBound=bounds[i-1][0] if ranged else None,upperBound=bounds[i-1][1] if ranged else None,
            intervalLevel=.8 if ranged else None,scenarioId=name if mode=='scenarios' else None)
    reference=values[-season+(last-1)%season] if base_model(len(values),season)=='seasonal_naive' else values[-1]
    result.update(status='OK',kind='EXPLORATORY',reasons=[],modelId=MODEL,origin=tail[-1]['periodEnd'],
        trainingPeriod=[tail[0]['periodStart'],tail[-1]['periodEnd']],
        points=[point(chosen,i) for i in range(first,last+1)],
        trajectories=[dict(id=n,changePct=100*(lines[n][-1]/reference-1),points=[point(n,i) for i in range(1,last+1)]) for n in lines],
        backtest=backtest(checks,region),
        regionalForecast={k:path([r['value'] for r in t],0.)[first-1] for k,t in tails.items() if t[-1]['periodStart']==tail[-1]['periodStart']},
        projectionMetadata=dict(firstFuturePeriod=future,leadFromLastObservation=lead,comparablePeriods=len(tail),selectionPeriods=[],inputMetric=payload['metric']),
        selectedModelReason='Власна історія області коротка, тому темп зростання взято зі змін у всіх регіонах і зменшено вдвічі: так похибка на минулих роках менша, ніж у прогнозу без змін.',
        intervalMethod='Діапазон між 10-м і 90-м процентилями змін, спостережених у регіонах; з горизонтом він ширшає.',
        scenarioAssumptions=dict(type=chosen,basis=basis,optimistic='20% найсильніших змін',pessimistic='20% найслабших змін') if mode=='scenarios' else None,
        limitations=['Орієнтовний прогноз за коротким рядом, не гарантія.',
            'Сценарії показують, як змінювався попит у найсильніших і найслабших випадках; вплив окремих причин не виділено.',
            'Модель не передбачає перебіг війни.'])
    return result
