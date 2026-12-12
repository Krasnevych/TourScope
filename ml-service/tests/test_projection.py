import unittest,json,pathlib,sys,copy
ROOT=pathlib.Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'ml-service'))
from projection import project
class ProjectionTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.base=json.loads((ROOT/'data/verified-dataset.json').read_text());cls.tax=json.loads((ROOT/'data/tax-dashboard-observations.json').read_text());cls.factors=json.loads((ROOT/'data/factors-dataset.json').read_text())
 def request(self,metric='arrivals',region='lviv',gran='annual'):
  records=self.tax['observations'] if gran=='quarterly' else self.base['observations']
  return copy.deepcopy(dict(metric=metric,granularity=gran,asOf='2026-12-12',horizon=2,observations=sorted([r for r in records if r['regionId']==region and r['metric']==metric and r['granularity']==gran],key=lambda r:r['periodStart']),supportingObservations=self.base['observations'],supportingFactors=self.factors['records'],factorVersion=self.factors['version']))
 def test_all_six_targets_and_correct_future_periods(self):
  for metric in ['arrivals','overnight_stays','establishments','bed_places','rooms','taxable_accommodation_nights']:
   q=self.request(metric,gran='quarterly' if metric=='taxable_accommodation_nights' else 'annual');r=project(q)
   self.assertEqual(r['status'],'OK');self.assertEqual(r['kind'],'EXPLORATORY');self.assertEqual(len(r['points']),2);self.assertEqual(r['points'][0]['periodStart'],'2027-01-01')
   self.assertTrue(all(p['value']>=0 for p in r['points']));self.assertEqual(r['projectionMetadata']['inputMetric'],metric)
 def test_short_history_can_produce_point_without_fabricating_interval(self):
  r=project(self.request());self.assertEqual(r['status'],'OK');self.assertIsNone(r['points'][0]['lowerBound']);self.assertIsNone(r['points'][0]['intervalLevel']);self.assertEqual(r['projectionMetadata']['comparablePeriods'],4)
 def test_one_current_observation_supports_explicit_low_reliability_level_projection(self):
  q=self.request();q['observations']=q['observations'][-1:];r=project(q)
  self.assertEqual(r['status'],'OK');self.assertEqual(r['modelId'],'last_value');self.assertIsNone(r['points'][0]['intervalLevel']);self.assertEqual(r['points'][0]['value'],q['observations'][0]['value']);self.assertEqual(r['projectionMetadata']['comparablePeriods'],1)
 def test_prewar_or_missing_recent_history_not_extrapolated(self):
  r=project(self.request(region='donetsk'));self.assertEqual(r['status'],'INSUFFICIENT_DATA');self.assertEqual(r['points'],[])
 def test_multivariate_candidate_uses_five_distinct_metrics_without_accuracy_claim(self):
  r=project(self.request());candidate=r['crossMetricExperiment'];self.assertEqual(candidate['status'],'OK');self.assertEqual(len(candidate['usedMetrics']),5);self.assertEqual(candidate['validationFolds'],0);self.assertIsNone(candidate['points'][0]['intervalLevel']);self.assertEqual(candidate['factorVersion'],self.factors['version'])
 def test_candidate_cannot_use_future_target_or_factors(self):
  q=self.request();original=project(q)['crossMetricExperiment']['points'];mutated=copy.deepcopy(q)
  future={**mutated['supportingObservations'][0], 'periodStart':'2026-01-01','periodEnd':'2026-12-31','value':99999999,'granularity':'annual'};mutated['supportingObservations'].append(future)
  for f in mutated['supportingFactors']:
   if f['periodStart']>'2025-01-01':f['value']=99999999
  self.assertEqual(project(mutated)['crossMetricExperiment']['points'],original)
 def test_short_annual_series_compares_trend_on_identical_one_step_windows(self):
  q=self.request('overnight_stays',region='rivne');r=project(q)
  self.assertEqual(r['modelId'],'drift');self.assertEqual(r['projectionMetadata']['selectionHorizon'],1)
  self.assertEqual(r['projectionMetadata']['selectionPeriods'],['2024-01-01','2025-01-01'])
  self.assertGreater(r['points'][1]['value'],r['points'][0]['value']);self.assertIsNone(r['points'][0]['intervalLevel'])
 def test_annual_stock_forecasts_are_levels_not_sums(self):
  r=project(self.request('rooms'));self.assertEqual(r['projectionMetadata']['inputMetric'],'rooms');self.assertEqual(len(r['points']),2)
 def test_estimated_targets_are_rejected(self):
  q=self.request();q['observations'][0]['status']='ESTIMATED'
  with self.assertRaises(ValueError):project(q)
