"""Regression checks on the real reviewed DPS/factor snapshots."""
import copy,json,pathlib,sys,unittest
ROOT=pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'ml-service'))
from multifactor import run,quarter,period
class MultifactorTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  f=json.loads((ROOT/'data/factors-dataset.json').read_text());t=json.loads((ROOT/'data/tax-dashboard-observations.json').read_text())
  cls.payload=dict(regionId='lviv',asOf='2026-12-12',factorVersion=f['version'],observations=t['observations'],factors=f['records'])
 def test_real_snapshots_reproducible_dates_units_and_intervals(self):
  a=run(self.payload);b=run(self.payload)
  self.assertEqual(a['modes'],b['modes']);self.assertEqual(a['targetMetric'],'taxable_accommodation_nights')
  now,future=a['modes'];self.assertEqual(now['point']['periodStart'],'2026-07-01');self.assertEqual(future['point']['periodStart'],'2027-01-01')
  for m in a['modes']:
   p=m['point'];self.assertGreaterEqual(p['lowerBound'],0);self.assertLessEqual(p['lowerBound'],p['value']);self.assertGreaterEqual(p['upperBound'],p['value']);self.assertEqual(p['intervalLevel'],.8)
  self.assertEqual(now['point']['status'],'ESTIMATED');self.assertEqual(future['point']['status'],'FORECAST')
 def test_future_targets_cannot_change_earlier_predictions(self):
  original=run(self.payload);modified=copy.deepcopy(self.payload)
  cutoff=quarter('2025-10-01')
  for r in modified['observations']:
   if quarter(r['periodStart'])>=cutoff:r['value']=r['value']*1000+123
  changed=run(modified)
  for i in range(2):
   old={h['periodStart']:h['predictions'] for h in original['modes'][i]['backtest']}
   new={h['periodStart']:h['predictions'] for h in changed['modes'][i]['backtest']}
   self.assertEqual(old['2025-10-01'],new['2025-10-01'])
 def test_future_realized_factors_do_not_leak_into_forecast(self):
  original=run(self.payload);modified=copy.deepcopy(self.payload)
  # Q4 2025 direct forecast can only access Q2 2025 factors or earlier.
  for f in modified['factors']:
   if quarter(f['periodStart'])>quarter('2025-04-01') and f['value'] is not None:f['value']+=10000
  changed=run(modified)
  a=next(h for h in original['modes'][1]['backtest'] if h['periodStart']=='2025-10-01')
  b=next(h for h in changed['modes'][1]['backtest'] if h['periodStart']=='2025-10-01')
  self.assertEqual(a['predictions'],b['predictions'])
 def test_model_selection_identical_windows_sparse_regression_excluded(self):
  a=run(self.payload)
  for m in a['modes']:
   chosen=[e for e in m['evaluations'] if e['modelId'] in m['selectionCandidates']]
   self.assertTrue(all(e['periods']==chosen[0]['periods'] for e in chosen))
  self.assertNotIn('pooled_ridge',a['modes'][1]['selectionCandidates'])
  self.assertEqual(next(e['folds'] for e in a['modes'][1]['evaluations'] if e['modelId']=='pooled_ridge'),2)
 def test_unavailable_factors_and_unobserved_regions_no_synthetic_substitution(self):
  p=copy.deepcopy(self.payload);p['regionId']='crimea';self.assertEqual(run(p)['modes'],[])
  p=copy.deepcopy(self.payload);p['factors']=[]
  a=run(p);self.assertEqual(a['modes'][0]['status'],'INSUFFICIENT_DATA');self.assertIsNone(a['modes'][0]['point'])
 def test_duplicate_and_negative_targets_rejected(self):
  p=copy.deepcopy(self.payload);p['observations'].append(p['observations'][0])
  with self.assertRaises(ValueError):run(p)
  p=copy.deepcopy(self.payload);p['observations'][0]['value']=-1
  with self.assertRaises(ValueError):run(p)
 def test_zero_actuals_do_not_fabricate_percentage_accuracy(self):
  p=copy.deepcopy(self.payload)
  for r in p['observations']: r['value']=0
  result=run(p)
  for m in result['modes']:
   for e in m['evaluations']:
    self.assertIsNone(e['wape']);self.assertIsNone(e['mase']);self.assertIsNone(e['intervalCoverage'])
 def test_period_calendar(self):
  self.assertEqual(period(quarter('2024-02-29')),('2024-01-01','2024-03-31'))
