import test from 'node:test';import assert from 'node:assert/strict';
import {accountNoteRequest} from './public/report-account-notes.mjs';
const row={key:'9900001',account_record_id:'25'},response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
const detail={unit:'school',account:{id:'25',account:'9900001',notes:'Existing fictional note'},version:'17',canWrite:true};
test('loads the exact School QuickBase record and rejects mismatched identities, units and missing versions',async()=>{
 assert.deepEqual(await accountNoteRequest(row,null,async(url,options)=>{assert.equal(url,'/.netlify/functions/report-account-notes?rid=25&account=9900001');assert.equal(options.cache,'no-store');assert.equal(options.method,undefined);return response(detail);}),detail);
 for(const data of [{...detail,unit:'other'},{...detail,account:{...detail.account,account:'9900002'}},{...detail,account:{...detail.account,id:'26'}},{...detail,version:null}])await assert.rejects(()=>accountNoteRequest(row,null,async()=>response(data)));
 await assert.rejects(()=>accountNoteRequest({...row,account_record_id:'25&rid=26'},null,()=>{throw Error('Must not fetch');}));
});
test('append request supplies only Notes, native version and retry ID; never sends balance, flags, authors or overwrites existing notes',async()=>{
 const body={text:'New fictional note',version:'17',operationId:'00000000-0000-4000-8000-000000000001'};
 for(let i=0;i<2;i++)assert.deepEqual(await accountNoteRequest(row,body,async(url,o)=>{assert.equal(o.method,'POST');assert.equal(o.headers['Content-Type'],'application/json');assert.deepEqual(JSON.parse(o.body),{action:'save',rid:'25',...body,noteKind:'explanation',flags:{}});return response({saved:true});}),{saved:true});
});
test('conflicts, permission denial, expired sessions and uncertain responses stay failures instead of clearing drafts',async()=>{
 for(const status of [401,403,409,503])await assert.rejects(()=>accountNoteRequest(row,{text:'Draft'},async()=>response({error:'Example failure'},status)),e=>e.status===status);
 await assert.rejects(()=>accountNoteRequest(row,{text:'Draft'},async()=>response({})),/could not be confirmed/);
});

test('plain-text auth and service errors retain their status instead of becoming a JSON parsing error',async()=>{for(const [status,pattern]of [[401,/MIT sign-in/],[403,/permission/],[503,/HTTP 503/]])await assert.rejects(()=>accountNoteRequest(row,null,async()=>new Response('A safe upstream error',{status})),e=>e.status===status&&pattern.test(e.message)&&(status!==401||e.signInRequired===true));await assert.rejects(()=>accountNoteRequest(row,null,async()=>new Response('<html>Wrong page</html>',{status:200})),e=>e.code==='NOTES_INVALID_RESPONSE');});
test('redirects to sign-in are not followed and cannot discard a pending note',async()=>{await assert.rejects(()=>accountNoteRequest(row,{text:'Retain this fictional reason',version:'17'},async(url,options)=>{assert.equal(options.redirect,'manual');assert.equal(options.headers.Accept,'application/json');return new Response('',{status:302,headers:{Location:'/auth-login'}});}),e=>e.signInRequired===true&&e.status===401);});
