"""Background Nimbus extraction: signed definition, own credentials, encrypted staging."""
import base64,json,os,re,time,threading,uuid,tempfile,gzip,urllib.request,urllib.error
from concurrent.futures import ThreadPoolExecutor,wait,FIRST_COMPLETED
from pathlib import Path
from decimal import Decimal
from datetime import datetime,timezone
from cryptography.hazmat.primitives.serialization import load_der_public_key
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from . import core
from .quick_refresh import decode

API='https://mitsoeservices.netlify.app/.netlify/functions/nimbus-quick-refresh'
COLUMNS=['TRANSACTION_KEY','FISCAL_YEAR','FISCAL_PERIOD','SUPERVISR_MIT_ID','APPROVED_DATE_SERIAL','BUDGET_DOCUMENT_TYPE','BUDGET_DOCUMENT_TYPE_CODE','COST_COLLECTOR_ID','COST_COLLECTOR_NAME','GL_ACCOUNT_ID','GL_ACCOUNT_NAME','NIMBUS_LINE_ITEM_TEXT','PUBLIC_COMMENT','SUBMITTED_BY_USER','APPROVED_BY_USER','TRANSACTION_NUMBER','TRANSACTION_LINE_NUMBER','BASE_AMOUNT','NON_BASE_AMOUNT']
LOCK=threading.Lock()

def authorize(payload,public_key=None,now=None,owner=None):
    now=time.time()*1000 if now is None else now
    try:
        envelope=payload['envelope'];signature=payload['signature']
        if not isinstance(envelope,str) or len(envelope)>200000:raise ValueError()
        key=public_key or load_der_public_key(decode((core.ROOT/'.runtime/report-refresh-public-key.txt').read_text().strip()))
        key.verify(decode(signature),envelope.encode('ascii'));claims=json.loads(decode(envelope))
    except Exception:raise ValueError('The signed Nimbus request could not be verified.') from None
    user=(os.getenv('DW_USER','') if owner is None else owner).strip().lower().removesuffix('@mit.edu')
    if (claims.get('aud')!='mitsoeservices-nimbus-refresh-v1' or claims.get('action')!='refresh-nimbus' or claims.get('scope')!='school'
        or claims.get('owner')!='oconaill' or user!=claims['owner'] or claims.get('nonce')!=payload.get('nonce')
        or not re.fullmatch(r'[a-f0-9]{64}',claims.get('nonce','')) or not re.fullmatch(r'[a-f0-9-]{36}',claims.get('job',''))
        or claims.get('issued_at',now+999999)>now+60000 or claims.get('issued_at',0)<now-300000 or claims.get('expires_at',0)<now):
        raise ValueError('Nimbus refresh is expired or belongs to a different Warehouse login.')
    definition=claims.get('definition',{});sql=definition.get('sql','')
    if (definition.get('runner')!='oracle-tabular-v1' or not re.match(r'^\s*(SELECT|WITH)\b',sql,re.I)
        or re.search(r'[;@]|--|/\*|\b(?:INSERT|UPDATE|DELETE|MERGE|ALTER|DROP|CREATE|GRANT|REVOKE|EXECUTE|CALL|TRUNCATE|UTL_\w+|DBMS_\w+)\b',sql,re.I)
        or not re.search(r'(?:FROM|JOIN)\s+(?:WAREUSER\.)?COST_COLLECTORS_ACCESSIBLE\b',sql,re.I)
        or not isinstance(definition.get('max_rows'),int) or not 1<=definition['max_rows']<=2000000 or claims.get('columns')!=COLUMNS):
        raise ValueError('Nimbus requires an approved read-only accessible-account query.')
    return claims

def send(ticket,body):
    data=json.dumps({**ticket,**body},ensure_ascii=False,separators=(',',':')).encode()
    if len(data)>3900000:raise ValueError('A Nimbus upload exceeds its safe batch size.')
    for attempt in range(6):
        try:
            req=urllib.request.Request(API,data=data,headers={'Content-Type':'application/json'},method='POST')
            with urllib.request.urlopen(req,timeout=120) as response:return json.load(response)
        except urllib.error.HTTPError as error:
            retry=error.code in (429,500,502,503,504)
            if not retry or attempt==5:raise RuntimeError('Nimbus controller rejected the operation (HTTP '+str(error.code)+').') from None
        except (OSError,ValueError):
            if attempt==5:raise RuntimeError('Nimbus upload could not reach the site.') from None
        time.sleep(min(2**attempt,15))

def source_batches(definition):
    import oracledb
    oracledb.defaults.fetch_decimals=True
    if oracledb.is_thin_mode():oracledb.init_oracle_client(lib_dir=os.environ['ORACLE_CLIENT_LIB_DIR'])
    dsn=os.getenv('DW_DSN','(DESCRIPTION=(CONNECT_TIMEOUT=15)(ADDRESS=(PROTOCOL=TCP)(HOST=warehouse.mit.edu)(PORT=1521))(CONNECT_DATA=(SID=DWRHS)))')
    with oracledb.connect(user=os.environ['DW_USER'],password=os.environ['DW_PASSWORD'],dsn=dsn) as connection:
        connection.call_timeout=90*60*1000
        with connection.cursor() as cursor:
            cursor.arraysize=1000;cursor.prefetchrows=1000
            cursor.execute('SET TRANSACTION READ ONLY');cursor.execute(definition['sql'],definition.get('bindings',{}))
            if [c[0] for c in cursor.description]!=COLUMNS:raise ValueError('Nimbus source columns differ from the verified report.')
            count=0
            while True:
                batch=cursor.fetchmany(1000)
                if not batch:break
                count+=len(batch)
                if count>definition['max_rows']:raise ValueError('Nimbus source exceeded the approved row count.')
                def text(value):
                    if value is None:return ''
                    if isinstance(value,Decimal):
                        s=format(value,'f');return s.rstrip('0').rstrip('.') if '.' in s else s
                    return str(value)
                yield [[text(v) for v in row] for row in batch]

def execute(payload,claims):
    ticket={'envelope':payload['envelope'],'signature':payload['signature']};status={'stage':'extracting','rows_extracted':0,'rows_uploaded':0};stop=threading.Event()
    def heartbeat():
        while not stop.wait(15):
            try:send(ticket,{'action':'progress',**status})
            except Exception:pass
    heart=threading.Thread(target=heartbeat,daemon=True);heart.start()
    try:
        send(ticket,{'action':'progress',**status})
        work=core.ROOT/'.runtime/nimbus-work';work.mkdir(parents=True,exist_ok=True)
        with tempfile.TemporaryDirectory(prefix='refresh-',dir=work) as temporary:
            folder=Path(temporary)
            if folder.resolve().parent!=work.resolve():raise ValueError('Unexpected cache directory.')
            cipher=AESGCM(os.urandom(32));files=[];base=Decimal(0);nonbase=Decimal(0);last=None
            for index,rows in enumerate(source_batches(claims['definition'])):
                for row in rows:
                    key='\0'.join([row[1],row[0],row[7]])
                    if last is not None and key<=last:raise ValueError('Nimbus keys are duplicated or unordered.')
                    last=key;base+=Decimal(row[17] or '0');nonbase+=Decimal(row[18] or '0')
                data=json.dumps(rows,ensure_ascii=False,separators=(',',':')).encode();iv=os.urandom(12);file=folder/(str(index)+'.bin');file.write_bytes(iv+cipher.encrypt(iv,gzip.compress(data,compresslevel=3),(claims['job']+':'+str(index)).encode()));files.append(file);status['rows_extracted']+=len(rows)
            if not files:raise ValueError('Nimbus source returned no rows; previous dataset retained.')
            completed=datetime.now(timezone.utc).isoformat();status['stage']='uploading';send(ticket,{'action':'progress',**status})
            def upload(item):
                index,file=item;data=file.read_bytes();rows=json.loads(gzip.decompress(cipher.decrypt(data[:12],data[12:],(claims['job']+':'+str(index)).encode())))
                reply=send(ticket,{'action':'batch','index':index,'columns':COLUMNS,'rows':rows})
                if not reply.get('saved'):raise RuntimeError('Nimbus batch was not verified.')
                return len(rows)
            with ThreadPoolExecutor(max_workers=3) as pool:
                pending=set()
                for item in enumerate(files):
                    pending.add(pool.submit(upload,item))
                    if len(pending)>=6:
                        done,pending=wait(pending,return_when=FIRST_COMPLETED)
                        for task in done:status['rows_uploaded']+=task.result()
                for task in pending:status['rows_uploaded']+=task.result()
            status['stage']='publishing';stop.set();heart.join(timeout=125);send(ticket,{'action':'progress',**status})
            reply=send(ticket,{'action':'finish','batches':len(files),'rows':status['rows_extracted'],'base_cents':str(int(base*100)),'nonbase_cents':str(int(nonbase*100)),'source_completed_at':completed})
            if not reply.get('saved'):raise RuntimeError('Nimbus dataset was not published.')
            return {'succeeded':True,'rows':status['rows_extracted']}
    except Exception as error:
        stop.set()
        # Keep only an exception class and Oracle code; never SQL, rows, or credentials.
        detail = getattr(error, 'args', ())
        oracle_code = getattr(detail[0], 'code', None) if detail else None
        (core.ROOT/'.runtime/nimbus-last-error.json').write_text(json.dumps({'at':datetime.now(timezone.utc).isoformat(),'type':type(error).__name__,'oracle_code':oracle_code}),encoding='utf-8')
        try:send(ticket,{'action':'failed','stage':'failed',**{k:v for k,v in status.items() if k!='stage'}})
        except Exception:pass
        return {'succeeded':False,'rows':status['rows_extracted'],'oracle_code':oracle_code}
    finally:stop.set();LOCK.release()

def claim(payload):
    claims=authorize(payload)
    if not LOCK.acquire(blocking=False):raise ValueError('A Nimbus refresh is already running on this computer.')
    try:
        with core.db() as connection:
            connection.execute('CREATE TABLE IF NOT EXISTS signed_nimbus_refreshes (job TEXT PRIMARY KEY)')
            connection.execute('INSERT INTO signed_nimbus_refreshes VALUES (?)',(claims['job'],))
    except Exception:LOCK.release();raise ValueError('This Nimbus job was already started. Monitor its progress in the app.') from None
    return claims

def start(payload):
    claims=claim(payload)
    threading.Thread(target=execute,args=(payload,claims),daemon=True).start()
    return {'started':True,'job':claims['job']}

def run_synchronously(payload):
    return execute(payload,claim(payload))
