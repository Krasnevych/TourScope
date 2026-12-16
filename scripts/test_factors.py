import unittest,json,pathlib,copy,math
from prepare_factors import usd_per_unit,periods,ROOT
class FactorSourceTests(unittest.TestCase):
 def rows(self):
  manifest=ROOT/'data/raw/factors/20261212T012500Z/nbu-usd.json'
  return json.loads(manifest.read_text())
 def test_actual_hundred_dollar_quotes_are_not_a_hundredfold_currency_jump(self):
  rows=self.rows();old=next(r for r in rows if r['units']==100);new=next(r for r in rows if r['units']==1)
  self.assertAlmostEqual(usd_per_unit(old),old['rate']/100);self.assertEqual(usd_per_unit(new),new['rate']);self.assertAlmostEqual(usd_per_unit(rows[0]),15.768556)
 def test_wrong_currency_or_quote_unit_mismatch_is_rejected(self):
  row=self.rows()[0]
  for changes in [{'cc':'EUR'},{'r030':978},{'units':0},{'units':1},{'rate_per_unit':float('nan')}]:
   with self.assertRaises(ValueError):usd_per_unit({**row,**changes})
 def test_quarter_and_annual_periods_are_real_calendar_periods(self):
  self.assertEqual(periods('2024-02-29'),[('quarterly','2024-01-01','2024-03-31'),('annual','2024-01-01','2024-12-31')])
 def test_actual_missing_precipitation_probe_never_becomes_zero(self):
  missing=json.loads((ROOT/'data/raw/factor-probe/weather-example.json').read_text());complete=json.loads((ROOT/'data/raw/factor-probe/weather-era5-example.json').read_text())
  self.assertTrue(all(v is None for v in missing['daily']['precipitation_sum']));self.assertTrue(all(v is not None for v in complete['daily']['precipitation_sum']))
 def test_normalized_factors_are_separate_from_tourism_and_reanalysis_is_labelled(self):
  data=json.loads((ROOT/'data/factors-dataset.json').read_text());from context_factors import DEFINITIONS;self.assertEqual(sum(r['indicator'] not in DEFINITIONS for r in data['records']),3266)
  self.assertTrue(all(r['indicator'] not in ['arrivals','overnight_stays','taxable_accommodation_nights'] for r in data['records']))
  weather=[r for r in data['records'] if r['indicator']=='temperature_mean'];self.assertTrue(all(r['status']=='ESTIMATED' and r['metadata']['reanalysis'] for r in weather));self.assertTrue(any(r['value']<0 for r in weather))
  self.assertFalse(any(r['indicator']=='reporting_tax_agents' and r['granularity']=='annual' for r in data['records']))
if __name__=='__main__':unittest.main()
