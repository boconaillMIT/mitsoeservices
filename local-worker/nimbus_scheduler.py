"""Windows-owned Nimbus scheduler. No browser or Codex dependency."""
import base64,json,os,secrets,socket,sys,time,urllib.request,urllib.error
from datetime import datetime,timezone
from pathlib import Path
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives.serialization import Encoding,PrivateFormat,PublicFormat,NoEncryption,load_der_private_key
import worker_tools

ROOT=Path(__file__).resolve().parent
KEY_FILE=ROOT/'.secrets/nimbus-scheduler.bin'
STATE_FILE=ROOT/'.runtime/nimbus-schedule-state.json'
API='https://mitsoeservices.netlify.app/.netlify/functions/nimbus-schedule'
AUD='mitsoeservices-nimbus-scheduler-v1'

def encoded(data):return base64.urlsafe_b64encode(data).decode().rstrip('=')
def decoded(text):return base64.urlsafe_b64decode(text+'='*((4-len(text)%4)%4))

def configure(key_file=KEY_FILE,registration_file=None):
    if key_file.exists():config=json.loads(worker_tools.protect(key_file.read_bytes(),decrypt=True))
    else:
        key=Ed25519PrivateKey.generate()
        config={'schema':1,'device':'wkp_'+secrets.token_hex(12),'owner':'oconaill','private_key':encoded(key.private_bytes(Encoding.DER,PrivateFormat.PKCS8,NoEncryption()))}
        key_file.parent.mkdir(exist_ok=True)
        key_file.write_bytes(worker_tools.protect(json.dumps(config).encode()))
    key=load_der_private_key(decoded(config['private_key']),None)
    public={'device':config['device'],'owner':config['owner'],'public_key':encoded(key.public_key().public_bytes(Encoding.DER,PublicFormat.SubjectPublicKeyInfo))}
    (ROOT/'.runtime').mkdir(exist_ok=True)
    (registration_file or ROOT/'.runtime/nimbus-scheduler-registration.json').write_text(json.dumps(public),encoding='utf-8')
    return public

class Controller:
    def __init__(self,config,api=API,aud=AUD):
        self.config=config;self.api=api;self.aud=aud;self.key=load_der_private_key(decoded(config['private_key']),None);self.previous=0
    def call(self,action,source_available=None,**fields):
        issued=max(int(time.time()*1000),self.previous+1);self.previous=issued
        message={'aud':self.aud,'action':action,'owner':'oconaill','scope':'school','device':self.config['device'],'nonce':secrets.token_hex(32),'issued_at':issued}
        if source_available is not None:message['source_available']=source_available
        if set(fields)-{'ticket','result'}:raise ValueError('Unexpected worker message field.')
        message.update(fields)
        envelope=encoded(json.dumps(message,separators=(',',':'),default=str).encode())
        body=json.dumps({'envelope':envelope,'signature':encoded(self.key.sign(envelope.encode()))}).encode()
        if len(body)>4500000:raise ValueError('Report exceeds the safe upload size.')
        request=urllib.request.Request(self.api,data=body,headers={'Content-Type':'application/json'},method='POST')
        try:
            with urllib.request.urlopen(request,timeout=75) as response:result=json.load(response)
        except urllib.error.HTTPError as error:
            raise RuntimeError('controller-http-'+str(error.code)) from None
        return result,message['nonce']

def network_available():
    try:
        with socket.create_connection(('warehouse.mit.edu',1521),timeout=4):return True
    except OSError:return False

def process(controller,network=network_available,execute=None):
    status,_=controller.call('status')
    if not status.get('due'):return status
    response,nonce=controller.call('poll',network())
    if response.get('state')!='start':return response
    if execute is None:
        from sync_app.nimbus_refresh import run_synchronously
        execute=run_synchronously
    result=execute({**response['ticket'],'nonce':nonce})
    return {'state':'succeeded' if result.get('succeeded') else 'failed','job':response['ticket']['job'],'rows':result.get('rows',0),'oracle_code':result.get('oracle_code'),'next_due':response.get('next_due')}

def main():
    os.chdir(ROOT)
    if '--configure' in sys.argv:configure();return 0
    state={'checked_at':datetime.now(timezone.utc).isoformat()}
    try:
        env=worker_tools.environment()
        if env.get('DW_USER','').strip().lower().removesuffix('@mit.edu')!='oconaill' or not env.get('DW_PASSWORD'):raise ValueError('credentials-required')
        credentials_version=str(worker_tools.SECRET.stat().st_mtime_ns)
        prior=json.loads(STATE_FILE.read_text()) if STATE_FILE.exists() else {}
        if prior.get('state')=='credentials-required' and prior.get('credentials_version')==credentials_version:
            state.update(state='credentials-required',credentials_version=credentials_version)
        else:
            config=json.loads(worker_tools.protect(KEY_FILE.read_bytes(),decrypt=True))
            if config.get('owner')!='oconaill':raise ValueError('invalid-computer-owner')
            os.environ.update(env)
            result=process(Controller(config))
            state.update(result,credentials_version=credentials_version)
            if result.get('oracle_code') in (1017,28000,28001):state['state']='credentials-required'
    except Exception as error:
        # Log safe categories only, never exception text, SQL, secrets, or rows.
        state.update(state='unavailable',error_type=type(error).__name__)
    STATE_FILE.parent.mkdir(exist_ok=True)
    STATE_FILE.write_text(json.dumps(state,indent=2),encoding='utf-8')
    return 1 if state['state'] in ('failed','unavailable','needs-attention','credentials-required') else 0

if __name__=='__main__':sys.exit(main())
