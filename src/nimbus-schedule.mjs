import {createPublicKey,createPrivateKey,verify,sign,randomUUID} from 'node:crypto';
import access from './access.cjs';
import policy from './policy.cjs';
import features from './features.cjs';
import {settingsStore,defaults,validatePreferences} from './report-settings.mjs';
import {pilotStore} from './worker-pilot.mjs';
import {pointerStore} from './nimbus-store.mjs';
import {dueWindow} from './worker-jobs.mjs';
import {issueNimbusRefresh} from './nimbus-quick-refresh.mjs';

const OWNER='oconaill',TRANSPORT='nimbus-local-v1',AUD='mitsoeservices-nimbus-scheduler-v1';
const signEnvelope=envelope=>sign(null,Buffer.from(envelope),createPrivateKey({key:Buffer.from(process.env.WORKER_JOB_PRIVATE_KEY||'','base64'),format:'der',type:'pkcs8'})).toString('base64url');
export function createNimbusScheduleHandler({workers=pilotStore,settings=settingsStore,store=pointerStore,loadPolicy=policy.loadPolicy,loadFeatures=features.loadFlags,now=()=>Date.now(),uuid=randomUUID,signTicket=signEnvelope}={}){
 return async event=>{
  const reply=(statusCode,data)=>({statusCode,headers:{...access.noStore,'Content-Type':'application/json'},body:JSON.stringify(data)});
  if(event.httpMethod!=='POST')return reply(401,{error:'A registered Nimbus computer is required.'});
  try{
   const headers=Object.fromEntries(Object.entries(event.headers||{}).map(([k,v])=>[k.toLowerCase(),v]));
   if(headers['content-type']?.split(';')[0]!=='application/json'||typeof event.body!=='string'||Buffer.byteLength(event.body)>16000)return reply(400,{error:'Invalid scheduler message.'});
   const body=JSON.parse(event.body);if(typeof body.envelope!=='string'||body.envelope.length>12000||typeof body.signature!=='string')return reply(403,{error:'Invalid scheduler authorization.'});
   const message=JSON.parse(Buffer.from(body.envelope,'base64url').toString());
   if(message.aud!==AUD||message.owner!==OWNER||message.scope!=='school'||!['status','poll'].includes(message.action)||!/^wkp_[a-f0-9]{24}$/.test(message.device||'')||!/^[a-f0-9]{64}$/.test(message.nonce||'')||!Number.isSafeInteger(message.issued_at)||message.issued_at<now()-300000||message.issued_at>now()+60000)return reply(403,{error:'Scheduler authorization is expired or invalid.'});
   const w=await workers(),record=await w.getWithMetadata('device:'+message.device,{type:'json'}),device=record?.data;
   if(!device||device.kind!==TRANSPORT||device.owner!==OWNER||device.scope!=='school-nimbus-only'||device.revoked||!Number.isFinite(Date.parse(device.expires_at))||Date.parse(device.expires_at)<=now())return reply(403,{error:'This Nimbus computer is expired or revoked.'});
   const publicKey=createPublicKey({key:Buffer.from(device.public_key,'base64url'),format:'der',type:'spki'});
   if(publicKey.asymmetricKeyType!=='ed25519'||!verify(null,Buffer.from(body.envelope),publicKey,Buffer.from(body.signature,'base64url'))||message.issued_at<=(device.last_request_ms||0))return reply(403,{error:'Invalid or replayed computer signature.'});
   if(policy.effectiveRole((await loadPolicy()).data,OWNER,'school')!=='admin'||features.effectiveFeatures((await loadFeatures()).data,true).nimbus===false)return reply(403,{error:'Nimbus automation is not currently authorized.'});
   const seen=await w.setJSON('device:'+device.id,{...device,last_request_ms:message.issued_at,last_seen:new Date(now()).toISOString(),...(typeof message.source_available==='boolean'?{source_available:message.source_available}:{})},{onlyIfMatch:record.etag});
   if(!seen.modified)return reply(409,{error:'Another computer check-in completed first. Retry later.'});
   const cfg=await settings(),catalogue=await cfg.get('catalogue',{type:'json'}),report=catalogue?.reports?.find(r=>r.id==='nimbus'),saved=await cfg.get('preferences:'+OWNER,{type:'json'});
   if(!report||report.scheduled_transport!==TRANSPORT||report.enabled===false||report.retired===true||saved?.owner!==OWNER)return reply(200,{state:'disabled',due:false});
   const raw=saved.preferences,prefs=validatePreferences({...raw,reports:{nimbus:raw.reports?.nimbus||defaults([report]).reports.nimbus}},[report]),pref=prefs.reports.nimbus;
   if(prefs.paused||!pref.enabled)return reply(200,{state:'paused',due:false});
   const at=new Date(now()),window=dueWindow(pref,prefs.timezone,at,true),s=await store(),head=await s.get('head:school',{type:'json'});
   const eligible=window&&Date.parse(window)>=Date.parse(device.schedule_from||device.created_at),fresh=eligible&&head?.scope==='school'&&Date.parse(head.refreshed_at)>=Date.parse(window),due=!!eligible&&!fresh;
   let nextDue=due?window:null;
   if(!nextDue)for(let days=1;days<=35;days++){const candidate=dueWindow(pref,prefs.timezone,new Date(now()+days*86400000),true);if(candidate&&Date.parse(candidate)>now()&&Date.parse(candidate)>=Date.parse(device.schedule_from||device.created_at)){nextDue=candidate;break;}}
   const summary={state:due?'due':'not-due',due,next_due:nextDue,timezone:prefs.timezone,schedule:pref,authorization_expires:device.expires_at};
   if(!due||message.action==='status')return reply(200,summary);
   // Without catch-up, only the first scheduled check-in window is eligible.
   if(!prefs.catchup&&now()-Date.parse(window)>16*60000)return reply(200,{...summary,state:'missed',due:false});
   if(message.source_available!==true)return reply(200,{...summary,state:'waiting-for-vpn'});
   const active=await s.get('active-refresh:school',{type:'json'}),running=active?await s.get('refresh:'+active.id,{type:'json'}):null;
   if(running?.status==='running'&&now()-Date.parse(running.updated_at||running.started_at)<5*60000)return reply(200,{...summary,state:'running',job:running.id});
   const runKey='scheduled-window:'+OWNER+':'+window,prior=await s.getWithMetadata(runKey,{type:'json'}),attempt=prior?.data;
   if(attempt?.attempts>=3)return reply(200,{...summary,state:'needs-attention'});
   if(attempt&&now()-Date.parse(attempt.last_attempt)<3600000)return reply(200,{...summary,state:'retry-later'});
   const claimed=await s.setJSON(runKey,{owner:OWNER,window,attempts:(attempt?.attempts||0)+1,last_attempt:new Date(now()).toISOString()},prior?{onlyIfMatch:prior.etag}:{onlyIfNew:true});
   if(!claimed.modified)return reply(409,{error:'Another refresh was scheduled first.'});
   const issued=await issueNimbusRefresh({s,settings,now,uuid,signTicket,nonce:message.nonce,scheduleWindow:window,deviceId:device.id});
   return reply(issued.statusCode,issued.statusCode===200?{...summary,state:'start',ticket:issued.data}:issued.data);
  }catch{return reply(503,{error:'The Nimbus schedule could not be verified. Saved data is unchanged.'});}
 };
}
export const handler=createNimbusScheduleHandler();
