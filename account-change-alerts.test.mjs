import test from 'node:test';import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {compareAccountChanges,DEFAULT_RULES,prepareAccountAlert,markAccountAlertPublished,readAccountAlert} from './src/account-change-alerts.mjs';
import {createAccountAlertsHandler} from './src/account-change-alerts-api.mjs';
import {issueAccountRefresh,publishAccountRefresh} from './src/account-quick-refresh.mjs';
const row=(key='1234567',balance='1000000',projected='0')=>({key,name:'Fictional account',balance,projected,after:balance,deans_discretionary:true});
const report=rows=>({rows,period:'202705',retrieved:'2026-12-02T12:00:00Z',include_pending:false});
test('approved absolute and relative thresholds work on increases and decreases at exact cent boundaries',()=>{
 const change=(a,b)=>compareAccountChanges(report([row('1234567',a)]),report([row('1234567',b)]));
 assert.equal(change('1000000','1099999.99').accounts.length,0);assert.equal(change('1000000','1100000').accounts.length,1);assert.equal(change('1000000','900000').accounts.length,1);
 assert.equal(change('50000','60000').accounts.length,1);assert.equal(change('50000','59999.99').accounts.length,0);assert.equal(change('20000','29999.99').accounts.length,0);
 assert.equal(change('-50000','-60000').accounts[0].movements.balance.percent,-20);assert.equal(change('0','20000').accounts.length,0);assert.equal(change('0','100000').accounts[0].movements.balance.percent,null);
});
test('large commitments are flagged once per account; unavailable and new balances are not invented as zero',()=>{
 const before=report([row('1234567','20000','50000'),row('1234568',null,null)]),after=report([row('1234567','20000','60000'),row('1234568','200000',null),row('1234569','1000000')]);
 const result=compareAccountChanges(before,after);assert.equal(result.accounts.length,1);assert.deepEqual(result.accounts[0].triggers,['projected']);assert.equal(result.new_accounts,1);assert.equal(result.unavailable_accounts,1);
});
function memory(){const values=new Map();return {values,get:async k=>values.get(k)||null,setJSON:async(k,v,o={})=>{if(!o.onlyIfNew||!values.has(k))values.set(k,structuredClone(v));return {modified:true};}};}
test('private changes are encrypted, failed publications stay inaccessible, and published links remain valid',async()=>{
 const s=memory(),key=randomBytes(32),id='a'.repeat(64);s.values.set('account-alert-config:oconaill',{kind:'account-change-alerts-v1',owner:'oconaill',enabled:true,rules:DEFAULT_RULES});
 const pointer=await prepareAccountAlert({store:s,current:{result:report([row()])},result:report([row('1234567','800000')]),id,publishedAt:'2026-12-02T13:00:00Z',key:()=>key});
 assert.ok(!pointer.cipher.includes('Fictional'));assert.equal(await readAccountAlert(s,id,()=>key),null);
 s.values.set('latest',{account_alert:pointer});assert.equal((await readAccountAlert(s,id,()=>key)).accounts.length,1);await markAccountAlertPublished(s,pointer);s.values.set('latest',{});assert.equal((await readAccountAlert(s,id,()=>key)).accounts.length,1);
 await assert.rejects(readAccountAlert(s,id,()=>randomBytes(32)));assert.equal(await readAccountAlert(s,'b'.repeat(64),()=>key),null);
});
test('only the intended school administrator can open change details, before any storage access',async()=>{
 for(const user of [null,'unitadmin','juliekuk']){let opened=0;const h=createAccountAlertsHandler({authorize:async(e,o)=>{assert.equal(o.scope,'school');assert.equal(o.minimum,'admin');return user?{user:{},kerberos:user}:{statusCode:401};},store:async()=>{opened++;throw Error();}});assert.equal((await h({httpMethod:'GET'})).statusCode,user?403:401);assert.equal(opened,0);}
});
test('a real publication produces private changes while preserving estimates; a rejected publication produces no visible alert',async()=>{
 const originalKey=process.env.NIMBUS_DATA_KEY;process.env.NIMBUS_DATA_KEY='fictional-test-encryption-key-only-12345';
 try{for(const reject of [false,true]){const s=memory();let version='original';s.getWithMetadata=async k=>k==='latest'?{data:structuredClone(s.values.get(k)),etag:version}:null;const write=s.setJSON;s.setJSON=async(k,value,options)=>{if(k==='latest'){if(reject)return {modified:false};assert.equal(options.onlyIfMatch,version);version='new';}return write(k,value,options);};
  const old={...report([{...row(),estimate:'30.00',after:'999970',actual:'0',issues:[],details:[]}]),view:'all',issues:[],proration:{as_of:'2026-10-23',remaining_days:250,fiscal_year_days:365}};
  s.values.set('latest',{result:old});s.values.set('account-alert-config:oconaill',{kind:'account-change-alerts-v1',owner:'oconaill',enabled:true,rules:DEFAULT_RULES});const now=()=>Date.parse('2026-12-02T13:00:00Z'),nonce='c'.repeat(64),ticket=(await issueAccountRefresh({s,owner:'oconaill',nonce,now,signTicket:()=> 'test',deviceId:'test-device'})).data;
  const fresh=structuredClone(old);fresh.retrieved='2026-12-02T13:00:01Z';fresh.rows[0].balance='800000';fresh.rows[0].estimate='999999';
  const result=await publishAccountRefresh({s,owner:'oconaill',body:{...ticket,result:fresh},now,verifyTicket:()=>true,deviceId:'test-device'});
  assert.equal(result.statusCode,reject?409:200);assert.equal((await s.get('latest')).result.rows[0].estimate,'30.00');const change=await readAccountAlert(s,nonce);assert.equal(change?.accounts.length??null,reject?null:1);if(change)assert.equal(change.accounts[0].movements.balance.delta,'-200000.00');
 }}finally{if(originalKey===undefined)delete process.env.NIMBUS_DATA_KEY;else process.env.NIMBUS_DATA_KEY=originalKey;}
});
