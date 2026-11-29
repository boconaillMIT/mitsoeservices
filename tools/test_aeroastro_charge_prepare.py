import copy,unittest
from aeroastro_charge_prepare import prepare
class ChargePreparationTests(unittest.TestCase):
 def setUp(self):
  self.inv=[{'account':'9990001','profitCenter':'061000'},{'account':'9990002','profitCenter':'061005'},{'account':'9990003','profitCenter':'061005'}]
  self.rows=[{'ACCOUNT':a['account'],'PROFIT_CENTER':'P'+a['profitCenter'],'FISCAL_PERIOD':'202601','GL_ACCOUNT':'400250','MIT_ID':'999999999','FULL_NAME':'Example Person','AMOUNT':str(n)} for a,n in zip(self.inv,[700,100,200])]
  self.ledger=[[r['ACCOUNT'],r['FISCAL_PERIOD'],r['GL_ACCOUNT'],r['AMOUNT']] for r in self.rows]
 def run_prepare(self,rows=None,ledger=None):
  return prepare(self.inv,self.ledger if ledger is None else ledger,self.rows if rows is None else rows,[],{'9990001'},[2026],'2026-11-27')[0]
 def test_gib_and_two_chairs_all_survive_when_chairs_are_absent_from_payroll_list(self):
  records=self.run_prepare();self.assertEqual(len(records),3);self.assertEqual(sum(r['coverage']['salary']['postedTotal'] for r in records),1000)
  for r in records[1:]:self.assertEqual(r['coverage']['tuition']['state'],'not-loaded')
 def test_no_details_does_not_create_a_verified_zero_on_unlisted_chair(self):
  records=self.run_prepare(rows=self.rows[:1],ledger=self.ledger[:1]);self.assertEqual(len(records),1)
 def test_mismatched_gl_period_keeps_people_even_when_annual_total_matches(self):
  ledger=copy.deepcopy(self.ledger);ledger[1][1]='202602';records=self.run_prepare(ledger=ledger);r=next(r for r in records if r['account']=='9990002');self.assertEqual(r['people'][0]['months'][0]['salary'],100);self.assertEqual(r['coverage']['salary']['state'],'documented');self.assertEqual(r['coverage']['salary']['reconciliation']['difference'],0);self.assertEqual(len(r['coverage']['salary']['reconciliation']['items']),2)
 def test_foreign_account_and_changed_ownership_are_rejected(self):
  for field,value in [('ACCOUNT','8888888'),('PROFIT_CENTER','P062000')]:
   rows=copy.deepcopy(self.rows);rows[1][field]=value
   with self.assertRaises(ValueError):self.run_prepare(rows=rows)
 def test_nonzero_closing_adjustment_is_not_silently_omitted(self):
  rows=copy.deepcopy(self.rows);rows[1]['FISCAL_PERIOD']='202613';ledger=copy.deepcopy(self.ledger);ledger[1][1]='202613';records=self.run_prepare(rows=rows,ledger=ledger);r=next(r for r in records if r['account']=='9990002');self.assertEqual(r['people'][0]['months'][0]['period'],13);self.assertEqual(r['people'][0]['months'][0]['salary'],100)
 def test_an_unrelated_ledger_entry_does_not_hide_documented_people(self):
  ledger=self.ledger+[['9990002','202602','400602','25']];records=self.run_prepare(ledger=ledger);r=next(r for r in records if r['account']=='9990002');self.assertEqual(r['people'][0]['months'][0]['salary'],100);self.assertEqual(r['coverage']['salary']['detailTotal'],100);self.assertEqual(r['coverage']['salary']['reconciliation']['postedTotal'],125);self.assertEqual(r['coverage']['salary']['reconciliation']['difference'],25)
 def test_duplicate_ledger_aggregate_rejected(self):
  with self.assertRaises(ValueError):self.run_prepare(ledger=self.ledger+[self.ledger[0]])
if __name__=='__main__':unittest.main()
