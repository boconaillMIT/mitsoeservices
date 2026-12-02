import unittest,json,base64
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from sync_app.quick_refresh import authorize
def b64(value):return base64.urlsafe_b64encode(value).decode().rstrip('=')
class AuthorizationTests(unittest.TestCase):
    def payload(self,**changes):
        key=Ed25519PrivateKey.generate();c={'aud':'mitsoeservices-account-refresh-v1','action':'refresh-preserving-estimates','owner':'testuser','nonce':'a'*64,'issued_at':100000,'expires_at':400000,'estimates':{'1234567':'30'}};c.update(changes);envelope=b64(json.dumps(c).encode());return {'envelope':envelope,'signature':b64(key.sign(envelope.encode())),'nonce':'a'*64},key.public_key()
    def test_valid_owner_and_signature(self):
        p,key=self.payload();self.assertEqual(authorize(p,key,now=110000,owner='TESTUSER')['estimates']['1234567'],'30')
    def test_bad_signature_expired_nonce_owner_or_action(self):
        for changes in [{'owner':'other'},{'action':'arbitrary-sql'},{'expires_at':100001},{'nonce':'b'*64}]:
            p,key=self.payload(**changes)
            with self.assertRaises(ValueError):authorize(p,key,now=110000,owner='testuser')
        p,key=self.payload();p['signature']=b64(b'bad')
        with self.assertRaises(ValueError):authorize(p,key,now=110000,owner='testuser')
if __name__=='__main__':unittest.main()
