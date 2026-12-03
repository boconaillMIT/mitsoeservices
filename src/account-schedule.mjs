import {createPublicKey,createPrivateKey,verify,sign,randomUUID} from 'node:crypto';
import access from './access.cjs';
import policy from './policy.cjs';
import {settingsStore,defaults,validatePreferences} from './report-settings.mjs';
import {pilotStore} from './worker-pilot.mjs';
import {pointerStore} from './nimbus-store.mjs';
import {dueWindow} from './worker-jobs.mjs';
import {issueAccountRefresh,publishAccountRefresh} from './account-quick-refresh.mjs';
import {reportStore} from './published-report.mjs';
import {pendingAccountNotification} from './account-change-alerts.mjs';

const OWNER='oconaill',TRANSPORT='accounts-local-v1',AUD='mitsoeservices-accounts-scheduler-v1';
const signEnvelope=envelope=>sign(null,Buffer.from(envelope),createPrivateKey({key:Buffer.from(process.env.WORKER_JOB_PRIVATE_KEY||'','base64'),format:'der',type:'pkcs8'})).toString('base64url');
export function createAccountScheduleHandler({workers=pilotStore,settings=settingsStore,store=pointerStore,loadPolicy=policy.loadPolicy,reports=reportStore,now=()=>Date.now(),uuid=randomUUID,signTicket=signEnvelope,notification=pendingAccountNotification,verifyTicket=(e,s)=>verify(null,Buffer.from(e),createPublicKey(createPrivateKey({key:Buffer.from(process.env.WORKER_JOB_PRIVATE_KEY||'','base64'),format:'der',type:'pkcs8'})),Buffer.from(s,'base64url'))}={}){
 return async event=>{
  const notice=async()=>{try{return {notification:await notification(await reports())};}catch{return {notification:null,notification_unavailable:true};}};
  const reply=(statusCode,data)=>({statusCode,headers:{...access.noStore,'Content-Type':'application/json'},body:JSON.stringify(data)});
  if(event.httpMethod!=='POST')return reply(401,{error:'A registered account computer is required.'});
  try{
   const headers=Object.fromEntries(Object.entries(event.headers||{}).map(([k,v])=>[k.toLowerCase(),v]));
   if(headers['content-type']?.split(';')[0]!=='application/json'||typeof event.body!=='string'||Buffer.byteLength(event.body)>4500000)return reply(400,{error:'Invalid scheduler message.'});
   const body=JSON.parse(event.body);if(typeof body.envelope!=='string'||body.envelope.length>4300000||typeof body.signature!=='string')return reply(403,{error:'Invalid scheduler authorization.'});
   const message=JSON.parse(Buffer.from(body.envelope,'base64url').toString());
   if(message.aud!==AUD||message.owner!==OWNER||message.scope!=='school'||!['status','poll','publish','failed'].includes(message.action)||!/^wkp_[a-f0-9]{24}$/.test(message.device||'')||!/^[a-f0-9]{64}$/.test(message.nonce||'')||!Number.isSafeInteger(message.issued_at)||message.issued_at<now()-300000||message.issued_at>now()+60000)return reply(403,{error:'Scheduler authorization is expired or invalid.'});
   const w=await workers(),record=await w.getWithMetadata('device:'+message.device,{type:'json'}),device=record?.data;
   if(!device||device.kind!==TRANSPORT||device.owner!==OWNER||device.scope!=='school-accounts-only'||device.revoked||!Number.isFinite(Date.parse(device.expires_at))||Date.parse(device.expires_at)<=now())return reply(403,{error:'This account computer is expired or revoked.'});
   const publicKey=createPublicKey({key:Buffer.from(device.public_key,'base64url'),format:'der',type:'spki'});
   if(publicKey.asymmetricKeyType!=='ed25519'||!verify(null,Buffer.from(body.envelope),publicKey,Buffer.from(body.signature,'base64url'))||message.issued_at<=(device.last_request_ms||0))return reply(403,{error:'Invalid or replayed computer signature.'});
   if(policy.effectiveRole((await loadPolicy()).data,OWNER,'school')!=='admin')return reply(403,{error:'account automation is not currently authorized.'});
   const seen=await w.setJSON('device:'+device.id,{...device,last_request_ms:message.issued_at,last_seen:new Date(now()).toISOString(),...(typeof message.source_available==='boolean'?{source_available:message.source_available}:{})},{onlyIfMatch:record.etag});
   if(!seen.modified)return reply(409,{error:'Another computer check-in completed first. Retry later.'});
   if(message.action==='publish'||message.action==='failed'){
    const state=await store(),lease=await state.getWithMetadata('account-scheduled-active:'+OWNER,{type:'json'}),job=lease?.data;
    if(!job||job.owner!==OWNER||job.device!==device.id||job.job!==message.ticket?.job)return reply(403,{error:'This computer does not own the account refresh.'});
    if(message.action==='failed'){if(job.status==='running')await state.setJSON('account-scheduled-active:'+OWNER,{...job,status:'failed',finished_at:new Date(now()).toISOString()},{onlyIfMatch:lease.etag});return reply(200,{recorded:true});}
    if(!['running','succeeded'].includes(job.status))return reply(409,{error:'This account refresh is no longer running.'});
    const result=await publishAccountRefresh({s:await reports(),owner:OWNER,body:{...message.ticket,result:message.result},now,verifyTicket,deviceId:device.id});
    if(result.statusCode===200)await state.setJSON('account-scheduled-active:'+OWNER,{...job,status:'succeeded',finished_at:new Date(now()).toISOString(),accounts:result.data.accounts},{onlyIfMatch:lease.etag});
    return reply(result.statusCode,result.statusCode===200?{...result.data,...(await notice())}:result.data);
   }
   const cfg=await settings(),catalogue=await cfg.get('catalogue',{type:'json'}),report=catalogue?.reports?.find(r=>r.id==='balances'),saved=await cfg.get('preferences:'+OWNER,{type:'json'});
   if(!report||report.scheduled_transport!==TRANSPORT||report.enabled===false||report.retired===true||saved?.owner!==OWNER)return reply(200,{state:'disabled',due:false});
   const raw=saved.preferences,prefs=validatePreferences({...raw,reports:{balances:raw.reports?.balances||defaults([report]).reports.balances}},[report]),pref=prefs.reports.balances;
   if(prefs.paused||!pref.enabled)return reply(200,{state:'paused',due:false});
   const at=new Date(now()),window=dueWindow(pref,prefs.timezone,at,true),s=await store(),head=await (await reports()).getWithMetadata('latest',{type:'json'});
   const eligible=window&&Date.parse(window)>=Date.parse(device.schedule_from||device.created_at),fresh=eligible&&head?.data?.result?.view==='all'&&Date.parse(head.data.result.retrieved)>=Date.parse(window),due=!!eligible&&!fresh;
   let nextDue=due?window:null;
   if(!nextDue)for(let days=1;days<=35;days++){const candidate=dueWindow(pref,prefs.timezone,new Date(now()+days*86400000),true);if(candidate&&Date.parse(candidate)>now()&&Date.parse(candidate)>=Date.parse(device.schedule_from||device.created_at)){nextDue=candidate;break;}}
   const summary={state:due?'due':'not-due',due,next_due:nextDue,timezone:prefs.timezone,schedule:pref,authorization_expires:device.expires_at,...(await notice())};
   if(!due||message.action==='status')return reply(200,summary);
   // Without catch-up, only the first scheduled check-in window is eligible.
   if(!prefs.catchup&&now()-Date.parse(window)>16*60000)return reply(200,{...summary,state:'missed',due:false});
   if(message.source_available!==true)return reply(200,{...summary,state:'waiting-for-vpn'});
   const active=await s.getWithMetadata('account-scheduled-active:'+OWNER,{type:'json'}),running=active?.data;
   if(running?.status==='running'&&Date.parse(running.expires_at)>now())return reply(200,{...summary,state:'running',job:running.job});
   const runKey='scheduled-accounts-window:'+OWNER+':'+window,prior=await s.getWithMetadata(runKey,{type:'json'}),attempt=prior?.data;
   if(attempt?.attempts>=3)return reply(200,{...summary,state:'needs-attention'});
   if(attempt&&now()-Date.parse(attempt.last_attempt)<3600000)return reply(200,{...summary,state:'retry-later'});
   const claimed=await s.setJSON(runKey,{owner:OWNER,window,attempts:(attempt?.attempts||0)+1,last_attempt:new Date(now()).toISOString()},prior?{onlyIfMatch:prior.etag}:{onlyIfNew:true});
   if(!claimed.modified)return reply(409,{error:'Another refresh was scheduled first.'});
   const issued=await issueAccountRefresh({s:await reports(),owner:OWNER,now,signTicket,nonce:message.nonce,scheduleWindow:window,deviceId:device.id});
   if(issued.statusCode!==200)return reply(issued.statusCode,issued.data);
   const lease={owner:OWNER,device:device.id,job:message.nonce,window,status:'running',started_at:new Date(now()).toISOString(),expires_at:new Date(now()+15*60000).toISOString()};
   const savedLease=await s.setJSON('account-scheduled-active:'+OWNER,lease,active?{onlyIfMatch:active.etag}:{onlyIfNew:true});if(!savedLease.modified)return reply(409,{error:'Another account refresh started first.'});
   return reply(200,{...summary,state:'start',ticket:{...issued.data,job:message.nonce}});
  }catch{return reply(503,{error:'The account schedule could not be verified. Saved data is unchanged.'});}
 };
}
export const handler=createAccountScheduleHandler();
