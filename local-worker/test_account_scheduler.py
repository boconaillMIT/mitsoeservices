import unittest
from account_scheduler import process
class Controller:
    def __init__(self,due=True,vpn=True,confirm=True):self.due=due;self.vpn=vpn;self.confirm=confirm;self.calls=[]
    def call(self,action,source_available=None,**fields):
        self.calls.append((action,fields))
        if action=='status':return {'due':self.due,'state':'not-due'},'unused'
        if action=='poll':return {'state':'start' if source_available else 'waiting-for-vpn','ticket':{'job':'fictional-job'}},'poll-nonce'
        return {'estimates_preserved':self.confirm,'accounts':42,'period':'202707'},'unused'
class AccountTests(unittest.TestCase):
    def test_no_extraction_when_not_due_or_vpn_is_missing(self):
        def forbidden(_):self.fail('should not extract')
        self.assertEqual(process(Controller(False),network=lambda:True,extract=forbidden)['state'],'not-due')
        self.assertEqual(process(Controller(),network=lambda:False,extract=forbidden)['state'],'waiting-for-vpn')
    def test_refresh_reuses_ticket_nonce_and_requires_server_confirmation(self):
        c=Controller();seen=[]
        result=process(c,network=lambda:True,extract=lambda p:seen.append(p) or {'fake':'report'})
        self.assertEqual(seen,[{'job':'fictional-job','nonce':'poll-nonce'}]);self.assertEqual(result['estimates_preserved'],True)
        self.assertEqual(c.calls[-1],('publish',{'ticket':{'job':'fictional-job'},'result':{'fake':'report'}}))
        c=Controller(confirm=False)
        with self.assertRaises(ValueError):process(c,network=lambda:True,extract=lambda _: {})
        self.assertEqual(c.calls[-1][0],'failed')
if __name__=='__main__':unittest.main()
