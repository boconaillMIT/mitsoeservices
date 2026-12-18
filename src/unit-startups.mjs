import access from './access.cjs';
import units from './units.cjs';
import {createSnapshotRepository,qbRequest} from './nimbus-store.mjs';

export function startupCard(){return `<section class="card" id="unit-startups" aria-labelledby="startup-heading"><h2 id="startup-heading">Faculty startup packages</h2><p>Department contributions, other funding sources, and recorded SoE support. Joint hires include the package shared with this unit.</p><p id="startup-status" role="status">Loading startup packages…</p><button type="button" id="startup-retry" hidden>Retry startup data</button><div id="startup-packages"></div></section>`;}

export function validateStartupSnapshot(data,unit){
 if(data?.schema!==1||data.unit!==unit||!Number.isFinite(Date.parse(data.checkedAt))||!Array.isArray(data.packages)||data.packages.length>100)throw Error('Invalid startup snapshot.');
 const seen=new Set();
 for(const p of data.packages){
  if(typeof p.key!=='string'||seen.has(p.key)||!Array.isArray(p.units)||!p.units.includes(unit)||p.units.some(u=>!Object.hasOwn(units.ALL_UNITS,u))||typeof p.name!=='string'||!Array.isArray(p.allocations)||p.allocations.length>200)throw Error('Invalid package membership.');seen.add(p.key);
  if(p.commitmentId!==undefined&&(!Number.isSafeInteger(p.commitmentId)||p.commitmentId<1))throw Error('Invalid commitment reference.');
  for(const a of p.allocations)if(typeof a.category!=='string'||typeof a.funder!=='string'||!Number.isFinite(a.amount)||a.amount<0||a.amount>1e12)throw Error('Invalid allocation.');
 }
 return data;
}

export function createStartupsHandler({authorize=access.authorize,repository=()=>createSnapshotRepository(),query=qbRequest}={}){return async event=>{
 const reply=(status,data)=>({statusCode:status,headers:{...access.noStore,'Content-Type':'application/json'},body:JSON.stringify(data)});
 if(event.httpMethod!=='GET')return reply(405,{error:'GET required.'});
 const unit=event.queryStringParameters?.unit;
 if(!Object.hasOwn(units.ALL_UNITS,unit||''))return reply(404,{error:'Unit not found.'});
 const auth=await authorize(event,{scope:unit,audience:'full',minimum:'read'});if(!auth.user)return auth;
 try{
  const saved=validateStartupSnapshot(await repository().get(unit,'faculty-startups:'+unit+':v1'),unit);
  const data=structuredClone(saved),ids=[...new Set(data.packages.map(p=>p.commitmentId).filter(Boolean))];
  let commitmentCheckedAt=null,commitmentError=null;
  if(ids.length)try{
   const r=await query('records/query',{from:'bs2metn5i',select:[3,2,6,10,11,12,13,14,16,18,26,28,30,31,42],where:ids.map(id=>`{3.EX.'${id}'}`).join('OR'),options:{top:ids.length}});
   if(!Array.isArray(r.data)||r.data.length!==ids.length||r.metadata?.totalRecords!==ids.length||new Set(r.data.map(r=>r['3']?.value)).size!==ids.length||r.data.some(r=>!ids.includes(r['3']?.value)))throw Error('Incomplete commitments.');
   for(const p of data.packages){if(!p.commitmentId)continue;const row=r.data.find(r=>r['3']?.value===p.commitmentId),v=id=>row[String(id)]?.value;
    const amount=Number(v(11));if(!Number.isFinite(amount)||amount<0)throw Error('Invalid commitment amount.');
    p.commitment={id:p.commitmentId,title:v(14)||'',recipient:v(28)||'',department:v(12)||'',fundingYear:v(6)||'',date:v(10)||'',total:amount,status:v(26)||'',notes:v(18)||'',type:v(16)||'',years:v(30)??null,category:v(13)||'',updatedAt:v(2)||''};
   }
   commitmentCheckedAt=new Date().toISOString();
  }catch{for(const p of data.packages)delete p.commitment;commitmentError='Current SoE commitment records could not be loaded. Package allocations below retain their source check date.';}
  return reply(200,{...data,commitmentCheckedAt,commitmentError,quickbaseLinks:auth.admin===true&&auth.schoolAccess===true});
 }catch{return reply(503,{error:'Verified startup information is not yet available for this unit. No other unit’s data was substituted.'});}
};}
export const handler=createStartupsHandler();
