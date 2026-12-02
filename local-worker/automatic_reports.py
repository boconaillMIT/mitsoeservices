"""One Windows task checks both central report schedules; no Codex dependency."""
import json,subprocess,sys
from datetime import datetime,timezone
from pathlib import Path
ROOT=Path(__file__).resolve().parent
def main():
    status={'checked_at':datetime.now(timezone.utc).isoformat(),'reports':{}}
    for report,script,state_file in [('balances','account_scheduler.py','account-schedule-state.json'),('nimbus','nimbus_scheduler.py','nimbus-schedule-state.json')]:
        try:
            completed=subprocess.run([sys.executable,str(ROOT/script)],cwd=ROOT,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,creationflags=subprocess.CREATE_NO_WINDOW,timeout=6900)
            local=json.loads((ROOT/'.runtime'/state_file).read_text())
            status['reports'][report]={'exit_code':completed.returncode,'state':local.get('state')}
            if local.get('state')=='credentials-required':break
        except Exception as error:status['reports'][report]={'exit_code':1,'error_type':type(error).__name__}
    (ROOT/'.runtime/automatic-reports-state.json').write_text(json.dumps(status,indent=2),encoding='utf-8')
    return 1 if any(r['exit_code'] for r in status['reports'].values()) else 0
if __name__=='__main__':sys.exit(main())
