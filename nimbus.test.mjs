import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import policy from './src/policy.cjs';
import access from './src/access.cjs';
import {createNimbusDataHandler,fiscalYears} from './src/nimbus-data.mjs';
import {createNimbusPageHandler} from './src/nimbus-page.mjs';
import {seal,unseal} from './src/nimbus-store.mjs';
import {displayValue,columns} from './public/nimbus-table-model.mjs';
const clone=x=>x===undefined?undefined:structuredClone(x);
function fixture(){const data=policy.initialPolicy();for(const [username,scope,role] of [['unitadmin','be','admin'],['writer','be','write'],['reader','be','read'],['limited','be','limited_write'],['other','aeroastro','admin'],['schoolwriter','school','write']])data.grants.push({username,scope,role});const values=new Map(),records=new Map();let tick=0,reads=0;const store={async get(k){return clone(values.get(k)?.data)||null;},async getWithMetadata(k){return clone(values.get(k))||null;},async setJSON(k,value,options={}){const previous=values.get(k);if(options.onlyIfNew&&previous||options.onlyIfMatch&&previous?.etag!==options.onlyIfMatch)return {modified:false};values.set(k,{data:clone(value),etag:String(++tick)});return {modified:true};}};const repository={async put(scope,id,value){records.set(scope+':'+id,clone(value));},async get(scope,id){reads++;if(!records.has(scope+':'+id))throw Error('missing');return clone(records.get(scope+':'+id));}};const authorize=user=>(event,options)=>access.authorize(event,{...options,loadFeatures:async()=>({data:{features:{}}}),reader:async()=>user?{kerberos:user}:null,load:async()=>({data,etag:'p'})});const handler=user=>createNimbusDataHandler({authorize:authorize(user),store:async()=>store,repository:()=>repository,accounts:async scope=>scope==='school'?null:['1234567'],query:async()=>{throw Error('Legacy path called');}});return {data,values,records,handler,authorize,reads:()=>reads};}
const row=(account='1234567',key='tx1')=>[key,'2027','202704','','','','',account,'BE Test','','','Routine spend','','staff','','1','1','100.25','-25.00'];
const get=(unit,params={})=>({httpMethod:'GET',queryStringParameters:{unit,...params}});
const post=(unit,body)=>({httpMethod:'POST',queryStringParameters:{unit},headers:{origin:'https://mitsoeservices.netlify.app','content-type':'application/json'},body:JSON.stringify(body)});
const decode=r=>JSON.parse(r.body);
process.env.APP_ORIGIN='https://mitsoeservices.netlify.app';
async function upload(f,who='writer',unit='be',rows=[row()]){const h=f.handler(who),begun=await h(post(unit,{action:'begin',rows:rows.length,filename:'Nimbus.xlsx',sha256:'a'.repeat(64)}));assert.equal(begun.statusCode,200);const run=decode(begun).run;const batch=await h(post(unit,{action:'batch',run,index:0,rows}));return {h,run,batch,finish:()=>h(post(unit,{action:'finish',run}))};}
test('Nimbus unit and legacy endpoints reject cross-unit and limited access before storage',async()=>{
 const f=fixture();for(const user of ['unitadmin','writer','reader','limited','other','schoolwriter',null]){
  assert.equal((await f.handler(user)(get('school',{source:'legacy'}))).statusCode,user?403:401);
  assert.equal((await f.handler(user)(get('be',{source:'legacy'}))).statusCode,user?403:401);
 }
 assert.equal(f.reads(),0);
 for(const user of ['unitadmin','writer','reader','exampleadmin'])assert.equal((await f.handler(user)(get('be',{action:'status'}))).statusCode,200);
 for(const user of ['limited','other'])assert.equal((await f.handler(user)(get('be',{action:'status'}))).statusCode,403);
 assert.equal((await createNimbusPageHandler(f.authorize('unitadmin'))({httpMethod:'GET',path:'/units/aeroastro/nimbus',queryStringParameters:{unit:'be'}})).statusCode,403);
 assert.equal((await createNimbusPageHandler(f.authorize('limited'))({httpMethod:'GET',path:'/units/be/nimbus'})).statusCode,403);
});
test('verified exports persist for unit readers and are searchable without another refresh',async()=>{
 const f=fixture(),u=await upload(f);assert.equal(u.batch.statusCode,200);assert.equal((await f.handler('reader')(get('be'))).statusCode,200);assert.equal(decode(await f.handler('reader')(get('be'))).total,0);
 assert.equal((await u.finish()).statusCode,200);
 const result=decode(await f.handler('reader')(get('be',{q:'routine',year:'2027'})));assert.equal(result.total,1);assert.equal(result.rows[0][17],'100.25');assert.ok(result.refreshed_at);
 assert.equal(decode(await f.handler('reader')(get('be',{exclude:'routine'}))).total,0);
 assert.equal((await f.handler('reader')(post('be',{action:'begin'}))).statusCode,403);
 assert.equal((await f.handler('other')(get('be'))).statusCode,403);
});
test('unmapped accounts, incomplete uploads, duplicates, and concurrency never replace a saved snapshot',async()=>{
 const f=fixture(),first=await upload(f);await first.finish();const old=clone(f.values.get('head:be'));
 const bad=await upload(f,'writer','be',[row('7654321')]);assert.equal(bad.batch.statusCode,400);assert.equal((await bad.finish()).statusCode,400);assert.deepEqual(f.values.get('head:be'),old);
 const dupe=await upload(f,'writer','be',[row(),row()]);assert.equal((await dupe.finish()).statusCode,400);assert.deepEqual(f.values.get('head:be'),old);
 const a=await upload(f,'writer','be',[row('1234567','a')]),b=await upload(f,'writer','be',[row('1234567','b')]);assert.equal((await a.finish()).statusCode,200);assert.equal((await b.finish()).statusCode,409);
});
test('snapshot refreshes require same-origin JSON, current write access, and the initiating login',async()=>{
 const f=fixture(),u=await upload(f);const foreign=post('be',{action:'finish',run:u.run});foreign.headers.origin='https://evil.example';assert.equal((await u.h(foreign)).statusCode,403);
 assert.equal((await f.handler('unitadmin')(post('be',{action:'finish',run:u.run}))).statusCode,403);
 f.data.grants=f.data.grants.filter(g=>g.username!=='writer');assert.equal((await u.finish()).statusCode,403);
});
test('encrypted snapshots bind ciphertext to scope and chunk identity and reject tampering',()=>{
 const key=randomBytes(32),cipher=seal([row()],key,'be:id');assert.ok(!cipher.includes('BE Test'));assert.deepEqual(unseal(cipher,key,'be:id'),[row()]);assert.throws(()=>unseal(cipher,key,'aeroastro:id'));assert.throws(()=>unseal(cipher,randomBytes(32),'be:id'));assert.throws(()=>unseal(cipher.slice(0,-4)+'xxxx',key,'be:id'));
});
test('wrong-scope heads and corrupted data fail closed with no legacy fallback',async()=>{
 const f=fixture(),u=await upload(f);await u.finish();const head=f.values.get('head:be');head.data.scope='aeroastro';assert.equal((await f.handler('reader')(get('be'))).statusCode,503);head.data.scope='be';const id='be:'+head.data.run+':0';f.records.set('be:'+id,[row('7654321')]);assert.equal((await f.handler('reader')(get('be'))).statusCode,503);
});

test('all exclusion phrases apply to document type, line text and comments in saved snapshots',async()=>{
 const f=fixture(),draft=row('1234567','draft'),reallocation=row('1234567','reallocation'),comment=row('1234567','comment'),keep=row('1234567','keep');draft[5]='Draft change';draft[11]='Example appointment';reallocation[11]='Reallocation of Expense';comment[12]='DRAFT CHANGE for review';
 const u=await upload(f,'writer','be',[draft,reallocation,comment,keep]);assert.equal((await u.finish()).statusCode,200);const result=decode(await f.handler('reader')(get('be',{exclude:'Reallocation of Expense, Draft change'})));assert.equal(result.total,1);assert.equal(result.rows[0][0],'keep');assert.deepEqual(result.excluded_terms,['Reallocation of Expense','Draft change']);assert.equal(decode(await f.handler('reader')(get('be',{q:'Draft change'}))).total,2);
});

test('legacy searches exclude every phrase in document type/code as well as the other searchable fields and return all nineteen columns',async()=>{
 const {default:config}=await import('./src/nimbus-legacy-config.cjs'),calls=[],rowData=row(),table=config.partitions.at(-1);const query=async(path,body)=>{calls.push(body);if(body.from===config.imports.id)return {data:[{[config.imports.fields['Import Status']]:{value:'Verified'}}]};if(body.select.length===1)return {data:[{}],metadata:{totalRecords:1}};return {data:[Object.fromEntries((await import('./src/nimbus-data.mjs')).LABELS.map((label,i)=>[table.fields[label],{value:rowData[i]}]))],metadata:{totalRecords:1}};};
 const handler=createNimbusDataHandler({authorize:async()=>({user:{},kerberos:'example',admin:true}),store:async()=>({get:async()=>null}),query}),result=decode(await handler(get('school',{year:'2027',exclude:'Reallocation of Expense, Draft change'})));
 assert.equal(result.labels.length,19);assert.equal(result.rows[0].length,19);assert.deepEqual(result.excluded_terms,['Reallocation of Expense','Draft change']);const where=calls.find(c=>c.from===table.id).where;for(const phrase of ['Reallocation of Expense','Draft change'])for(const label of ['Document Type','Document Type Code','Line Item Text','Public Comment'])assert(where.includes(`{${table.fields[label]}.XCT.'${phrase}'}`));assert.equal(calls.at(-1).select.length,19);
});

test('Nimbus page exposes a contained keyboard-scrollable table, both scroll controls and all result columns',async()=>{
 const page=await createNimbusPageHandler(async()=>({user:{},admin:true,schoolAccess:true,navigation:{}}))({httpMethod:'GET',path:'/nimbus'});assert.equal(page.statusCode,200);assert.match(page.body,/nimbus.css/);assert.match(page.body,/id="nimbus-table-scroll"[^>]*tabindex="0"/);assert.match(page.body,/id="nimbus-scroll-right"/);assert.match(page.body,/id="nimbus-top-scroll"/);
});

test('calendar dates hide spreadsheet serials; displayed fields omit fiscal year and supervisor',()=>{
 assert.equal(displayValue('46234.56947916',4),'2026-07-31');assert.equal(displayValue('',4),'');assert.equal(displayValue('not a date',4),'');assert.equal(displayValue('2026-07-31T13:40:00Z',4),'2026-07-31');assert.equal(columns.length,17);assert(!columns.includes(1));assert(!columns.includes(3));
});

test('comma searches match either phrase; column filters and numeric sorting run before pagination',async()=>{
 const f=fixture(),rs=Array.from({length:105},(_,i)=>{const r=row('1234567','item-'+i);r[11]=i%2?'Faculty salary':'Teaching assistant';r[17]=String(105-i);r[4]='46234.56947916';return r;});const u=await upload(f,'writer','be',rs);assert.equal((await u.finish()).statusCode,200);
 const h=f.handler('reader');const all=decode(await h(get('be',{q:'Faculty salary, Teaching assistant',match:'any',sort:'17',direction:'asc'})));assert.equal(all.total,105);assert.equal(all.rows[0][17],'1');assert.equal(all.rows.at(-1)[17],'100');const second=decode(await h(get('be',{q:'Faculty salary, Teaching assistant',match:'any',sort:'17',direction:'asc',page:'2'})));assert.equal(second.rows[0][17],'101');
 const filtered=decode(await h(get('be',{fields:JSON.stringify({11:'Teaching',17:'>=100',4:'2026-07-31'}),sort:'17',direction:'desc'})));assert.equal(filtered.total,3);assert.deepEqual(filtered.rows.map(r=>r[17]),['105','103','101']);assert.equal((await h(get('be',{fields:'{"999":"x"}'}))).statusCode,400);assert.equal((await h(get('be',{sort:'17 OR true'}))).statusCode,400);
});

test('legacy global sort merges partitions before pagination and uses exact server field filters',async()=>{
 const {default:config}=await import('./src/nimbus-legacy-config.cjs'),{LABELS}=await import('./src/nimbus-data.mjs'),calls=[];
 const perTable=config.partitions.map((t,j)=>Array.from({length:55},(_,i)=>{const r=row('1234567',j+'-'+i);r[17]=String(j+i*4);return r;}));
 const query=async(p,b)=>{calls.push(b);if(b.from===config.imports.id)return {data:[{[config.imports.fields['Import Status']]:{value:'Verified'}}]};const i=config.partitions.findIndex(t=>t.id===b.from),t=config.partitions[i],rs=perTable[i];return {metadata:{totalRecords:rs.length},data:b.select.length===1?[{}]:rs.slice(b.options.skip,b.options.skip+b.options.top).map(r=>Object.fromEntries(LABELS.map((l,k)=>[t.fields[l],{value:r[k]}])))};};
 const h=createNimbusDataHandler({authorize:async()=>({user:{},kerberos:'example',admin:true}),store:async()=>({get:async()=>null}),query});const result=decode(await h(get('school',{q:'Faculty salary, Teaching assistant',match:'any',sort:'17',page:'2',fields:'{"18":">=0"}'})));assert.equal(result.total,220);assert.deepEqual(result.rows.map(r=>Number(r[17])),Array.from({length:100},(_,i)=>i+100));assert(calls.find(c=>c.from===config.partitions[0].id).where.includes(".GTE.'0'"));assert(calls.some(c=>c.where?.includes(".CT.'Faculty salary'}OR")));assert(calls.filter(c=>c.sortBy).every(c=>c.sortBy[0].fieldId===24));
});

test('search defaults to AND across phrases and fields, with explicit OR available',async()=>{
 const f=fixture(),both=row('1234567','both'),one=row('1234567','one'),other=row('1234567','other');both[11]='Teaching assistant';both[12]='Fellowship';one[11]='Teaching assistant';other[11]='Fellowship';const u=await upload(f,'writer','be',[both,one,other]);await u.finish();const h=f.handler('reader');
 const params={q:'Teaching assistant, Fellowship'};assert.deepEqual(decode(await h(get('be',params))).rows.map(r=>r[0]),['both']);assert.equal(decode(await h(get('be',{...params,match:'all'}))).total,1);assert.equal(decode(await h(get('be',{...params,match:'any'}))).total,3);assert.equal(decode(await h(get('be',{...params,match:'any',exclude:'Fellowship'}))).total,1);assert.equal((await h(get('be',{...params,match:'invalid'}))).statusCode,400);
 const page=await createNimbusPageHandler(async()=>({user:{},admin:true,navigation:{}}))({httpMethod:'GET',path:'/nimbus'});assert.match(page.body,/<select name="match"><option value="all">All terms \(AND\)<\/option><option value="any">Any term \(OR\)/);
});

test('legacy AND groups each phrase across fields before combining; OR is opt-in',async()=>{
 const {default:config}=await import('./src/nimbus-legacy-config.cjs'),queries=[];const query=async(p,b)=>{if(b.from===config.imports.id)return {data:[{[config.imports.fields['Import Status']]:{value:'Verified'}}]};queries.push(b.where);return {data:[],metadata:{totalRecords:0}};};const h=createNimbusDataHandler({authorize:async()=>({user:{},admin:true}),store:async()=>({get:async()=>null}),query});
 for(const match of [undefined,'all','any']){queries.length=0;const r=await h(get('school',{year:'2027',q:'alpha, beta',...(match?{match}:{})}));assert.equal(r.statusCode,200);assert(queries[0].includes(match==='any'?"alpha'})OR({":"alpha'})AND({"));}
});

test('fiscal years accept lists, inclusive ranges and mixtures without duplicate years',()=>{
 for(const dash of ['-','–','—'])assert.deepEqual(fiscalYears('2023, 2025'+dash+'2027, 2026'),['2023','2025','2026','2027']);assert.deepEqual(fiscalYears(''),[]);assert.deepEqual(fiscalYears(' 2027 '),['2027']);assert.deepEqual(fiscalYears('2027-2027'),['2027']);
 for(const value of ['2027-2025','27','2026,','2025/2027','202x','0000','1900-2027',"2027'}OR{3.GT.0}"])assert.throws(()=>fiscalYears(value));
});

test('saved year filters apply before totals and pagination alongside AND search and field filters',async()=>{
 const f=fixture(),rs=['2024','2025','2026','2027','2028'].map(y=>{const r=row('1234567','year-'+y);r[1]=y;return r;});const u=await upload(f,'writer','be',rs);await u.finish();const h=f.handler('reader');for(const [year,expected]of [['2025, 2027',['2025','2027']],['2025–2027',['2025','2026','2027']],['2024,2026-2027',['2024','2026','2027']]]){const result=decode(await h(get('be',{year,q:'Routine, staff',fields:'{"17":">=100"}'})));assert.equal(result.total,expected.length);assert.deepEqual(result.rows.map(r=>r[1]),expected);}assert.equal((await h(get('be',{year:'2027-2025'}))).statusCode,400);
});

test('legacy year ranges query only intersecting partitions with OR within years and AND with search',async()=>{
 const {default:config}=await import('./src/nimbus-legacy-config.cjs'),calls=[];const query=async(p,b)=>{if(b.from===config.imports.id)return {data:[{[config.imports.fields['Import Status']]:{value:'Verified'}}]};calls.push(b);return {data:[],metadata:{totalRecords:0}};};const h=createNimbusDataHandler({authorize:async()=>({user:{},admin:true}),store:async()=>({get:async()=>null}),query});assert.equal((await h(get('school',{year:'1999-2000, 2027',q:'alpha, beta'}))).statusCode,200);assert.deepEqual(calls.map(c=>c.from),[config.partitions[0].id,config.partitions[1].id,config.partitions[3].id]);for(const [i,y]of [[0,'1999'],[1,'2000'],[2,'2027']])assert(calls[i].where.startsWith("({8.EX.'"+y+"'})AND"));calls.length=0;await h(get('school',{year:'2025,2027'}));assert(calls[0].where.includes("({8.EX.'2025'}OR{8.EX.'2027'})"));
});

test('default search order is newest approved date first, with undated rows last',async()=>{
 const f=fixture(),older=row('1234567','older'),newer=row('1234567','newer'),undated=row('1234567','undated');older[4]='46000.5';newer[4]='46234.5';const u=await upload(f,'writer','be',[older,undated,newer]);await u.finish();const result=decode(await f.handler('reader')(get('be')));assert.deepEqual(result.rows.map(r=>r[0]),['newer','older','undated']);
});

