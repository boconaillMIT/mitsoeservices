import access from './access.cjs';
import units from './units.cjs';
import {validateStartupSnapshot,snapshotVersion} from './startup-snapshot.mjs';
export {validateStartupSnapshot} from './startup-snapshot.mjs';
import {createStartupSource,SOURCE_DLC} from './startup-source.mjs';
import {createStartupRefreshStore} from './startup-refresh-store.mjs';
import {refreshStartupView} from './startup-refresh.mjs';
import {createSnapshotRepository,qbRequest} from './nimbus-store.mjs';

export function startupCard(){return `<section class="card" id="unit-startups" aria-labelledby="startup-heading"><h2 id="startup-heading">Faculty startup packages</h2><p>Department contributions, other funding sources, and recorded SoE support. Joint hires include the package shared with this unit.</p><p id="startup-status" role="status">Loading startup packages…</p><button type="button" id="startup-retry" hidden>Retry startup data</button><div id="startup-packages"></div></section>`;}

export function createStartupsHandler({authorize=access.authorize,repository=()=>createSnapshotRepository(),query=qbRequest,source=()=>createStartupSource(),refreshStore=()=>createStartupRefreshStore()}={}){return async event=>{
 const reply=(status,data)=>({statusCode:status,headers:{...access.noStore,'Content-Type':'application/json'},body:JSON.stringify(data)});
 if(!['GET','POST'].includes(event.httpMethod))return reply(405,{error:'GET or POST required.'});
 const unit=event.queryStringParameters?.unit;
 if(!Object.hasOwn(units.ALL_UNITS,unit||''))return reply(404,{error:'Unit not found.'});
 const auth=await authorize(event,{scope:unit,audience:'full',minimum:event.httpMethod==='POST'?'write':'read'});if(!auth.user)return auth;
 const connection=source();
 if(event.httpMethod==='POST'){
  if(!auth.canWrite)return reply(403,{error:'Write permission is required to refresh startup data.'});
  if(!Object.hasOwn(SOURCE_DLC,unit))return reply(404,{error:'Startup refresh is unavailable for this unit.'});
  const h=Object.fromEntries(Object.entries(event.headers||{}).map(([k,v])=>[k.toLowerCase(),v]));
  if(!process.env.APP_ORIGIN||h.origin!==process.env.APP_ORIGIN||h['content-type']?.split(';')[0]!=='application/json')return reply(403,{error:'Same-origin JSON required.'});
  let body;try{if(typeof event.body!=='string'||event.body.length>1024)throw Error();body=JSON.parse(event.body);if(body?.action!=='refresh'||!/^[a-f0-9]{64}$/.test(body.version||'')||Object.keys(body).some(k=>!['action','version'].includes(k)))throw Error();}catch{return reply(400,{error:'A valid refresh request and current view version are required.'});}
  if(!connection.configured())return reply(503,{error:'The Provost source connection needs configuration. Saved packages were retained.'});
  try{return reply(200,await refreshStartupView({unit,expectedVersion:body.version,actor:auth.kerberos||auth.user.kerberos||'authorized user',source:connection,store:refreshStore()}));}
  catch(e){if(e.code==='CONFLICT')return reply(409,{error:e.message});if(e.code==='SOURCE_SETUP')return reply(503,{error:e.message});return reply(502,{error:'Refresh could not be verified. Reload to see the last saved packages; no commitment records were edited.'});}
 }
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
  return reply(200,{...data,version:snapshotVersion(saved),refresh:{allowed:auth.canWrite===true,available:connection.configured(),reason:connection.configured()?null:'The Provost source connection needs configuration before refresh is available.'},commitmentCheckedAt,commitmentError,quickbaseLinks:auth.admin===true&&auth.schoolAccess===true});
 }catch{return reply(503,{error:'Verified startup information is not yet available for this unit. No other unit’s data was substituted.'});}
};}
export const handler=createStartupsHandler();
