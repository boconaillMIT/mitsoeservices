import access from './access.cjs';
import {reportStore} from './published-report.mjs';
import {qbRequest} from './nimbus-store.mjs';
import {createHQEditor,ACCOUNT_TABLE} from './account-review-qb.mjs';
const ID=/^[1-9]\d{0,12}$/,ACCOUNT=/^\d{7}$/,UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
// This is the notes service for the published School report, not the legacy
// Account Review workspace. It grants no unit access and cannot edit review flags.
export function createReportAccountNotesHandler({authorize=access.authorize,store=reportStore,query=qbRequest,editor=createHQEditor({query}),now=()=>new Date()}={}){return async event=>{
 const reply=(statusCode,data)=>({statusCode,headers:{...access.noStore,'Content-Type':'application/json'},body:JSON.stringify(data)});
 if(!['GET','POST'].includes(event.httpMethod))return reply(405,{error:'GET or POST required.'});
 const auth=await authorize(event,{scope:'school',minimum:event.httpMethod==='POST'?'write':'read',audience:'full'});
 if(!auth.user)return reply(auth.statusCode||503,{error:typeof auth.body==='string'?auth.body:'Account notes access could not be verified.',code:auth.statusCode===401?'AUTH_REQUIRED':auth.statusCode===403?'ACCESS_DENIED':'NOTES_UNAVAILABLE'});
 const {rid,account}=event.queryStringParameters||{};if(!ID.test(rid||'')||!ACCOUNT.test(account||''))return reply(400,{error:'A verified report account and record ID are required.'});
 let body;
 if(event.httpMethod==='POST'){
  const h=Object.fromEntries(Object.entries(event.headers||{}).map(([k,v])=>[k.toLowerCase(),v]));
  if(!process.env.APP_ORIGIN||h.origin!==process.env.APP_ORIGIN||h['content-type']?.split(';')[0]!=='application/json')return reply(403,{error:'Same-origin JSON required.'});
  if(typeof event.body!=='string'||event.body.length>20000)return reply(413,{error:'Note request too large.'});
  try{body=JSON.parse(event.body);}catch{return reply(400,{error:'Invalid JSON.'});}
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['action','rid','version','noteKind','text','flags','operationId'].includes(k))||body.action!=='save'||String(body.rid)!==rid||body.noteKind!=='explanation'||typeof body.text!=='string'||!body.text.trim()||body.text.length>6000||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(body.text)||!/^\d+$/.test(body.version||'')||!UUID.test(body.operationId||'')||!body.flags||typeof body.flags!=='object'||Array.isArray(body.flags)||Object.keys(body.flags).length)return reply(400,{error:'Enter a valid additional account note. Only explanatory notes can be appended here.'});
 }
 try{
  const saved=await (await store()).get('latest',{type:'json'});if(!Array.isArray(saved?.result?.rows)||!saved.result.rows.some(r=>r.key===account))return reply(404,{error:'Account is not in the published School report.'});
  const read=async()=>{const result=await query('records/query',{from:ACCOUNT_TABLE,select:[3,2,7,8,11,20,21,22,28],where:`{7.EX.'${account}'}`,options:{top:2}});if(!Array.isArray(result.data)||result.metadata?.totalRecords!==1||result.data.length!==1||String(result.data[0][3]?.value)!==rid||String(result.data[0][7]?.value)!==account)return null;return result.data[0];};
  const row=await read();if(!row)return reply(404,{error:'The report account record is missing or ambiguous. Reload the account list.'});
  if(body){const result=await editor.save(rid,auth.kerberos,{...body,text:body.text.trim(),flags:{}});return reply(result.status,result.status===200?{saved:true}:result);}
  const version=await editor.version(rid),check=await read();if(!check||check[2]?.value!==row[2]?.value)return reply(409,{error:'Account changed. Reload before saving.'});
  const value=f=>String(row[f]?.value||'');return reply(200,{unit:'school',account:{id:rid,account,name:value(8),control:value(11),fundDescription:value(20),fundRestriction:value(21),notes:value(22).replace(/\[MITSOEServices [a-f0-9-]{36} [a-f0-9]{20}\]\s*/g,''),flags:{closedMoved:row[28]?.value===true}},version,canWrite:auth.canWrite===true,checked_at:now().toISOString()});
 }catch{return reply(503,{error:'Account notes could not be safely loaded or saved. Your draft and existing notes are preserved.',code:'NOTES_UNAVAILABLE'});}
};}
export const handler=createReportAccountNotesHandler();
