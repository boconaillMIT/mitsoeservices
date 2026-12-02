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
test('all exclusion phrases apply to document type, line text and comments in saved snapshots',async()=>{
 const f=fixture(),draft=row('1234567','draft'),reallocation=row('1234567','reallocation'),comment=row('1234567','comment'),keep=row('1234567','keep');draft[5]='Draft change';draft[11]='Example appointment';reallocation[11]='Reallocation of Expense';comment[12]='DRAFT CHANGE for review';
 const u=await upload(f,'writer','be',[draft,reallocation,comment,keep]);assert.equal((await u.finish()).statusCode,200);const result=decode(await f.handler('reader')(get('be',{exclude:'Reallocation of Expense, Draft change'})));assert.equal(result.total,1);assert.equal(result.rows[0][0],'keep');assert.deepEqual(result.excluded_terms,['Reallocation of Expense','Draft change']);assert.equal(decode(await f.handler('reader')(get('be',{q:'Draft change'}))).total,2);
});

test('legacy searches exclude every phrase in document type/code as well as the other searchable fields and return all nineteen columns',async()=>{
 const {default:config}=await import('./src/nimbus-legacy-config.cjs'),calls=[],rowData=row(),table=config.partitions.at(-1);const query=async(path,body)=>{calls.push(body);if(body.from===config.imports.id)return {data:[{[config.imports.fields['Import Status']]:{value:'Verified'}}]};if(body.select.length===1)return {data:[{}],metadata:{totalRecords:1}};return {data:[Object.fromEntries((await import('./src/nimbus-data.mjs')).LABELS.map((label,i)=>[table.fields[label],{value:rowData[i]}]))],metadata:{totalRecords:1}};};
 const handler=createNimbusDataHandler({authorize:async()=>({user:{},kerberos:'example',admin:true}),store:async()=>({get:async()=>null}),query}),result=decode(await handler(get('school',{year:'2027',exclude:'Reallocation of Expense, Draft change'})));
 assert.equal(result.labels.length,19);assert.equal(result.rows[0].length,19);assert.deepEqual(result.excluded_terms,['Reallocation of Expense','Draft change']);const where=calls.find(c=>c.from===table.id).where;for(const phrase of ['Reallocation of Expense','Draft change'])for(const label of ['Document Type','Document Type Code','Line Item Text','Public Comment'])assert(where.includes(`{${table.fields[label]}.XCT.'${phrase}'}`));assert.equal(calls.at(-1).select.length,19);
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

