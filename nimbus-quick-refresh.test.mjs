import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,generateKeyPairSync,sign,verify} from 'node:crypto';
import {createNimbusRefreshHandler} from './src/nimbus-quick-refresh.mjs';
import {NIMBUS_COLUMNS} from './src/nimbus-worker.mjs';
import {chunkMetadata,bloom,mightMatch,saveManifest,searchSnapshot,STORAGE,manifestKey} from './src/nimbus-refresh-index.mjs';
import policy from './src/policy.cjs';
import access from './src/access.cjs';
import {createSnapshotRepository,sealCompressed} from './src/nimbus-store.mjs';
const origin='https://mitsoeservices.netlify.app';process.env.APP_ORIGIN=origin;
const row=(n,year='2027')=>['tx'+String(n).padStart(6,'0'),year,'202705','','','','','1234567','Fictional unit','','','Test award '+n,'','','','','','100.25','-25.00'];
const decode=r=>JSON.parse(r.body),clone=structuredClone;
function fixture(user='oconaill'){
 let tick=0,clock=Date.parse('2026-12-02T12:00:00Z'),reads=0;const values=new Map(),records=new Map(),key=randomBytes(32),keys=generateKeyPairSync('ed25519'),data=policy.initialPolicy(),flags={features:{nimbus:{school:true,units:true}}};
 data.grants.push({username:'unitadmin',scope:'be',role:'admin'});
 const write=async(k,v,o={})=>{const old=values.get(k);if(o.onlyIfNew&&old||o.onlyIfMatch&&old?.etag!==o.onlyIfMatch)return {modified:false};values.set(k,{data:clone(v),etag:String(++tick)});return {modified:true};};
 const store={get:async k=>clone(values.get(k)?.data??null),getWithMetadata:async k=>clone(values.get(k)??null),setJSON:write,set:write};
 const repository={get:async(s,id)=>{reads++;if(s!=='school'||!records.has(id))throw Error('missing');return clone(records.get(id));},putCompressed:async(s,id,rows)=>{assert.equal(s,'school');records.set(id,clone(rows));}};
 const report={id:'nimbus',runner:'oracle-tabular-v1',validation:'verified',definition:{sql:'SELECT X FROM WAREUSER.COST_COLLECTORS_ACCESSIBLE',max_rows:2000000,output:{kind:'nimbus-snapshot-v1',scope:'school',visibility:'owner-pilot'}}};
 const handler=createNimbusRefreshHandler({authorize:(e,o)=>access.authorize(e,{...o,reader:async()=>user?{kerberos:user}:null,load:async()=>({data}),loadFeatures:async()=>({data:flags})}),loadPolicy:async()=>({data}),loadFeatures:async()=>({data:flags}),store:async()=>store,repository:()=>repository,key:()=>key,settings:async()=>({get:async()=>({reports:[report]})}),now:()=>clock,signTicket:e=>sign(null,Buffer.from(e),keys.privateKey).toString('base64url'),verifyTicket:(e,s)=>verify(null,Buffer.from(e),keys.publicKey,Buffer.from(s,'base64url'))});
 const post=(b,headers={origin,'content-type':'application/json'})=>handler({httpMethod:'POST',headers,body:JSON.stringify(b)}),get=()=>handler({httpMethod:'GET'});
 return {values,records,key,store,repository,data,flags,post,get,reads:()=>reads,advance:ms=>clock+=ms,ticket:async()=>{const r=await post({action:'ticket',nonce:'a'.repeat(64)});assert.equal(r.statusCode,200,r.body);return decode(r);}};
}
const finish=(ticket,rows,batches=1)=>({...ticket,action:'finish',batches,rows,base_cents:String(rows*10025),nonbase_cents:String(rows*-2500),source_completed_at:'2026-12-02T12:00:00Z'});
test('only Brian with current SoE administration can issue same-origin refresh tickets',async()=>{
 for(const who of [null,'unitadmin','juliekuk']){const f=fixture(who),r=await f.post({action:'ticket',nonce:'a'.repeat(64)});assert.equal(r.statusCode,who?403:401);assert.equal(f.records.size,0);}
 const f=fixture();assert.equal((await f.post({action:'ticket',nonce:'a'.repeat(64)},{origin:'https://evil.example','content-type':'application/json'})).statusCode,403);
 const t=await f.ticket();assert.equal((await f.post({action:'ticket',nonce:'a'.repeat(64)})).statusCode,409);assert.equal(JSON.parse(Buffer.from(t.envelope,'base64url')).scope,'school');
 f.advance(6*60000);assert.equal(decode(await f.get()).job.status,'interrupted');assert.equal((await f.post({action:'ticket',nonce:'b'.repeat(64)})).statusCode,200);
 assert.equal((await f.post({...t,action:'batch',index:0,columns:NIMBUS_COLUMNS,rows:[row(1)]})).statusCode,409);
});
test('signed uploads reject tampering, expired tickets, revoked access and disabled Nimbus before touching records',async()=>{
 for(const condition of ['signature','expiry','revoked','disabled']){const f=fixture(),t=await f.ticket();if(condition==='signature')t.signature='a'.repeat(86);if(condition==='expiry')f.advance(3*3600000);if(condition==='revoked')f.data.grants=[];if(condition==='disabled')f.flags.features.nimbus.school=false;
 assert.equal((await f.post({...t,action:'batch',index:0,columns:NIMBUS_COLUMNS,rows:[row(1)]})).statusCode,403,condition);assert.equal(f.records.size,0);}
});
test('verified batches publish atomically, with encrypted indexes and idempotent retries',async()=>{
 const f=fixture(),t=await f.ticket(),batch={...t,action:'batch',index:0,columns:NIMBUS_COLUMNS,rows:[row(1),row(2)]};
 assert.equal((await f.post(batch)).statusCode,200);assert.equal((await f.post(batch)).statusCode,200);assert.equal(f.records.size,1);assert.equal(await f.store.get('head:school'),null);
 const index=await f.store.get('refresh-part:'+t.job+':0');assert.equal(typeof index,'string');assert.ok(!index.includes('tx000001'));
 assert.equal((await f.post({...batch,rows:[row(3)]})).statusCode,409);
 assert.equal((await f.post({...finish(t,2),base_cents:'0'})).statusCode,503);assert.equal(await f.store.get('head:school'),null);
 assert.equal((await f.post(finish(t,2,2))).statusCode,503);assert.equal(await f.store.get('head:school'),null);
 assert.equal((await f.post(finish(t,2))).statusCode,200);const head=await f.store.get('head:school');assert.equal(head.storage,STORAGE);assert.equal(head.rows,2);assert.equal(head.scope,'school');
 assert.equal((await f.post(finish(t,2))).statusCode,200);assert.equal((await f.get()).statusCode,200);
});
test('duplicate sequence and concurrent publication preserve previous saved data',async()=>{
 const f=fixture(),t=await f.ticket();for(let index=0;index<2;index++)assert.equal((await f.post({...t,action:'batch',index,columns:NIMBUS_COLUMNS,rows:[row(1)]})).statusCode,200);
 assert.equal((await f.post(finish(t,2,2))).statusCode,503);assert.equal(await f.store.get('head:school'),null);
 await f.store.setJSON('head:school',{scope:'school',run:'other'});assert.equal((await f.post(finish(t,1))).statusCode,409);assert.equal((await f.store.get('head:school')).run,'other');
});
test('search index never omits substrings, and paginates without duplicates or missing matches',async()=>{
 const f=fixture(),chunks=[],run='fictional-run';for(let i=0;i<9;i++){const rows=Array.from({length:37},(_,j)=>row(i*37+j,i<3?'2026':'2027')),id='chunk'+i;f.records.set(id,rows);chunks.push(chunkMetadata(rows,id));for(const token of ['test','award','123','fictional','tx000'])assert.equal(mightMatch(bloom(rows),[token]),true);}
 const head={scope:'school',run,rows:333,manifest:manifestKey(run)};await saveManifest(f.store,{scope:'school',run,rows:333,chunks},f.key);
 let cursor,all=[],last;do{last=await searchSnapshot({head,store:f.store,repository:f.repository,key:f.key,filters:{q:'award',tokens:['award'],omissions:['award 111'],years:['2027'],page:1,sort:17,direction:'desc'},params:{cursor,take:17},scanLimit:2});if(last.ready)all.push(...last.rows);cursor=last.next_cursor;}while(cursor);
 assert.equal(all.length,221);assert.equal(new Set(all.map(r=>r[0])).size,221);assert.equal(last.total,221);
 const first=await searchSnapshot({head,store:f.store,repository:f.repository,key:f.key,filters:{q:'',tokens:[],omissions:[],years:[],page:1,sort:4,direction:'desc'},params:{take:17}});
 assert.equal(first.total,333);for(const params of [{cursor:first.next_cursor+'x'},{cursor:first.next_cursor}])await assert.rejects(searchSnapshot({head,store:f.store,repository:f.repository,key:f.key,filters:{q:'changed',tokens:['changed'],omissions:[],years:[],page:1,sort:4,direction:'desc'},params}));
 const before=f.reads();await searchSnapshot({head,store:f.store,repository:f.repository,key:f.key,filters:{q:'',tokens:[],omissions:[],years:[],page:1,sort:4,direction:'desc'},params:{}});assert.equal(f.reads(),before,'verified completed searches are reused');f.records.get('chunk0')[0][17]='999';await assert.rejects(searchSnapshot({head,store:f.store,repository:f.repository,key:f.key,filters:{q:'tx000',tokens:['tx000'],omissions:[],years:[],page:1,sort:4,direction:'desc'},params:{}}));
});
test('refreshed searches sort the entire match set and retain OR, year and column filters',async()=>{
 const f=fixture(),chunks=[],run='sorted-fixture';for(let i=0;i<3;i++){const rows=Array.from({length:80},(_,j)=>{const r=row(i*80+j);r[4]=String(45000+i*80+j);r[17]=String(i*80+j);r[5]=j%2?'Draft change':'Approved';return r;}),id='sorted'+i;f.records.set(id,rows);const chunk=chunkMetadata(rows,id);delete chunk.index_version;chunk.bloom=bloom(rows.map(r=>{const copy=[...r];copy[5]='';return copy;}));chunks.push(chunk);}
 const head={scope:'school',run,rows:240,manifest:manifestKey(run)};await saveManifest(f.store,{scope:'school',run,rows:240,chunks},f.key);
 const filters={q:'Draft change,absent',tokens:['Draft change','absent'],match:'any',omissions:[],years:['2027'],fields:[{index:17,op:'>=',value:100}],sort:4,direction:'desc',page:1};
 let cursor,result;do{result=await searchSnapshot({head,store:f.store,repository:f.repository,key:f.key,filters,params:{cursor},scanLimit:1});cursor=result.next_cursor;}while(!result.ready);
 assert.equal(result.total,70);assert.equal(result.rows[0][17],'239');assert.equal(result.rows.at(-1)[17],'101');assert.equal(result.next_cursor,null);
});
test('bulk reads bind every encrypted batch to its requested school scope and identity',async()=>{
 const key=randomBytes(32),ids=['school:chunk:1','school:chunk:2'];let calls=0;
 const data=ids.map((id,i)=>({'6':{value:id},'7':{value:'school'},'8':{value:sealCompressed([row(i)],key,'school:'+id)}}));
 const repository=createSnapshotRepository({table:'btest',key:()=>key,query:async(path,body)=>{calls++;assert.equal(path,'records/query');assert.match(body.where,/AND\{7.EX.'school'\}$/);assert.equal(body.options.top,2);return {data,metadata:{totalRecords:2}};}});
 assert.deepEqual((await repository.getMany('school',ids)).map(rs=>rs[0][0]),['tx000000','tx000001']);assert.equal(calls,1);
 await assert.rejects(repository.getMany('be',ids));assert.equal(calls,1);data[1]['7'].value='be';await assert.rejects(repository.getMany('school',ids));
});
test('revoking a scheduled computer also blocks uploads from an already issued ticket',async()=>{
 const claims={aud:'mitsoeservices-nimbus-refresh-v1',action:'refresh-nimbus',owner:'oconaill',scope:'school',job:'00000000-0000-4000-8000-000000000001',device:'wkp_'+'a'.repeat(24),expires_at:Date.now()+60000};
 const envelope=Buffer.from(JSON.stringify(claims)).toString('base64url');
 for(const device of [null,{owner:'oconaill',scope:'school-nimbus-only',kind:'nimbus-local-v1',revoked:true,expires_at:'2027-01-01'},{owner:'oconaill',scope:'school-nimbus-only',kind:'nimbus-local-v1',expires_at:'invalid'}]){
  const handler=createNimbusRefreshHandler({verifyTicket:()=>true,loadPolicy:async()=>({data:policy.initialPolicy()}),getDevice:async()=>device,store:async()=>{throw Error('Storage must not be reached');}});
  assert.equal((await handler({httpMethod:'POST',body:JSON.stringify({action:'progress',stage:'extracting',envelope,signature:'test'})})).statusCode,403);
 }
});
