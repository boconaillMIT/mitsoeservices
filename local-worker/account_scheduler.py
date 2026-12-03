"""Scheduled balances and commitments; reuse the estimate-preserving refresh."""
import json,os,sys
from datetime import datetime,timezone
from pathlib import Path
import worker_tools
from nimbus_scheduler import Controller,configure,network_available

ROOT=Path(__file__).resolve().parent
KEY_FILE=ROOT/'.secrets/account-scheduler.bin'
STATE_FILE=ROOT/'.runtime/account-schedule-state.json'
API='https://mitsoeservices.netlify.app/.netlify/functions/account-schedule'
AUD='mitsoeservices-accounts-scheduler-v1'

def process(controller,network=network_available,extract=None,notifier=None):
    if notifier is None:
        from account_alert_email import notify
        notifier=notify
    def mail(notification,unavailable=False):
        if unavailable:return {'state':'failed','error_type':'NotificationMetadataUnavailable'}
        try:return notifier(notification)
        except Exception as error:return {'state':'failed','error_type':type(error).__name__}
    status,_=controller.call('status')
    email=mail(status.get('notification'),status.get('notification_unavailable'))
    if not status.get('due'):return {**status,'email_alert':email}
    response,nonce=controller.call('poll',network())
    if response.get('state')!='start':return {**response,'email_alert':email}
    ticket=response['ticket']
    try:
        if extract is None:
            from sync_app.quick_refresh import run
            extract=run
        result=extract({**ticket,'nonce':nonce})
        published,_=controller.call('publish',ticket=ticket,result=result)
        if published.get('estimates_preserved') is not True:raise ValueError('Estimate preservation was not confirmed.')
        return {'state':'succeeded','accounts':published.get('accounts'),'period':published.get('period'),'published_at':published.get('published_at'),'estimates_preserved':True,'email_alert':mail(published.get('notification'),published.get('notification_unavailable'))}
    except Exception:
        try:controller.call('failed',ticket=ticket)
        except Exception:pass
        raise

def main():
    os.chdir(ROOT)
    if '--configure' in sys.argv:
        configure(KEY_FILE,ROOT/'.runtime/account-scheduler-registration.json');return 0
    state={'checked_at':datetime.now(timezone.utc).isoformat()}
    try:
        env=worker_tools.environment()
        if env.get('DW_USER','').strip().lower().removesuffix('@mit.edu')!='oconaill' or not env.get('DW_PASSWORD') or not env.get('QB_USER_TOKEN'):raise ValueError('credentials-required')
        version=str(worker_tools.SECRET.stat().st_mtime_ns)
        prior=json.loads(STATE_FILE.read_text()) if STATE_FILE.exists() else {}
        if prior.get('state')=='credentials-required' and prior.get('credentials_version')==version:
            state.update(state='credentials-required',credentials_version=version)
        else:
            config=json.loads(worker_tools.protect(KEY_FILE.read_bytes(),decrypt=True))
            if config.get('owner')!='oconaill':raise ValueError('invalid-computer-owner')
            os.environ.update(env)
            state.update(process(Controller(config,api=API,aud=AUD)),credentials_version=version)
    except Exception as error:
        args=getattr(error,'args',());code=getattr(args[0],'code',None) if args else None
        state.update(state='credentials-required' if code in (1017,28000,28001) else 'unavailable',error_type=type(error).__name__,oracle_code=code)
        if worker_tools.SECRET.exists():state['credentials_version']=str(worker_tools.SECRET.stat().st_mtime_ns)
    STATE_FILE.parent.mkdir(exist_ok=True);STATE_FILE.write_text(json.dumps(state,indent=2),encoding='utf-8')
    return 1 if state['state'] in ('failed','unavailable','needs-attention','credentials-required') or state.get('email_alert',{}).get('state')=='failed' else 0

if __name__=='__main__':sys.exit(main())
