import unittest,pathlib,json,copy
from prepare_additional_sources import extract_region_values,deduplicate,cumulative_increment,content,LABELS,main,ROOT
class AdditionalSourceTests(unittest.TestCase):
 def test_real_source_extraction(self):
  main();b=json.loads((ROOT/'data/additional-observations.json').read_text());self.assertEqual(len(b['observations']),45)
  q1=next(x for x in b['observations'] if x['regionId']=='lviv' and x['periodEnd']=='2026-03-31');q2=next(x for x in b['observations'] if x['regionId']=='lviv' and x['periodEnd']=='2026-06-30')
  self.assertEqual(q1['value'],525942);self.assertEqual(q2['value'],576178)
 def test_no_cumulative_values_in_quarterly_series(self):
  b=json.loads((ROOT/'data/additional-observations.json').read_text());self.assertTrue(all(not x['isCumulative'] for x in b['observations']));self.assertFalse(any(x['regionId']=='donetsk' for x in b['observations']))
 def test_conflicts_preserved_not_averaged(self):
  b=json.loads((ROOT/'data/additional-observations.json').read_text());self.assertEqual(sum('REVISION_CONFLICT' in o.get('qualityFlags',[]) for o in b['observations']),19);self.assertEqual(len(b['qualityFindings']),19);self.assertTrue(any(x['regionId']=='lviv' for x in b['qualityFindings']))
 def test_same_lineage_publications_deduplicate(self):
  b=json.loads((ROOT/'data/additional-observations.json').read_text());o=b['observations'][0];self.assertEqual(len(deduplicate([o,{**o,'sourceId':'dps-dashboard'}])),1)
 def test_conflicting_lineage_observation_rejected(self):
  b=json.loads((ROOT/'data/additional-observations.json').read_text());o=b['observations'][0]
  with self.assertRaises(ValueError):deduplicate([o,{**o,'value':o['value']+1}])
 def cumulative(self):return dict(regionId='lviv',metric='taxable_accommodation_nights',unit='count',coverage='same',upstreamLineage='DPS',revisionVintage='same-release',cumulativeStart='2026-01-01',isCumulative=True,periodStart='2026-01-01',periodEnd='2026-03-31',value=100)
 def test_cumulative_increment_same_vintage_only(self):
  p=self.cumulative();c={**p,'periodEnd':'2026-06-30','value':250};r=cumulative_increment(p,c);self.assertEqual((r['value'],r['periodStart'],r['status']),(150,'2026-04-01','ESTIMATED'))
 def test_mismatched_vintage_or_scope_rejected(self):
  p=self.cumulative();c={**p,'periodEnd':'2026-06-30','value':250}
  for change in [{'revisionVintage':'later'},{'coverage':'different'},{'isCumulative':False},{'value':50}]:
   with self.assertRaises(ValueError):cumulative_increment(p,{**c,**change})
 def test_missing_or_duplicate_extraction_fails(self):
  with self.assertRaises(ValueError):extract_region_values('Львівська: 10 ночівель')
if __name__=='__main__':unittest.main()
