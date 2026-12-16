import unittest,json,datetime as dt,csv,gzip
from zoneinfo import ZoneInfo
from context_factors import alerts,consistent,direct,from_cumulative,hours_by_quarter,means,statistics
from prepare_factors import ROOT
Z=ZoneInfo('Europe/Kyiv')
class ContextFactorTests(unittest.TestCase):
 def test_year_to_date_totals_become_separate_quarters(self):
  got=from_cumulative({'2025-03':10.,'2025-06':25.,'2025-12':70.})
  self.assertEqual(got['quarterly','2025-01-01'],(10.,False));self.assertEqual(got['quarterly','2025-04-01'],(15.,True))
  self.assertEqual(got['annual','2025-01-01'],(70.,False));self.assertNotIn(('quarterly','2025-07-01'),got);self.assertNotIn(('quarterly','2025-10-01'),got)
 def test_recovered_wages_match_directly_published_quarters(self):
  folder=ROOT/'data/raw/factors/20261216T000000Z-context'
  rows=list(csv.DictReader(gzip.open(folder/'hospitality-wages.csv.gz','rt',encoding='utf-8-sig')))
  codes={r['REGION']:r['REGION'] for r in rows};pick=dict(INDICATOR='AVG_MTH_SALARY_UAH',NACE='I')
  monthly,quarterly=(statistics(rows,codes,FREQ=f,**pick) for f in 'MQ');errors=[]
  for code,months in monthly.items():
   known=direct(quarterly[code])
   errors+=[abs(v/known[k][0]-1) for k,(v,_) in from_cumulative(months,True).items() if k in known]
  self.assertGreater(len(errors),100);errors.sort();print('wage recovery: median %.2f%%, p95 %.2f%%, max %.2f%%'%tuple(100*errors[int((len(errors)-1)*q)] for q in (.5,.95,1)));self.assertLess(errors[len(errors)//2],.02)
 def test_overlapping_alerts_count_once_and_split_at_kyiv_midnight(self):
  t=lambda m,d,h:dt.datetime(2025,m,d,h,tzinfo=Z).astimezone(dt.timezone.utc)
  self.assertEqual(dict(hours_by_quarter([(t(3,31,23),t(4,1,1)),(t(4,1,0),t(4,1,2))])),{'2025-01-01':1.,'2025-04-01':2.})
 def test_one_raion_alert_is_not_a_whole_oblast_alert_and_gaps_stay_empty(self):
  row=lambda level,raion,a,b:dict(oblast='О',level=level,raion=raion,started_at=a+'+00:00',finished_at=b+'+00:00')
  got=alerts([row('oblast','','2025-05-01T10:00:00','2025-05-01T12:00:00'),row('raion','А','2025-05-02T10:00:00','2025-05-02T14:00:00'),row('raion','Б','2025-05-01T11:00:00','2025-05-01T12:00:00')],{'О':'o'},dt.date(2026,12,16))['o']
  self.assertEqual(got['quarterly','2025-04-01'][0],4.);self.assertNotIn(('quarterly','2026-07-01'),got);self.assertNotIn(('annual','2022-01-01'),got)
 def test_annual_average_outside_its_quarters_is_dropped(self):
  q={('quarterly',f'2021-{m:02}-01'):(v,False) for m,v in ((1,7.),(4,8.),(7,8.),(10,9.))}
  self.assertNotIn(('annual','2021-01-01'),consistent({**q,('annual','2021-01-01'):(12.,False)}));self.assertIn(('annual','2021-01-01'),consistent({**q,('annual','2021-01-01'):(8.,False)}))
 def test_incomplete_price_period_is_absent(self):
  self.assertEqual(means({'2025-01':5.,'2025-02':6.}),{})
if __name__=='__main__':unittest.main()
