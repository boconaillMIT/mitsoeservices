import access from './access.cjs';
import {reportStore} from './published-report.mjs';
import {addReportAccountLinks} from './report-account-links.mjs';
import {expectedIncomeKey,saveExpectedIncome} from './report-expected-income.mjs';
export function normalizeFunding(input,keys){
 if(input?.method!=='net-new-funding-v1'||!/^2027(0[1-9]|1[0-6])$/.test(input.period)||!Number.isFinite(Date.parse(input.as_of))||!Array.isArray(input.accounts)||input.accounts.length>20000)throw Error('Invalid funding source');
 const seen=new Set(),accounts=input.accounts.map(row=>{if(!/^\d{7}$/.test(row.key)||!keys.has(row.key)||seen.has(row.key))throw Error('Invalid funding account');seen.add(row.key);const funding={};
  for(const name of ['revenue','transfers','budget','total']){const raw=row.funding?.[name],n=Number(raw);if(raw===null||raw===undefined||String(raw).trim()===''||!Number.isFinite(n)||Math.abs(n)>1e15)throw Error('Invalid funding amount');funding[name]=String(raw);}
  const cents=n=>Math.round(Number(n)*100);if(cents(funding.total)!==cents(funding.revenue)+cents(funding.transfers)+cents(funding.budget))throw Error('Funding components do not reconcile');return {key:row.key,funding};
 });return {period:input.period,as_of:input.as_of,method:input.method,accounts};
}
export function createReportLinkHandler({authorize=access.authorize,store=reportStore,accountLinks=addReportAccountLinks}={}){return async event=>{
 const reply=(statusCode,data)=>({statusCode,headers:{...access.noStore,'Content-Type':'application/json'},body:JSON.stringify(data)});
 if(!['GET','POST'].includes(event.httpMethod))return reply(405,{error:'GET or POST required.'});
 const auth=await authorize(event,{scope:'school',minimum:event.httpMethod==='POST'?'admin':'read'});if(!auth.user)return auth;
 if(event.httpMethod==='POST'){const h=Object.fromEntries(Object.entries(event.headers||{}).map(([k,v])=>[k.toLowerCase(),v]));if(!process.env.APP_ORIGIN||h.origin!==process.env.APP_ORIGIN||h['content-type']?.split(';')[0]!=='application/json')return reply(403,{error:'Same-origin JSON required.'});if(typeof event.body!=='string'||event.body.length>4500000)return reply(413,{error:'Funding source too large.'});}
 try{const s=await store(),saved=await s.get('latest',{type:'json'});if(!saved)return reply(404,{error:'No report published.'});const keys=new Set(saved.result.rows.map(r=>r.key)),key='funding:'+saved.result.period;
  const fy='FY'+saved.result.period.slice(0,4);
  if(event.httpMethod==='POST'){let input;try{input=JSON.parse(event.body);}catch{return reply(400,{error:'Invalid request.'});}
   if(input.action==='expected-income'){if(input.fy!==fy)return reply(409,{error:'The fiscal year changed. Reload before editing.'});const outcome=await saveExpectedIncome(s,input,auth.kerberos,keys,fy);return reply(outcome.status,outcome.error?{error:outcome.error}:{saved:true,entry:outcome.entry});}
   let data;try{data=normalizeFunding(input,keys);}catch{return reply(400,{error:'Invalid funding data.'});}if(data.period!==saved.result.period)return reply(409,{error:'The account report period changed. Refresh again.'});const previous=await s.getWithMetadata(key,{type:'json'});if(previous&&Date.parse(data.as_of)<Date.parse(previous.data.as_of))return reply(409,{error:'Newer funding data already saved.'});const written=await s.setJSON(key,{...data,saved_by:auth.kerberos,saved_at:new Date().toISOString()},previous?{onlyIfMatch:previous.etag}:{onlyIfNew:true});return written.modified?reply(200,{saved:true,accounts:data.accounts.length}):reply(409,{error:'Funding data changed. Refresh again.'});}
  const [linked,funding,expected]=await Promise.all([Promise.resolve().then(()=>accountLinks(saved.result)).catch(()=>saved.result),s.get(key,{type:'json'}),s.get(expectedIncomeKey(fy),{type:'json'})]);const values=new Map((funding?.accounts||[]).map(r=>[r.key,r.funding]));return reply(200,{fy,can_write_account_notes:auth.canWrite===true,can_edit_expected_income:auth.role==='admin',funding_as_of:funding?.as_of||null,accounts:linked.rows.map(r=>{const entry=expected?.accounts?.[r.key];return {key:r.key,recordId:r.account_record_id,guidance:r.account_guidance||null,funding:values.get(r.key)||null,expected_income:entry?{amount:entry.amount,revision:entry.revision,by:entry.by,at:entry.at,note:entry.note}:null};})});
 }catch{return reply(503,{error:'Account links or funding are temporarily unavailable.'});}
};}
