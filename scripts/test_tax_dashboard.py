import unittest,json,copy,pathlib
from prepare_tax_dashboard import normalize,exact_count,ROOT
class TaxDashboardTests(unittest.TestCase):
 def snapshot(self):return json.loads((ROOT/'data/raw/v2/tax-public/2026-12-12-reviewed/2024-q1.json').read_text())
 def test_complete_actual_public_quarter(self):
  rows=normalize(self.snapshot(),'fixture-public-snapshot');self.assertEqual(len(rows),25);self.assertEqual(len({r['regionId'] for r in rows}),25);self.assertTrue(any(r['regionId']=='kyiv-city' for r in rows));self.assertTrue(any(r['regionId']=='kyiv-oblast' for r in rows));self.assertFalse(any(r['regionId']=='ukraine-total' for r in rows));self.assertTrue(all(r['publicationDate'] is None and not r['isCumulative'] for r in rows))
 def test_exact_count_not_rounded_money(self):
  self.assertEqual(exact_count('12\xa0345\nгістограма 10%'),12345);self.assertEqual(exact_count('0'),0)
  for value in ['12,3 тис.','—','','-4','12.4']:
   with self.assertRaises(ValueError):exact_count(value)
 def test_cumulative_or_multiquarter_selection_rejected(self):
  d=self.snapshot();d['selectedLeafIds'].append('0:1,1:2')
  with self.assertRaises(ValueError):normalize(d,'fixture')
 def test_displayed_period_must_match_selected_quarter(self):
  d=self.snapshot();d['periodLabel']='Дані за I–II квартали 2024 року'
  with self.assertRaises(ValueError):normalize(d,'fixture')
 def test_schema_change_rejected(self):
  d=self.snapshot();d['headers']=[{'column':'3','text':'Туристичний збір'}]
  with self.assertRaises(ValueError):normalize(d,'fixture')
 def test_unknown_geography_is_not_guessed(self):
  d=self.snapshot();d['rows']['Невідома область']=next(iter(d['rows'].values()))
  with self.assertRaises(ValueError):normalize(d,'fixture')
if __name__=='__main__':unittest.main()
