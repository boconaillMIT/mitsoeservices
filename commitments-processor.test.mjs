import access from './src/access.cjs';
import test from 'node:test';import assert from 'node:assert/strict';
import {createProcessorHandler,loadProcessor,processorPayment,processorCommitment,processorQueryAll} from './src/commitments-processor.mjs';
import {createProcessorPage} from './src/commitments-processor-page.mjs';
import {filterCommitments,commitmentSummary,processorCsv,paymentPreparation,mitPaymentForms} from './public/commitments-processor-model.mjs';
import features from './src/features.cjs';import navigation from './src/navigation.cjs';
const fields=values=>Object.fromEntries(Object.entries(values).map(([k,value])=>[k,{value}]));
const parent=(extra={})=>fields({3:1,2:'2026-11-01T12:00:00Z',6:'FY27',11:1000,12:'Fictional department',14:'Fictional commitment',16:'Multi Year',26:'Active',28:'Fictional recipient',30:2,31:'Outgoing',...extra});
const payment=(extra={})=>fields({3:11,2:'2026-11-01T12:00:00Z',42:1,25:'FY27',24:'Projected',10:'9900001',12:300,13:'Journal Voucher',...extra});
const allow=async()=>({user:{},admin:true,schoolAccess:true,navigation:{}});
test('all source statuses, years and directions are listed, and private notes are not returned',async()=>{
 const commitments=[parent(),parent({3:2,26:'Closed',31:'Incoming',18:'PRIVATE NOTE'})],payments=[payment(),payment({3:12,42:2,24:'Actual',25:'FY26'})],query=async(path,body)=>{assert.equal(path,'records/query');assert.equal(body.where,undefined);const data=body.from==='bs2metn5i'?commitments:payments;return {data,metadata:{totalRecords:data.length}};};
 const data=await loadProcessor(query);assert.equal(data.commitments.length,2);assert.equal(data.commitments[1].direction,'Incoming');assert.equal(data.commitments[1].status,'Closed');assert.doesNotMatch(JSON.stringify(data),/PRIVATE NOTE/);
});
test('Actual payments count as paid across all years and are excluded from scheduled amounts',()=>{
 const payments=[processorPayment(payment()),processorPayment(payment({3:12,24:'Actual',25:'FY26',12:200})),processorPayment(payment({3:13,24:'Cancelled',12:5000}))];
 const c=processorCommitment(parent(),payments);assert.equal(c.paid,200);assert.equal(c.remaining,800);assert.equal(c.scheduled,300);
 payments[0].status='Actual';const paid=processorCommitment(parent(),payments);assert.equal(paid.paid,500);assert.equal(paid.remaining,500);assert.equal(paid.scheduled,0);
});
test('missing allocations stay unknown; zero is retained; unknown payment status does not imply unpaid',()=>{
 assert.equal(processorPayment(payment({12:null})).amount,null);assert.equal(processorPayment(payment({12:0})).amount,0);
 assert.equal(processorCommitment(parent(),[processorPayment(payment({24:'Actual',12:null}))]).remaining,null);
 assert.equal(processorCommitment(parent(),[processorPayment(payment({24:'Unclassified'}))]).paid,null);
});
test('split payments sum once and retain source account and payment links',()=>{
 const p=processorPayment(payment({12:125.01,30:'9900002',35:25.02}));assert.equal(p.amount,150.03);assert.equal(p.from.length,2);assert.match(p.source_url,/bs2mgyyvx\?a=dr&rid=11$/);
});
test('permission and method checks happen before any QuickBase query',async()=>{
 let calls=0;for(const statusCode of [401,403]){const handler=createProcessorHandler({authorize:async(e,options)=>{assert.equal(options.scope,'school');assert.equal(options.minimum,'write');return {statusCode};},query:async()=>{calls++;}});assert.equal((await handler({httpMethod:'GET'})).statusCode,statusCode);}
 const handler=createProcessorHandler({authorize:allow,query:async()=>{calls++;}});assert.equal((await handler({httpMethod:'POST'})).statusCode,403);assert.equal(calls,0);
});
test('incomplete pagination, duplicate IDs and concurrent edits fail without partial data',async()=>{
 await assert.rejects(processorQueryAll(async()=>({data:[],metadata:{totalRecords:1}}),'test',[3]));
 await assert.rejects(processorQueryAll(async()=>({data:[parent(),parent()],metadata:{totalRecords:2}}),'test',[3]));
 let reads=0;const handler=createProcessorHandler({authorize:allow,query:async(path,body)=>{const data=body.from==='bs2metn5i'?[parent({2:++reads===1?'2026-11-01T12:00:00Z':'2026-11-02T12:00:00Z'})]:[payment()];return {data,metadata:{totalRecords:1}};}});const r=await handler({httpMethod:'GET'});assert.equal(r.statusCode,503);assert.equal(JSON.parse(r.body).commitments,undefined);
});
test('unlinked payments are counted separately, never assigned to another commitment',async()=>{
 const result=await loadProcessor(async(path,body)=>({data:body.from==='bs2metn5i'?[parent()]:[payment({42:99})],metadata:{totalRecords:1}}));assert.equal(result.unlinked_payment_count,1);assert.equal(result.commitments[0].payments.length,0);
});
const sample=()=>[processorCommitment(parent(),[processorPayment(payment())]),processorCommitment(parent({3:2,11:2000,12:'Other department',28:'Second recipient',6:'FY26'}),[processorPayment(payment({3:12,42:2,25:'FY28',12:150}))])];
test('recipient, department, year, amount and global searches combine before numeric sorting',()=>{
 const rows=sample();assert.equal(filterCommitments(rows,{recipient:'fictional',department:'Fictional department',payment_year:2027,min:'0',max:'1000'}).length,1);
 assert.equal(filterCommitments(rows,{search:'9900001',payment_year:2028})[0].id,'2');assert.equal(filterCommitments(rows,{start_year:2026})[0].id,'2');
 assert.equal(filterCommitments(rows,{}, {key:'total',direction:'desc'})[0].total,2000);assert.equal(filterCommitments(rows,{min:'0',max:'0'}).length,0);
});
test('selected FY changes scheduled amount, not recorded commitment or paid history',()=>{
 const rows=sample(),r=filterCommitments(rows,{payment_year:2028})[0];assert.equal(r.total,2000);assert.equal(r.scheduled,150);assert.equal(commitmentSummary([r],2028).scheduled,150);
 assert.equal(processorCsv([r],2028).includes('150'),true);const malicious={...r,title:'=CMD()',recipient:'+FORMULA'};assert.match(processorCsv([malicious]),/'=CMD\(\)/);
});
test('unknown amounts sort last in either direction and CSV never invents zero amounts',()=>{
 const rows=[...sample(),{...sample()[0],id:'3',total:null}];for(const direction of ['asc','desc'])assert.equal(filterCommitments(rows,{}, {key:'total',direction}).at(-1).id,'3');
 assert.equal(commitmentSummary(rows).missing,1);assert.match(processorCsv([rows[2]]),/"","0","1000"/);
});
test('new menu and page require school-wide writing access and retain resource visibility',async()=>{
 assert.equal(features.featureFor({path:'/soe-hq/commitments'}),'commitments');
 for(const path of ['/soe-hq/commitments-processor','/.netlify/functions/commitments-processor','/.netlify/functions/commitments-processor-page'])assert.equal(features.featureFor({path}),null);
 assert.doesNotMatch(navigation.mainNavigation({schoolAccess:true,schoolAdmin:false}),/Commitments processor/);assert.match(navigation.mainNavigation({schoolAdmin:true}),/Commitments processor/);assert.match(navigation.mainNavigation({schoolAdmin:true,visibility:{features:{commitments:false}}}),/Commitments processor/);
 const page=await createProcessorPage(allow)({httpMethod:'GET'});assert.equal(page.statusCode,200);assert.match(page.body,/cp-recipient/);assert.match(page.body,/cp-payment-year/);
 const unauthorized=await createProcessorPage(async()=>({statusCode:401}))({httpMethod:'GET'});assert.equal(unauthorized.statusCode,302);assert.match(unauthorized.headers.Location,/commitments-processor/);
});
test('payment handoff uses fixed MIT forms without session identifiers or financial data in the URL',()=>{
 assert.equal(new URL(mitPaymentForms.jv).hostname,'atlas.mit.edu');assert.equal(new URL(mitPaymentForms.btr).hostname,'adminappsts.mit.edu');
 assert.doesNotMatch(JSON.stringify(mitPaymentForms),/jsessionid|token|password|9900001/i);
 const c=sample()[0],draft=paymentPreparation(c,'11');assert.equal(draft.amount,300);assert.equal(draft.from[0].account,'9900001');assert.equal(draft.payment_id,'11');assert.equal(paymentPreparation(c).amount,null);
 assert.throws(()=>paymentPreparation({...c,payments:c.payments.map(p=>({...p,status:'Actual'}))},'11'),/no longer Projected/);
 assert.throws(()=>paymentPreparation({...c,status:'Closed'}),/Active or Pending/);assert.throws(()=>paymentPreparation({...c,direction:'Incoming'}),/outgoing/);
});


test('default view hides Closed statuses but keeps zero-balance Active and Pending commitments',()=>{
 const base=sample()[0],rows=[{...base,id:'1',remaining:0,status:'Active'},{...base,id:'2',remaining:0,status:'Pending'},{...base,id:'3',remaining:0,status:'Closed'},{...base,id:'4',remaining:100,status:'Closed - canceled'},{...base,id:'5',remaining:null,status:'Active'}];
 const visible=filterCommitments(rows);assert.deepEqual(visible.map(r=>r.id),['1','2','5']);assert.equal(commitmentSummary(visible).count,3);assert.equal(processorCsv(visible).split('\r\n').length,4);
 assert.equal(filterCommitments(rows,{status:''}).length,5);assert.equal(filterCommitments(rows,{status:'Closed'}).length,1);assert.equal(filterCommitments(rows,{status:'not-closed',payment_year:2027}).length,3);
});

test('school-wide writers and admins can use processor GET/POST while read, limited and department grants are denied before data access',async()=>{
 for(const [scope,role,allowed]of [['school','admin',true],['school','write',true],['school','read',false],['school','limited_write',false],['aeroastro','admin',false],['aeroastro','write',false],['budget:eecs','read',false]]){
  const authorize=(event,options)=>access.authorize(event,{...options,reader:async()=>({kerberos:'fictional_user'}),load:async()=>({data:{schema:2,grants:[{username:'fictional_user',scope,role}],audit:[]}}),loadFeatures:async()=>({data:{features:{}}})});
  const auth=await authorize({},{scope:'school',minimum:'write',audience:'full'});assert.equal(Boolean(auth.user),allowed,scope+'/'+role);
  for(const httpMethod of ['GET','POST']){let queried=false;const response=await createProcessorHandler({authorize,query:async()=>{queried=true;throw Error('Fictional test query');}})({httpMethod});assert.equal(response.statusCode,allowed?(httpMethod==='GET'?503:403):403);if(!allowed)assert.equal(queried,false);}
  assert.equal((await createProcessorPage(authorize)({httpMethod:'GET'})).statusCode,allowed?200:403);
  if(allowed)assert.match(navigation.mainNavigation({schoolAdmin:auth.admin,schoolAccess:auth.schoolAccess,visibility:auth.navigation}),/Commitments processor/);
 }
});
