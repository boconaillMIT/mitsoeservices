"""Durable link-only alerts sent from the owner's existing MIT Outlook account."""
import json,os,re,subprocess,tempfile,time
from datetime import datetime,timezone
from pathlib import Path
ROOT=Path(__file__).resolve().parent
STATE=ROOT/'.runtime/account-alert-mail.json'
PREFIX='https://mitsoeservices.netlify.app/reports?view=all&changes='

def send_email(item,test=False):
    if not re.fullmatch(r'[a-f0-9]{64}',item.get('id','')) or item.get('url')!=PREFIX+item['id']:raise ValueError('Invalid protected alert link.')
    command=['powershell.exe','-NoProfile','-NonInteractive','-File',str(ROOT/'Send-Account-Alert.ps1')]
    completed=subprocess.run(command,input=json.dumps({'id':item['id'],'test':test}),encoding='utf-8',capture_output=True,creationflags=subprocess.CREATE_NO_WINDOW,timeout=90)
    try:result=json.loads(completed.stdout.strip().lstrip('\ufeff'))
    except Exception:raise RuntimeError('Outlook notification could not be verified.') from None
    if completed.returncode or result.get('queued') is not True:raise RuntimeError('Outlook could not queue the notification.')
    return result

def notify(notification,sender=send_email,path=STATE):
    if not notification:return {'state':'not-needed'}
    if not re.fullmatch(r'[a-f0-9]{64}',notification.get('id','')) or notification.get('url')!=PREFIX+notification['id']:raise ValueError('Invalid notification link.')
    import msvcrt
    path.parent.mkdir(exist_ok=True)
    with (path.parent/'account-alert-mail.lock').open('a+b') as lock:
        if lock.tell()==0:lock.write(b'0');lock.flush()
        lock.seek(0)
        try:msvcrt.locking(lock.fileno(),msvcrt.LK_NBLCK,1)
        except OSError:return {'state':'busy'}
        try:
            data=json.loads(path.read_text()) if path.exists() else {'messages':{}}
            messages=data['messages']
            if notification.get('has_changes'):messages.setdefault(notification['id'],{k:notification[k] for k in ['id','url','published_at']})
            def save():
                handle,name=tempfile.mkstemp(prefix='alert-mail-',suffix='.json',dir=path.parent)
                with os.fdopen(handle,'w',encoding='utf-8') as file:json.dump(data,file,indent=2)
                for attempt in range(6):
                    try:os.replace(name,path);break
                    except PermissionError:
                        if attempt==5:raise
                        time.sleep(.05*2**attempt)
            save();sent=0;failed=0
            for item in messages.values():
                if item.get('state')=='queued':continue
                try:sender(item);item.update(state='queued',queued_at=datetime.now(timezone.utc).isoformat());sent+=1
                except Exception as error:item.update(state='pending',error_type=type(error).__name__);failed+=1
                save()
            return {'state':'failed' if failed else 'queued' if sent else 'already-queued','queued':sent,'pending':failed}
        finally:lock.seek(0);msvcrt.locking(lock.fileno(),msvcrt.LK_UNLCK,1)
