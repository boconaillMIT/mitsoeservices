import test from 'node:test';import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {createNimbusScheduleHandler} from './src/nimbus-schedule.mjs';
import policy from './src/policy.cjs';

function memory(){const values=new Map();let etag=0;return {values,get:async k=>structuredClone(values.get(k)?.data??null),getWithMetadata:async k=>structuredClone(values.get(k)??null),setJSON:async(k,data,o={})=>{const old=values.get(k);if(o.onlyIfNew&&old||o.onlyIfMatch&&old?.etag!==o.onlyIfMatch)return {modified:false};values.set(k,{data:structuredClone(data),etag:String(++etag)});return {modified:true};}};}
function fixture(){
 const key=generateKeyPairSync('ed25519'),w=memory(),s=memory(),cfg=memory(),data=policy.initialPolicy(),flags={features:{nimbus:{school:true,units:true}}};let at=Date.parse('2026-12-07T14:00:00Z'),requestTime=at;
 const device={id:'wkp_'+'a'.repeat(24),owner:'oconaill',kind:'nimbus-local-v1',scope:'school-nimbus-only',public_key:key.publicKey.export({format:'der',type:'spki'}).toString('base64url'),created_at:'2026-12-02T14:00:00Z',expires_at:'2027-12-02T14:00:00Z',revoked:false};
 w.values.set('device:'+device.id,{data:structuredClone(device),etag:'initial'});
 const report={id:'nimbus',runner:'oracle-tabular-v1',validation:'verified',scheduled_transport:'nimbus-local-v1',definition:{sql:'SELECT X FROM WAREUSER.COST_COLLECTORS_ACCESSIBLE',max_rows:2000000,output:{kind:'nimbus-snapshot-v1',scope:'school',visibility:'owner-pilot'}}};
 cfg.values.set('catalogue',{data:{reports:[report]},etag:'catalogue'});const preferences={owner:'oconaill',preferences:{timezone:'America/New_York',paused:false,catchup:true,reports:{nimbus:{enabled:true,frequency:'weekly',day:'1',time:'09:00'}}}};
 cfg.values.set('preferences:oconaill',{data:preferences,etag:'preferences'});
 const h=createNimbusScheduleHandler({workers:async()=>w,settings:async()=>cfg,store:async()=>s,loadPolicy:async()=>({data}),loadFeatures:async()=>({data:flags}),now:()=>at,signTicket:()=> 'site-signature'});
 const message=(changes={})=>{requestTime=Math.max(requestTime+1,at);const m={aud:'mitsoeservices-nimbus-scheduler-v1',action:'poll',owner:'oconaill',scope:'school',device:device.id,nonce:'b'.repeat(64),issued_at:requestTime,source_available:true,...changes},envelope=Buffer.from(JSON.stringify(m)).toString('base64url');return {httpMethod:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({envelope,signature:sign(null,Buffer.from(envelope),key.privateKey).toString('base64url')})};};
 const post=async changes=>{const r=await h(message(changes));return {...r,data:JSON.parse(r.body)};};
 return {h,w,s,cfg,data,flags,device,post,message,advance:ms=>{at+=ms;requestTime=at;},preferences:()=>cfg.values.get('preferences:oconaill').data.preferences};
}
test('registered computer gets only a signed Nimbus school ticket after its weekly due time',async()=>{
 const f=fixture(),r=await f.post();assert.equal(r.statusCode,200,r.body);assert.equal(r.data.state,'start');const ticket=JSON.parse(Buffer.from(r.data.ticket.envelope,'base64url'));assert.equal(ticket.owner,'oconaill');assert.equal(ticket.scope,'school');assert.equal(ticket.device,f.device.id);assert.equal(ticket.action,'refresh-nimbus');assert.match(ticket.definition.sql,/COST_COLLECTORS_ACCESSIBLE/);assert.equal((await f.post()).data.state,'running');assert.equal((await f.h({httpMethod:'GET'})).statusCode,401);
});
test('signatures, replay prevention, expiry, revocation and current school permissions fail closed',async()=>{
 for(const variant of ['signature','expired','revoked','scope','owner','role','hidden']){const f=fixture();let event=f.message();const record=f.w.values.get('device:'+f.device.id).data;
  if(variant==='signature'){const body=JSON.parse(event.body);body.signature='x'.repeat(86);event.body=JSON.stringify(body);}if(variant==='expired')record.expires_at='2026-01-01';if(variant==='revoked')record.revoked=true;if(variant==='scope')record.scope='be';if(variant==='owner')record.owner='other';if(variant==='role')f.data.grants=[];if(variant==='hidden')f.flags.features.nimbus.school=false;
  assert.equal((await f.h(event)).statusCode,403,variant);assert.equal(f.s.values.size,0);
 }
 const f=fixture(),e=f.message({action:'status'});assert.equal((await f.h(e)).statusCode,200);assert.equal((await f.h(e)).statusCode,403);
});
test('central pause, per-report off, missing VPN and a fresh publication prevent a new extraction',async()=>{
 for(const variant of ['paused','off','vpn','fresh']){const f=fixture();if(variant==='paused')f.preferences().paused=true;if(variant==='off')f.preferences().reports.nimbus.enabled=false;if(variant==='fresh')await f.s.setJSON('head:school',{scope:'school',refreshed_at:'2026-12-07T14:01:00Z'});const r=await f.post(variant==='vpn'?{source_available:false}:{});assert.equal(r.statusCode,200);assert.notEqual(r.data.state,'start');assert.equal(await f.s.get('active-refresh:school'),null);if(variant==='fresh')assert.equal(r.data.next_due,'2026-12-14T14:00:00.000Z');}
});
test('new registrations wait until next schedule, missed weeks catch up, and retry attempts are bounded',async()=>{
 const f=fixture();f.advance(-5*86400000);let r=await f.post({action:'status'});assert.equal(r.data.due,false);assert.equal(r.data.next_due,'2026-12-07T14:00:00.000Z');f.advance(6*86400000);r=await f.post({action:'status'});assert.equal(r.data.due,true);assert.equal((await f.post()).data.state,'start');f.advance(6*60000);assert.equal((await f.post()).data.state,'retry-later');
 for(let i=0;i<2;i++){f.advance(3600000);assert.equal((await f.post()).data.state,'start');}f.advance(3600000);assert.equal((await f.post()).data.state,'needs-attention');
});
