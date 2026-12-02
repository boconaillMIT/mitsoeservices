import unittest
from nimbus_scheduler import process

class Controller:
    def __init__(self,due=True,state='start'):self.due=due;self.state=state;self.calls=[]
    def call(self,action,source_available=None):
        self.calls.append((action,source_available))
        if action=='status':return {'due':self.due,'state':'due' if self.due else 'not-due'},'status-nonce'
        return {'state':self.state if source_available else 'waiting-for-vpn','ticket':{'job':'fake-job'}},'poll-nonce'

class SchedulerTests(unittest.TestCase):
    def test_not_due_never_connects_to_warehouse_or_runs_report(self):
        c=Controller(False)
        def denied():raise AssertionError('should not connect')
        self.assertEqual(process(c,network=denied)['state'],'not-due')
        self.assertEqual(c.calls,[('status',None)])
    def test_vpn_unavailable_never_runs(self):
        c=Controller()
        result=process(c,network=lambda:False,execute=lambda _:self.fail('should not run'))
        self.assertEqual(result['state'],'waiting-for-vpn')
    def test_once_due_uses_signed_ticket_nonce_and_synchronous_worker(self):
        c=Controller();seen=[]
        result=process(c,network=lambda:True,execute=lambda payload:seen.append(payload) or {'succeeded':True,'rows':42})
        self.assertEqual(seen,[{'job':'fake-job','nonce':'poll-nonce'}]);self.assertEqual(result['state'],'succeeded');self.assertEqual(result['rows'],42)
    def test_existing_run_is_never_started_again(self):
        c=Controller(state='running')
        self.assertEqual(process(c,network=lambda:True,execute=lambda _:self.fail('duplicate'))['state'],'running')

if __name__=='__main__':unittest.main()
