import test from 'node:test';import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,verify,randomBytes} from 'node:crypto';
import {createAccountScheduleHandler} from './src/account-schedule.mjs';
import policy from './src/policy.cjs';
function memory(){const values=new Map();let tick=0;return {values,get:async k=>structuredClone(values.get(k)?.data??null),getWithMetadata:async k=>structuredClone(values.get(k)??null),setJSON:async(k,data,o={})=>{const old=values.get(k);if(o.onlyIfNew&&old||o.onlyIfMatch&&old?.etag!==o.onlyIfMatch)return {modified:false};values.set(k,{data:structuredClone(data),etag:String(++tick)});return {modified:true};}};}
const row=()=>({key:'1234567',name:'Fictional account',category:'',balance:'100.00',projected:'10.00',estimate:'30.00',after:'60.00',actual:'0',deans_discretionary:true,issues:[],details:[]});
const source=()=>({view:'all',period:'202705',retrieved:'2026-12-02T14:00:00Z',rows:[row()],issues:[],include_pending:false,proration:{as_of:'2026-10-23',remaining_days:250,fiscal_year_days:365}});
function fixture(overrides={}){
 const pair=generateKeyPairSync('ed25519'),site=generateKeyPairSync('ed25519'),workers=memory(),state=memory(),settings=memory(),reports=memory(),data=policy.initialPolicy();let clock=Date.parse('2027-01-01T14:00:00Z'),request=clock;
 const device={id:'wkp_'+'c'.repeat(24),owner:'oconaill',kind:'accounts-local-v1',scope:'school-accounts-only',public_key:pair.publicKey.export({format:'der',type:'spki'}).toString('base64url'),created_at:'2026-12-02T15:00:00Z',expires_at:'2028-01-01T00:00:00Z',revoked:false};workers.values.set('device:'+device.id,{data:device,etag:'device'});
 settings.values.set('catalogue',{data:{reports:[{id:'balances',runner:'soe-account-outlook-v1',scheduled_transport:'accounts-local-v1'}]},etag:'catalogue'});
 settings.values.set('preferences:oconaill',{data:{owner:'oconaill',preferences:{timezone:'America/New_York',catchup:true,paused:false,reports:{balances:{enabled:true,frequency:'monthly',day:'1',time:'09:00'}}}},etag:'prefs'});
 reports.values.set('latest',{data:{result:source()},etag:'original'});
 const handler=createAccountScheduleHandler({workers:async()=>workers,settings:async()=>settings,store:async()=>state,reports:async()=>reports,loadPolicy:async()=>({data}),now:()=>clock,signTicket:e=>sign(null,Buffer.from(e),site.privateKey).toString('base64url'),verifyTicket:(e,s)=>verify(null,Buffer.from(e),site.publicKey,Buffer.from(s,'base64url')),...overrides});
 const post=async(action,fields={})=>{request=Math.max(request+1,clock);const message={aud:'mitsoeservices-accounts-scheduler-v1',action,owner:'oconaill',scope:'school',device:device.id,nonce:randomBytes(32).toString('hex'),issued_at:request,source_available:true,...fields},envelope=Buffer.from(JSON.stringify(message)).toString('base64url');const result=await handler({httpMethod:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({envelope,signature:sign(null,Buffer.from(envelope),pair.privateKey).toString('base64url')})});return {...result,data:JSON.parse(result.body)};};
 const refreshed=()=>{const result=source();result.period='202707';result.retrieved=new Date(clock+1000).toISOString();result.rows[0].balance='120.00';result.rows[0].projected='20.00';result.rows[0].estimate='999';result.rows[0].after='999';return result;};
 return {handler,post,workers,state,settings,reports,data,device,refreshed,advance:ms=>{clock+=ms;request=clock;}};
}
test('monthly worker restores every estimate and original as-of date at publication, including replay safety',async()=>{
 const f=fixture(),started=await f.post('poll');assert.equal(started.data.state,'start',started.body);const ticket=started.data.ticket,claims=JSON.parse(Buffer.from(ticket.envelope,'base64url'));assert.deepEqual(claims.estimates,{'1234567':'30.00'});assert.equal(claims.device,f.device.id);assert.equal((await f.post('poll')).data.state,'running');
 const publication=await f.post('publish',{ticket,result:f.refreshed()});assert.equal(publication.statusCode,200,publication.body);assert.equal(publication.data.estimates_preserved,true);const saved=(await f.reports.get('latest')).result;assert.equal(saved.rows[0].estimate,'30.00');assert.equal(saved.rows[0].after,'70.00');assert.equal(saved.proration.as_of,'2026-10-23');
 assert.equal((await f.post('publish',{ticket,result:f.refreshed()})).data.replayed,true);const status=await f.post('status');assert.equal(status.data.due,false);assert.equal(status.data.next_due,'2027-02-01T14:00:00.000Z');
});
test('concurrent edits, omitted existing accounts, wrong devices and changed pending mode cannot replace saved estimates',async()=>{
 for(const variant of ['concurrent','missing','revoked','pending','job']){const f=fixture(),ticket=(await f.post('poll')).data.ticket,result=f.refreshed();
  if(variant==='concurrent'){const previous=await f.reports.get('latest');previous.result.rows[0].estimate='77.00';await f.reports.setJSON('latest',previous);}if(variant==='missing')result.rows[0].key='7654321';if(variant==='revoked')f.workers.values.get('device:'+f.device.id).data.revoked=true;if(variant==='pending')result.include_pending=true;if(variant==='job')ticket.job='f'.repeat(64);
  const outcome=await f.post('publish',{ticket,result});assert.ok([400,403,409].includes(outcome.statusCode),variant+': '+outcome.body);assert.equal((await f.reports.get('latest')).result.rows[0].estimate,variant==='concurrent'?'77.00':'30.00');
 }
});
test('Nimbus credentials, revoked school roles, paused settings and missing VPN cannot start an account extraction',async()=>{
 for(const variant of ['nimbus','role','paused','vpn']){const f=fixture();if(variant==='nimbus'){const d=f.workers.values.get('device:'+f.device.id).data;d.kind='nimbus-local-v1';d.scope='school-nimbus-only';}if(variant==='role')f.data.grants=[];if(variant==='paused')f.settings.values.get('preferences:oconaill').data.preferences.paused=true;const r=await f.post('poll',variant==='vpn'?{source_available:false}:{});assert.notEqual(r.data.state,'start');assert.equal(await f.state.get('account-scheduled-active:oconaill'),null);}
});
test('new monthly registrations wait until next month and a missed date catches up without refreshing early',async()=>{
 const f=fixture();f.advance(-30*86400000);const status=await f.post('status');assert.equal(status.data.due,false);assert.equal(status.data.next_due,'2027-01-01T14:00:00.000Z');f.advance(32*86400000);assert.equal((await f.post('status')).data.due,true);
});

test('mail metadata failures do not misreport or undo a successful account publication',async()=>{const f=fixture({notification:async()=>{throw Error('fake mail metadata failure');}}),ticket=(await f.post('poll')).data.ticket;const r=await f.post('publish',{ticket,result:f.refreshed()});assert.equal(r.statusCode,200);assert.equal(r.data.estimates_preserved,true);assert.equal(r.data.notification_unavailable,true);assert.equal((await f.reports.get('latest')).result.rows[0].estimate,'30.00');});
