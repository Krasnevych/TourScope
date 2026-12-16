import math,unittest
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from engine import forecast,next_period
from pooled import enrich
from projection import project

def rows(region,values,start='2022-01-01',gran='annual',metric='arrivals'):
    out=[]
    for i,v in enumerate(values):
        s,e=(start,next_period(start,gran,0)[1]) if i==0 else next_period(start,gran,i)
        out.append(dict(id=f'{region}-{s}',regionId=region,metric=metric,unit='count',periodStart=s,periodEnd=e,granularity=gran,
            value=v,status='OBSERVED' if v is not None else 'MISSING',sourceId='s',sourceUrl='https://stat.gov.ua',publicationDate=None,coverage='c',methodologicalVersion='m'))
    return out
def run(mode,own,others=None,horizon=2,gran='annual',scenario=None,asof='2026-12-17'):
    payload=dict(metric='arrivals',granularity=gran,horizon=horizon,mode=mode,asOf=asof,observations=own,supportingObservations=others or [],
        scenarioAssumptions={'type':scenario} if scenario else None)
    return enrich(payload,project(payload) if mode=='projection' else forecast(payload))
PANEL=[r for i in range(10) for r in rows(f'r{i}',[100*(1+.03*i)**t for t in range(4)])]

class Pooled(unittest.TestCase):
    def test_scenarios_return_three_ordered_widening_paths(self):
        r=run('scenarios',rows('r5',[100,110,120,130]),PANEL,scenario='optimistic')
        paths={t['id']:[p['value'] for p in t['points']] for t in r['trajectories']}
        self.assertEqual([p['periodStart'] for p in r['points']],['2027-01-01','2028-01-01'])
        self.assertEqual([p['value'] for p in r['points']],paths['optimistic'][1:])
        gaps=[o-p for o,p in zip(paths['optimistic'],paths['pessimistic'])]
        self.assertTrue(0<gaps[0]<gaps[1]<gaps[2])
        self.assertTrue(all(p<b<o for p,b,o in zip(paths['pessimistic'],paths['baseline'],paths['optimistic'])))
    def test_every_tab_shares_the_same_baseline(self):
        own=rows('r5',[100,110,120,130]);points=[run(m,own,PANEL)['points'] for m in ('projection','forecast','scenarios')]
        self.assertEqual([p['value'] for p in points[0]],[p['value'] for p in points[1]])
        self.assertEqual([p['value'] for p in points[0]],[p['value'] for p in points[2]])
        self.assertTrue(all(p['lowerBound']<p['value']<p['upperBound'] for p in points[0]))
    def test_nowcast_covers_only_unpublished_periods(self):
        r=run('nowcast',rows('r5',[100,110,120,130]),PANEL)
        self.assertEqual([(p['periodStart'],p['status']) for p in r['points']],[('2026-01-01','ESTIMATED')])
    def test_backtest_ignores_later_growth(self):
        later=[dict(r,value=r['value']*9) if r['periodStart']=='2025-01-01' else r for r in PANEL]
        a,b=(run('forecast',[r for r in p if r['regionId']=='r5'],p)['backtest'] for p in (PANEL,later))
        self.assertEqual([p['predicted'] for p in a['points']],[p['predicted'] for p in b['points']])
    def test_region_without_current_data_gets_no_numbers(self):
        r=run('scenarios',rows('kherson',[100,None,None,None]),PANEL)
        self.assertEqual((r['status'],r['points']),('INSUFFICIENT_DATA',[]))
        self.assertNotIn('trajectories',r)
    def test_single_national_series_uses_its_own_changes(self):
        own=rows('ukraine-total',[100,110,105,120,130,140,150,145,140],'2026-01-01','monthly')
        r=run('scenarios',own,horizon=3,gran='monthly')
        self.assertEqual(len(r['points']),3);self.assertIsNone(r['backtest'])
        self.assertTrue(all(math.isfinite(p['value']) for t in r['trajectories'] for p in t['points']))
if __name__=='__main__':unittest.main()
