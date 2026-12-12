import unittest,copy,datetime as dt,sys,pathlib,math
from unittest.mock import patch
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]))
from engine import forecast,predict,evaluate,comparable_tail,metrics,next_period,quantile_radius,minimum_calibration_size,fit_requirement
from main import app
from fastapi.testclient import TestClient

def rows(n=14,start=2022):
    return [dict(id=str(y),regionId='test-region',metric='overnight_stays',unit='count',periodStart=f'{y}-01-01',periodEnd=f'{y}-12-31',granularity='annual',value=float(y-start+1),status='OBSERVED',sourceId='isolated-test-fixture',sourceUrl='https://example.org/test-fixture',publicationDate=f'{y+1}-01-01',ingestedAt='2036-01-01T00:00:00Z',coverage='test-only-comparable-universe',methodologicalVersion='test-only',notes='ISOLATED TEST FIXTURE; never imported in production',rawFile='test-fixture',rawRow=y-start+2) for y in range(start,start+n)]
def request(o=None):return dict(observations=rows() if o is None else o,horizon=1,metric='overnight_stays',granularity='annual',mode='forecast',asOf='2036-01-01')
class EngineTests(unittest.TestCase):
 def test_baselines(self):
    self.assertEqual(predict('last_value',[1,2,3],2,1),[3,3]);self.assertEqual(predict('historical_mean',[1,2,3],1,1),[2]);self.assertEqual(predict('drift',[1,2,3],2,1),[4,5])
 def test_nonnegative(self):self.assertEqual(predict('drift',[30,20,10],3,1),[0,0,0])
 def test_seasonal(self):self.assertEqual(predict('seasonal_naive',list(range(24)),3,12),[12,13,14])
 def test_seasonal_insufficiency(self):
    with self.assertRaises(ValueError):predict('seasonal_naive',[1,2],2,12)
 def test_date_boundaries(self):
    self.assertEqual(next_period('2024-12-01','monthly'),('2025-01-01','2025-01-31'));self.assertEqual(next_period('2024-01-01','monthly'),('2024-02-01','2024-02-29'));self.assertEqual(next_period('2024-10-01','quarterly'),('2025-01-01','2025-03-31'))
 def test_zero_metrics(self):
    m=metrics([0,0],[0,0],[0,0]);self.assertIsNone(m['wape']);self.assertIsNone(m['mase']);self.assertEqual(m['smape'],0)
 def test_missing_and_estimated_not_training_targets(self):
    o=rows();o[-1].update(value=None,status='MISSING');self.assertEqual(comparable_tail(o),[]);self.assertEqual(forecast(request(o))['points'],[])
    o=rows();o[0]['status']='ESTIMATED'
    with self.assertRaises(ValueError):forecast(request(o))
 def test_no_interpolation_across_gap(self):
    o=rows();o[-3].update(value=None,status='MISSING');self.assertEqual(len(comparable_tail(o)),2)
 def test_regime_changes(self):
    o=rows(11,2015)
    self.assertEqual([r['periodStart'] for r in comparable_tail(o)],['2022-01-01','2023-01-01','2024-01-01','2025-01-01'])
 def test_coverage_change(self):
    o=rows();o[-1]['coverage']='changed';self.assertEqual(len(comparable_tail(o)),1)
 def test_publication_and_future_observation_leakage(self):
    q=request();q['observations'][-1]['publicationDate']='2099-01-01'
    with self.assertRaises(ValueError):forecast(q)
    q=request();q['asOf']='2030-01-01'
    with self.assertRaises(ValueError):forecast(q)
 def test_mixed_targets_and_regions_rejected(self):
    for change in [{'metric':'arrivals'},{'regionId':'other'},{'unit':'UAH'}]:
      q=request();q['observations'][-1].update(change)
      with self.assertRaises(ValueError):forecast(q)
 def test_chronological_windows_and_training_prefix_only(self):
    o=rows(8);seen=[]
    def spy(model,v,h,s):seen.append((len(v),v[-1]));return [v[-1]]*h
    with patch('engine.predict',side_effect=spy):e=evaluate(o,[1],['last_value'])[0]
    self.assertEqual(seen,[(i,float(i)) for i in range(1,8)]);self.assertEqual(e['folds'],7)
 def test_future_changes_do_not_change_past_fold_predictions(self):
    o=rows(10);a=evaluate(o,[1],['last_value'])[0];o[-1]['value']=99999;b=evaluate(o,[1],['last_value'])[0]
    self.assertEqual(a['periods'][:-1],b['periods'][:-1]);self.assertEqual(evaluate(o[:-1],[1],['last_value'])[0],evaluate(rows(9),[1],['last_value'])[0])
 def test_common_baseline_windows(self):
    data=rows(9);q=request(data);q['asOf']=next_period(data[-1]['periodStart'],'annual')[0];result=forecast(q);common=result['selectionValidation']['periods'];self.assertTrue(all(set(common).issubset(e['periods']) for e in result['evaluations'] if e['horizon']==1 and e['folds']>=4));self.assertLess(result['selectionValidation']['candidateMAE']['drift'],result['selectionValidation']['candidateMAE']['last_value'])
 def test_reproducible_valid_forecast_on_sufficient_test_fixture(self):
    a=forecast(request());b=forecast(request());self.assertEqual(a['status'],'OK');self.assertEqual(a['points'],b['points']);self.assertEqual(a['modelId'],'drift');self.assertEqual(a['points'][0]['value'],15);self.assertLessEqual(a['points'][0]['lowerBound'],15);self.assertGreaterEqual(a['points'][0]['upperBound'],15)
 def test_realistic_short_recent_regime_is_insufficient(self):
    a=forecast(request(rows(4)));self.assertEqual(a['status'],'INSUFFICIENT_DATA');self.assertEqual(a['points'],[])
 def test_nowcast_and_scenarios_require_validated_inputs(self):
    for mode in ['nowcast','scenarios']:
      q=request();q['mode']=mode;self.assertEqual(forecast(q)['points'],[])
 def test_no_relabeling_of_completed_unpublished_periods(self):
    q=request(rows(12));q['asOf']='2036-01-01';self.assertTrue(any('nowcast' in reason for reason in forecast(q)['reasons']))
 def test_finite_sample_interval_rank(self):
    self.assertIsNone(quantile_radius([1],.8));self.assertEqual(quantile_radius([1,2,3,4,5,6],.8),6)
 def test_health_and_api_schema(self):
    c=TestClient(app);self.assertEqual(c.get('/health').json()['syntheticData'],False);self.assertEqual(c.post('/forecast',json={**request(), 'horizon':0}).status_code,422);self.assertEqual(c.post('/forecast',json={'region':'lviv'}).status_code,422)
class V2EligibilityTests(unittest.TestCase):
 def test_interval_sample_sizes_are_derived_from_rank(self):
    self.assertEqual(minimum_calibration_size(.8),4);self.assertEqual(minimum_calibration_size(.95),19)
    self.assertIsNone(quantile_radius([1]*18,.95));self.assertEqual(quantile_radius([1]*19,.95),1)
 def test_model_specific_identifiability(self):
    self.assertEqual(fit_requirement('last_value',12)[0],1)
    self.assertEqual(fit_requirement('seasonal_naive',12)[0],12)
    self.assertEqual(fit_requirement('holt_winters',12)[0],24)
    self.assertGreater(fit_requirement('sarima',12)[0],fit_requirement('last_value',12)[0])
 def test_shortest_valid_eighty_interval_is_not_blocked_by_blanket_six_origins(self):
    q=request(rows(6));q['asOf']='2028-01-01'
    result=forecast(q)
    self.assertEqual(result['status'],'OK')
    self.assertEqual(result['eligibility']['requiredCalibrationResiduals80'],4)
    self.assertEqual(result['selectionValidation']['periods'],['2024-01-01','2025-01-01','2026-01-01','2027-01-01'])
    self.assertEqual([i['level'] for i in result['points'][0]['intervals']],[.8])
 def test_ninety_five_only_with_finite_calibration_rank(self):
    q=request(rows(21));q['asOf']='2043-01-01'
    result=forecast(q)
    self.assertEqual(result['status'],'OK')
    self.assertEqual([i['level'] for i in result['points'][0]['intervals']],[.8,.95])
 def test_current_selection_never_uses_prior_regime_windows(self):
    result=forecast(request(rows(11,2015)))
    self.assertEqual(result['status'],'INSUFFICIENT_DATA')
    self.assertEqual(result['eligibility']['comparablePeriods'],4)
    self.assertNotIn('selectionValidation',result)
 def test_calibration_resets_after_coverage_change(self):
    o=rows(12)
    for row in o[8:]:row['coverage']='new'
    sizes=[]
    def inspect(errors):sizes.append(len(errors));return None
    with patch('engine.quantile_radius',side_effect=inspect):evaluate(o,[1],['last_value'])
    self.assertEqual(sizes[-3:],[0,1,2])
    self.assertEqual(len(comparable_tail(o)),4)

class SourceTests(unittest.TestCase):
 def setUp(self):
    sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[2]/'scripts'))
    from prepare_data import parse_rows
    self.parse=parse_rows
    self.row=dict(INDICATOR='NIGHTS_NUM_LEGAL',REGION='UA46000000000026241',BREAKDOWN_CATEGORY='_T',BREAKDOWN='_T',FREQ='A',TIME_PERIOD='2022',OBS_VALUE='10',UNITS_OF_MEASURE='1750',SCALE='0',OBS_FLAG='',UPDATED='25.11.2026')
 def test_actual_observation_and_source_scale(self):
    self.row['SCALE']='3';o=self.parse([self.row],'fixture.csv','2026-12-11')[0];self.assertEqual(o['value'],10000);self.assertEqual(o['regionId'],'lviv')
 def test_missing_suppression_explicit_zero(self):
    for flag,raw,status,value in [('', '', 'MISSING',None),('c','', 'SUPPRESSED',None),('0','','OBSERVED',0),('n','','MISSING',None),('','0','OBSERVED',0)]:
      self.row.update(OBS_FLAG=flag,OBS_VALUE=raw);o=self.parse([self.row],'fixture','2026-12-11')[0];self.assertEqual((o['status'],o['value']),(status,value))
 def test_invalid_units_values_flags_regions(self):
    for change in [dict(UNITS_OF_MEASURE='UAH'),dict(OBS_VALUE='nan'),dict(OBS_VALUE='-1'),dict(REGION='Unknown'),dict(OBS_FLAG='garbage')]:
      with self.assertRaises(ValueError):self.parse([{**self.row,**change}],'fixture','2026-12-11')
 def test_duplicates_rejected(self):
    with self.assertRaises(ValueError):self.parse([self.row,self.row],'fixture','2026-12-11')
 def test_total_and_entrepreneur_universes_not_mixed(self):
    self.row['INDICATOR']='NIGHTS_NUM_TOT';self.assertEqual(self.parse([self.row],'fixture','2026-12-11'),[])
class WorkbookTests(unittest.TestCase):
 def test_explicitly_mapped_xlsx(self):
    import tempfile,openpyxl
    sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[2]/'scripts'))
    from prepare_data import read_table
    with tempfile.TemporaryDirectory() as tmp:
      path=pathlib.Path(tmp)/'mapped.xlsx';wb=openpyxl.Workbook();wb.active.append(['INDICATOR','OBS_VALUE']);wb.active.append(['NIGHTS_NUM_LEGAL','123']);wb.save(path)
      self.assertEqual(read_table(path),[{'INDICATOR':'NIGHTS_NUM_LEGAL','OBS_VALUE':'123'}])

class AdditionalSourceContractTests(unittest.TestCase):
 def test_actual_taxable_publication_contract(self):
    root=pathlib.Path(__file__).resolve().parents[2]
    import json
    rows=json.loads((root/'data/additional-observations.json').read_text())['observations']
    obs=[r for r in rows if r['regionId']=='lviv']
    q=dict(metric='taxable_accommodation_nights',granularity='quarterly',horizon=1,mode='forecast',asOf='2026-12-12',observations=obs)
    response=TestClient(app).post('/forecast',json=q)
    self.assertEqual(response.status_code,200);self.assertEqual(response.json()['status'],'INSUFFICIENT_DATA');self.assertEqual(response.json()['points'],[])
    self.assertEqual(len(comparable_tail(obs)),1)
    q['observations'][0]['isCumulative']=True
    self.assertEqual(TestClient(app).post('/forecast',json=q).status_code,422)

class EvaluationDefinitionTests(unittest.TestCase):
 def test_no_folds_is_undefined_error_not_perfect_accuracy(self):
    e=evaluate(rows(2),[1],['sarima'])[0];self.assertEqual(e['folds'],0);self.assertIsNone(e['metrics']['mae']);self.assertIsNone(e['metrics']['rmse']);self.assertIsNone(e['baselineMAE'])
 def test_quarterly_mase_never_falls_back_to_a_monthless_lag_one_scale(self):
    data=rows(8)
    for i,row in enumerate(data):
      year,quarter=divmod(i,4);row['granularity']='quarterly';row['periodStart'],row['periodEnd']=next_period('2024-01-01','quarterly',i)
    e=evaluate(data,[1],['last_value'])[0];self.assertIsNone(e['validationPoints'][0]['scale']);self.assertIsNone(e['metrics']['mase'])
 def test_real_current_tax_history_still_requires_a_publication_gap_nowcast(self):
    import json
    data=json.loads((pathlib.Path(__file__).resolve().parents[2]/'data/tax-dashboard-observations.json').read_text())['observations']
    q=dict(metric='taxable_accommodation_nights',granularity='quarterly',horizon=1,mode='forecast',asOf='2026-12-12',observations=[r for r in data if r['regionId']=='donetsk'])
    result=forecast(q);self.assertEqual(len(q['observations']),10);self.assertEqual(result['status'],'INSUFFICIENT_DATA');self.assertTrue(any('nowcast' in r for r in result['reasons']));self.assertTrue(any(e['folds']>0 for e in result['evaluations']))
class BaselineIdentifiabilityTests(unittest.TestCase):
 def test_level_models_need_one_point_but_drift_needs_a_difference(self):
    self.assertEqual(predict('last_value',[12],2,4),[12,12]);self.assertEqual(predict('historical_mean',[12],2,4),[12,12])
    with self.assertRaises(ValueError):predict('drift',[12],1,4)
 def test_first_chronological_baseline_error_is_kept_even_without_mase_scale(self):
    result=evaluate(rows(2),[1],['last_value'])[0];self.assertEqual(result['folds'],1);self.assertIsNone(result['metrics']['mase']);self.assertEqual(result['validationPoints'][0]['predicted'],1)
 def test_five_observations_allow_four_prior_level_errors_for_eighty_interval(self):
    data=rows(5);q=request(data);q['asOf']=next_period(data[-1]['periodStart'],'annual')[0]
    result=forecast(q);self.assertEqual(result['status'],'OK');self.assertEqual(result['modelId'],'last_value');self.assertEqual(len(result['selectionValidation']['periods']),4)
if __name__=='__main__':unittest.main()
