"""Only execute a short-lived, signed school-admin request for this user's credentials."""
import base64,json,os,re,time
from pathlib import Path
from decimal import Decimal,ROUND_HALF_UP
from cryptography.hazmat.primitives.serialization import load_der_public_key
from . import core,report

def decode(value):
    return base64.urlsafe_b64decode(value+'='*((4-len(value)%4)%4))

def authorize(payload,public_key=None,now=None,owner=None):
    now=time.time()*1000 if now is None else now
    envelope=payload.get('envelope','');signature=payload.get('signature','')
    if not isinstance(envelope,str) or not 1<len(envelope)<500000 or not isinstance(signature,str):
        raise ValueError('Invalid refresh authorization.')
    try:
        key=public_key or load_der_public_key(decode((core.ROOT/'.runtime/report-refresh-public-key.txt').read_text().strip()))
        key.verify(decode(signature),envelope.encode('ascii'))
        claims=json.loads(decode(envelope))
    except Exception:
        raise ValueError('The site refresh authorization could not be verified.') from None
    owner=(os.environ.get('DW_USER','') if owner is None else owner).strip().lower().removesuffix('@mit.edu')
    if (claims.get('aud')!='mitsoeservices-account-refresh-v1' or claims.get('action')!='refresh-preserving-estimates'
        or not re.fullmatch(r'[a-f0-9]{64}',claims.get('nonce','')) or claims['nonce']!=payload.get('nonce')
        or claims.get('owner')!=owner or not owner):
        raise ValueError('This refresh is not authorized for this worker and Warehouse login.')
    if not isinstance(claims.get('expires_at'),(int,float)) or claims['expires_at']<now or claims.get('issued_at',now+999999)>now+60000:
        raise ValueError('Refresh authorization expired. Click Refresh in the app again.')
    if not isinstance(claims.get('estimates'),dict) or not 1<=len(claims['estimates'])<=20000:
        raise ValueError('The saved spending estimates are missing.')
    return claims

def run(payload):
    claims=authorize(payload)
    if not core.ready()['warehouse'] or not core.ready()['quickbase']:
        raise ValueError('Save your Warehouse credentials on this computer first.')
    with core.db() as conn:
        conn.execute('CREATE TABLE IF NOT EXISTS signed_refreshes (nonce TEXT PRIMARY KEY, expires REAL)')
        conn.execute('DELETE FROM signed_refreshes WHERE expires < ?', (time.time()*1000-86400000,))
        try:conn.execute('INSERT INTO signed_refreshes VALUES (?,?)',(claims['nonce'],claims['expires_at']))
        except Exception:raise ValueError('This refresh request was already used. Click Refresh again.') from None
    _,periods=core.warehouse_query("SELECT TIME_MONTH_KEY FROM WAREUSER.TIME_MONTH WHERE IS_CURRENT_FISCAL_PERIOD = 'Y'",query_timeout_ms=30000)
    if len(periods)!=1:raise ValueError('The Warehouse reporting period is ambiguous.')
    result=report.run([],str(periods[0]['TIME_MONTH_KEY']),include_pending=claims['include_pending'],view='all')
    for row in result['rows']:
        row['estimate']=claims['estimates'].get(row['key'],'0')
        row['issues']=[i.replace('invalid amount; projection unavailable.','invalid payment amount excluded as $0; review commitment total.') for i in row['issues']]
        if row['key'] not in claims['estimates']:row['issues'].append('New account: no saved estimate; $0 used pending review.')
        row['after']=((Decimal(str(row['balance']))-Decimal(str(row['projected']))-Decimal(str(row['estimate']))).quantize(Decimal('.01'),rounding=ROUND_HALF_UP)
                      if row['balance'] is not None and row['estimate'] is not None else None)
    result['proration']=claims.get('proration')
    return result
