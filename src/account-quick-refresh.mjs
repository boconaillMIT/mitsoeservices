import {sign,verify,createPrivateKey,createPublicKey} from 'node:crypto';
import access from './access.cjs';
import {prepareAccountAlert,markAccountAlertPublished} from './account-change-alerts.mjs';
import {reportStore,normalizeReport} from './published-report.mjs';
const AUD='mitsoeservices-account-refresh-v1';
function privateKey(){return createPrivateKey({key:Buffer.from(process.env.WORKER_JOB_PRIVATE_KEY||'','base64'),format:'der',type:'pkcs8'});}
const encode=claims=>Buffer.from(JSON.stringify(claims)).toString('base64url');
const decode=value=>JSON.parse(Buffer.from(value,'base64url').toString('utf8'));
const cents=value=>{if(value===null)return null;const n=Math.round(Number(value)*100);if(!Number.isSafeInteger(n))throw Error('Invalid report amount.');return n;};
const outcome=(statusCode,data)=>({statusCode,data});
export async function issueAccountRefresh({s,owner,nonce,now,signTicket,deviceId=null,scheduleWindow=null}){
   if(!/^[a-f0-9]{64}$/.test(nonce||''))return outcome(400,{error:'Invalid refresh identifier.'});
   const current=await s.getWithMetadata('latest',{type:'json'});if(!current?.etag)return outcome(409,{error:'Publish an initial account report before using the quick refresh.'});
   const report=normalizeReport(current.data.result),claims={aud:AUD,action:'refresh-preserving-estimates',owner:owner,nonce:nonce,issued_at:now(),expires_at:now()+5*60000,publish_until:now()+15*60000,source_etag:current.etag,include_pending:report.include_pending,proration:report.proration,source_retrieved:report.retrieved,...(deviceId?{device:deviceId,automatic_window:scheduleWindow}:{}),estimates:Object.fromEntries(report.rows.map(r=>[r.key,r.estimate]))};
   const envelope=encode(claims);return outcome(200,{envelope,signature:signTicket(envelope)});
}
export async function publishAccountRefresh({s,owner,body,now,verifyTicket,deviceId=null}){
  if(typeof body.envelope!=='string'||body.envelope.length>500000||typeof body.signature!=='string'||!verifyTicket(body.envelope,body.signature))return outcome(403,{error:'Invalid refresh authorization.'});
  const claims=decode(body.envelope);
  if(claims.aud!==AUD||claims.action!=='refresh-preserving-estimates'||claims.owner!==owner||!Number.isFinite(claims.publish_until)||claims.publish_until<now()||claims.issued_at>now()+60000)return outcome(403,{error:'Refresh authorization expired or belongs to another login.'});
  if(deviceId&&claims.device!==deviceId)return outcome(403,{error:'This refresh belongs to another computer.'});
  const current=await s.getWithMetadata('latest',{type:'json'});if(deviceId&&current?.data.automatic_job===claims.nonce&&current.data.published_by===owner)return outcome(200,{published_at:current.data.published_at,period:current.data.result.period,accounts:current.data.result.rows.length,estimates_preserved:true,replayed:true});if(current?.etag!==claims.source_etag)return outcome(409,{error:'The shared report changed during this refresh. Please refresh again; newer changes were kept.'});
  const raw=body.result;if(!raw||raw.view!=='all'||raw.include_pending!==claims.include_pending)return outcome(400,{error:'The complete authorized account report is required.'});
  const keys=new Set((raw.rows||[]).map(r=>r.key));if(Object.keys(claims.estimates).some(key=>!keys.has(key)))return outcome(409,{error:'An existing account is missing from the refreshed catalog. Review in Advanced refresh options.'});
  raw.proration=claims.proration;
  for(const row of raw.rows||[]){row.estimate=Object.hasOwn(claims.estimates,row.key)?claims.estimates[row.key]:'0';row.after=row.balance===null||row.projected===null||row.estimate===null?null:((cents(row.balance)-cents(row.projected)-cents(row.estimate))/100).toFixed(2);}
  const result=normalizeReport(raw);if(Date.parse(result.retrieved)<claims.issued_at-60000)return outcome(400,{error:'The refreshed report is stale.'});
  result.issues.push('Existing spending estimates retained unchanged; their original estimate as-of date still applies.');
  const published_at=new Date(now()).toISOString(),payload={schema:1,published_at,published_by:owner,published_via:deviceId?'scheduled-preserving-estimates':'one-click-preserving-estimates',...(deviceId?{automatic_job:claims.nonce,automatic_window:claims.automatic_window}:{}),estimates_preserved_from:{retrieved:claims.source_retrieved,estimate_as_of:claims.proration?.as_of},result};
  const alert=await prepareAccountAlert({store:s,current:current.data,result,id:claims.nonce,publishedAt:published_at});if(alert)payload.account_alert=alert;
  const saved=await s.setJSON('latest',payload,{onlyIfMatch:claims.source_etag});if(!saved.modified)return outcome(409,{error:'Another administrator published a report. Your refresh did not overwrite it.'});
  await markAccountAlertPublished(s,alert);
  return outcome(200,{published_at,period:result.period,accounts:result.rows.length,estimates_preserved:true});
}
export function createQuickRefreshHandler({authorize=access.authorize,store=reportStore,now=()=>Date.now(),signTicket=value=>sign(null,Buffer.from(value),privateKey()).toString('base64url'),verifyTicket=(value,sig)=>verify(null,Buffer.from(value),createPublicKey(privateKey()),Buffer.from(sig,'base64url'))}={}){return async event=>{
 const reply=(statusCode,data)=>({statusCode,headers:{...access.noStore,'Content-Type':'application/json'},body:JSON.stringify(data)});
 if(event.httpMethod!=='POST')return reply(405,{error:'POST required.'});
 const auth=await authorize(event,{scope:'school',minimum:'admin'});if(!auth.user)return auth;
 const headers=Object.fromEntries(Object.entries(event.headers||{}).map(([k,v])=>[k.toLowerCase(),v]));
 if(!process.env.APP_ORIGIN||headers.origin!==process.env.APP_ORIGIN||headers['content-type']?.split(';')[0]!=='application/json')return reply(403,{error:'Same-origin JSON required.'});
 if(typeof event.body!=='string'||event.body.length>4500000)return reply(413,{error:'Refresh request is too large.'});
 let body;try{body=JSON.parse(event.body);}catch{return reply(400,{error:'Invalid refresh request.'});}
 try{
  const s=await store();
  let result;if(body.action==='ticket')result=await issueAccountRefresh({s,owner:auth.kerberos,nonce:body.nonce,now,signTicket});else if(body.action==='publish')result=await publishAccountRefresh({s,owner:auth.kerberos,body,now,verifyTicket});else return reply(400,{error:'Unsupported refresh action.'});return reply(result.statusCode,result.data);
 }catch{return reply(503,{error:'The refresh could not be completed. The previous published report remains available.'});}
};}
export const handler=createQuickRefreshHandler();
