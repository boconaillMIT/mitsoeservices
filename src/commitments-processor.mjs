import access from './access.cjs';
import {qbRequest} from './nimbus-store.mjs';
import {fiscalYear,COMMITMENTS_TABLE,PAYMENTS_TABLE} from './unit-commitments.mjs';

const value=(r,id)=>r[String(id)]?.value;
const text=(v,max=2000)=>String(v??'').slice(0,max);
const identity=v=>{const n=Number(v);if(v===null||v===undefined||v===''||!Number.isSafeInteger(n)||n<=0)throw Error('Invalid identity');return String(n);};
const money=v=>{if(v===null||v===undefined||String(v).trim()==='')return null;const n=Number(v);if(!['number','string'].includes(typeof v)||!Number.isFinite(n)||Math.abs(n)>1e12)return null;return Math.round(n*100)/100;};
const modified=r=>{const t=value(r,2);if(typeof t!=='string'||!Number.isFinite(Date.parse(t)))throw Error('Missing source version');return t;};
const recordUrl=(table,id)=>`https://mit.quickbase.com/db/${table}?a=dr&rid=${id}`;
export async function processorQueryAll(query,from,select){
 const rows=[],ids=new Set();let count=null;
 for(let page=0;page<10;page++){
  const result=await query('records/query',{from,select,sortBy:[{fieldId:3,order:'ASC'}],options:{skip:rows.length,top:1000}});
  const total=result.metadata?.totalRecords;
  if(!Array.isArray(result.data)||!Number.isInteger(total)||total<0||total>10000||count!==null&&total!==count)throw Error('Incomplete source results');count=total;
  for(const row of result.data){const id=identity(value(row,3));if(ids.has(id))throw Error('Duplicate source record');ids.add(id);rows.push(row);}
  if(rows.length===total)return rows;if(!result.data.length||rows.length>total)throw Error('Source changed during pagination');
 }throw Error('Source result limit exceeded');
}
const sum=items=>items.some(v=>v===null)?null:items.reduce((n,v)=>n+Math.round(v*100),0)/100;
export function processorPayment(row){
 const splits=[[10,12],[30,35],[31,34]].map(([account,amount])=>({account:text(value(row,account),30),amount:money(value(row,amount))})).filter(s=>s.account||s.amount!==null);
 const destinations=[[26,36],[32,37],[33,38]].map(([account,amount])=>({account:text(value(row,account),30),amount:money(value(row,amount))})).filter(s=>s.account||s.amount!==null);
 return {id:identity(value(row,3)),commitment_id:identity(value(row,42)),year:fiscalYear(value(row,25)),year_label:text(value(row,25),40),status:text(value(row,24),100),date:text(value(row,11),40),type:text(value(row,13),150),reference:text(value(row,14),200),description:text(value(row,15)),from:splits,to:destinations.map(s=>s.account).filter(Boolean),to_splits:destinations,amount:splits.length?sum(splits.map(s=>s.amount)):null,updated_at:modified(row),source_url:recordUrl(PAYMENTS_TABLE,identity(value(row,3)))};
}
export function processorCommitment(row,payments){
 const id=identity(value(row,3)),related=payments.filter(p=>p.commitment_id===id),actual=related.filter(p=>p.status==='Actual'),projected=related.filter(p=>p.status==='Projected'),total=money(value(row,11)),unknownStatus=related.some(p=>!['Projected','Actual','Cancelled','closed during cleanup'].includes(p.status)),paid=unknownStatus?null:sum(actual.map(p=>p.amount)),remaining=total===null||paid===null?null:(Math.round(total*100)-Math.round(paid*100))/100;
 return {id,title:text(value(row,14)),recipient:text(value(row,28),500),department:text(value(row,12),300),start_year:fiscalYear(value(row,6)),years:money(value(row,30)),category:text(value(row,42)||value(row,13),300),type:text(value(row,16),150),status:text(value(row,26),100),direction:text(value(row,31),60),total,paid,remaining,scheduled:sum(projected.map(p=>p.amount)),updated_at:modified(row),source_url:recordUrl(COMMITMENTS_TABLE,id),payments:related};
}
function assertUnchanged(before,after){const versions=new Map(before.map(r=>[identity(value(r,3)),modified(r)]));if(versions.size!==after.length||after.some(r=>versions.get(identity(value(r,3)))!==modified(r)))throw Error('Source changed during read');}
export async function loadProcessor(query=qbRequest){
 const [commitments,payments]=await Promise.all([
  processorQueryAll(query,COMMITMENTS_TABLE,[3,2,6,11,12,14,16,26,28,30,31,42,13]),
  processorQueryAll(query,PAYMENTS_TABLE,[3,2,42,25,24,11,12,35,34,10,30,31,26,32,33,36,37,38,13,14,15])
 ]);
 const parents=new Set(commitments.map(r=>identity(value(r,3))));let orphaned=0;
 const linked=[];
 for(const row of payments){let parent;try{parent=identity(value(row,42));}catch{orphaned++;continue;}if(!parents.has(parent)){orphaned++;continue;}linked.push(processorPayment(row));}
 const [latestCommitments,latestPayments]=await Promise.all([processorQueryAll(query,COMMITMENTS_TABLE,[3,2]),processorQueryAll(query,PAYMENTS_TABLE,[3,2])]);
 assertUnchanged(commitments,latestCommitments);assertUnchanged(payments,latestPayments);
 return {commitments:commitments.map(r=>processorCommitment(r,linked)),unlinked_payment_count:orphaned};
}
export function createProcessorHandler({authorize=access.authorize,query=qbRequest,now=()=>new Date(),preparations=null}={}){return async event=>{
 const reply=(statusCode,body)=>({statusCode,headers:{...access.noStore,'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!['GET','POST'].includes(event.httpMethod))return reply(405,{error:'GET or POST required.'});
 const auth=await authorize(event,{scope:'school',minimum:'write',audience:'full'});if(!auth.user)return reply(auth.statusCode||503,{error:auth.statusCode===401?'Your MIT sign-in has expired. Sign in again in another tab, then retry.':auth.statusCode===403?'School-wide Write or Administrator access is required.':'Access could not be verified.'});
 if(event.httpMethod==='GET'&&event.queryStringParameters?.workspace==='preparations'){try{const repo=preparations||(await import('./commitment-preparations.mjs')).createPreparationsRepository();return reply(200,{preparations:await repo.list()});}catch(e){return reply(e.status||503,{error:e.status?e.message:'Saved preparations are unavailable. Retry without creating another MIT payment.'});}}
 if(event.httpMethod==='POST'){const headers=Object.fromEntries(Object.entries(event.headers||{}).map(([k,v])=>[k.toLowerCase(),v]));if(!process.env.APP_ORIGIN||headers.origin!==process.env.APP_ORIGIN||headers['content-type']?.split(';')[0]!=='application/json')return reply(403,{error:'Same-origin JSON required.'});if(typeof event.body!=='string'||event.body.length>20000)return reply(400,{error:'Invalid confirmation.'});try{const input=JSON.parse(event.body);if(['save-preparation','open-preparation','complete-preparation','discard-preparation'].includes(input.action)){const repo=preparations||(await import('./commitment-preparations.mjs')).createPreparationsRepository();const value=await repo[input.action==='save-preparation'?'save':input.action==='open-preparation'?'opened':input.action==='discard-preparation'?'discard':'complete'](input,auth.kerberos);return reply(200,input.action==='complete-preparation'?value:{preparation:value});}if(input.action==='jv-upload'){const {createJvUpload}=await import('./jv-upload.mjs');const bytes=createJvUpload(input.preparation);return {statusCode:200,headers:{...access.noStore,'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':'attachment; filename=MIT-JV-preparation.xlsx'},body:bytes};}const {createSubmissionConfirmation}=await import('./commitment-payment-confirmation.mjs');return reply(200,await createSubmissionConfirmation()(input,auth.kerberos));}catch(e){return reply(e.status||503,{error:e.status?e.message:'Submission confirmation is unavailable. No MIT payment was initiated.'});}}

 try{return reply(200,{...await loadProcessor(query),checked_at:now().toISOString(),recipient_field:'Commitment Person (Last, First)',payment_handoff_enabled:true,direct_payment_submission_enabled:false,submission_confirmation_enabled:true});}
 catch{return reply(503,{error:'QuickBase commitments could not be verified. Retry to load a complete, current list.'});}
};}
export const handler=createProcessorHandler();
