"""Fictional authorization and background-staging tests; no live credentials."""
import base64,json,time,unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from sync_app import nimbus_refresh as n

class NimbusTests(unittest.TestCase):
    def ticket(self,**changes):
        key=Ed25519PrivateKey.generate();now=time.time()*1000
        claims=dict(aud='mitsoeservices-nimbus-refresh-v1',action='refresh-nimbus',scope='school',owner='oconaill',nonce='a'*64,job='00000000-0000-4000-8000-000000000001',issued_at=now,expires_at=now+3600000,columns=n.COLUMNS,definition=dict(runner='oracle-tabular-v1',sql='SELECT X FROM WAREUSER.COST_COLLECTORS_ACCESSIBLE',max_rows=2000000))
        claims.update(changes)
        envelope=base64.urlsafe_b64encode(json.dumps(claims).encode()).decode().rstrip('=')
        payload=dict(envelope=envelope,signature=base64.urlsafe_b64encode(key.sign(envelope.encode())).decode().rstrip('='),nonce='a'*64)
        return claims,payload,key.public_key()

    def test_signed_scope_owner_and_definition(self):
        for change in [dict(scope='be'),dict(owner='other'),dict(expires_at=0),dict(issued_at=0),dict(definition=dict(runner='oracle-tabular-v1',sql='DELETE FROM X',max_rows=1))]:
            _,payload,key=self.ticket(**change)
            with self.assertRaises(ValueError):n.authorize(payload,key,owner='oconaill')
        _,payload,key=self.ticket()
        self.assertEqual(n.authorize(payload,key,owner='oconaill')['scope'],'school')
        with self.assertRaises(ValueError):n.authorize(payload,key,owner='someoneelse')
        payload['nonce']='b'*64
        with self.assertRaises(ValueError):n.authorize(payload,key,owner='oconaill')

    def test_encrypted_staging_and_exact_control_totals(self):
        claims,payload,_=self.ticket();calls=[]
        rows=[['tx000001','2027','202705','','','','','1234567','Fictional','','','Fake text','','','','','','100.25','-25']]
        def source(_):yield rows
        with TemporaryDirectory() as folder:
            def send(ticket,body):
                self.assertEqual(set(ticket),{'envelope','signature'})
                calls.append(body)
                if body['action']=='batch':
                    files=list(Path(folder).glob('.runtime/nimbus-work/refresh-*/*.bin'))
                    self.assertEqual(len(files),1)
                    self.assertNotIn(b'Fictional',files[0].read_bytes())
                return {'saved':True}
            with patch.object(n.core,'ROOT',Path(folder)),patch.object(n,'source_batches',source),patch.object(n,'send',send):
                n.LOCK.acquire();n.execute(payload,claims)
            finish=next(c for c in calls if c['action']=='finish')
            self.assertEqual((finish['base_cents'],finish['nonbase_cents'],finish['rows']),('10025','-2500',1))
            self.assertFalse(list(Path(folder).glob('.runtime/nimbus-work/refresh-*')))
            self.assertFalse(n.LOCK.locked())

if __name__=='__main__':unittest.main()
