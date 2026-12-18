// Read-only source adapter. Configure a dedicated, approved source token; never reuse UI cookies.
const TABLE='buitdcr8q',APP='buibgg4f8';
// Reviewed legacy duplicate of the retained processed request (47). Do not hide
// declined/rejected offers as a class. Keep this specific exclusion reviewable.
const REVIEWED_DUPLICATES={nse:new Set([44])};
export const SOURCE_DLC={nse:'D_NUCENG',aeroastro:'D_AEROASTRO',be:'D_BIOENG',cee:'D_CEE',cheme:'D_CHEME',eecs:'D_EECS',imes:'D_IMES',idss:'D_IDSS',dmse:'D_DMSE',meche:'D_MECHE'};
const CATEGORIES=['Base Salary Funding','Summer Salary Funding','Graduate Student Support Funding','Post Doctoral Support Funding','Computer/Instrumentation/Lab Equipment Funding','Discretionary Funding','Other Funding','Housing Support Funding','Materials, Services & Travel Funding','Space Renovations Funding','NIFAL Funding','Faculty Partners Funding'];
const fail=(message,code='SOURCE_UNAVAILABLE')=>Object.assign(Error(message),{code});
export function parseStartupSummary(value){
 let url;try{url=new URL(value);}catch{throw fail('The configured source summary field is not a valid summary URL.','SOURCE_SETUP');}
 if(url.protocol!=='https:'||!['mit.quickbase.com','mit.ui.quickbase.com'].includes(url.hostname)||!url.pathname.endsWith('/db/'+APP))throw fail('Unexpected startup summary source.','SOURCE_SETUP');
 let summary,details;try{summary=JSON.parse(url.searchParams.get('summary'));details=JSON.parse(url.searchParams.get('details'));}catch{throw fail('The source package summary could not be read.');}
 if(!details?.name||typeof details.name!=='string'||details.type!=='Start Up'||!CATEGORIES.every(c=>Array.isArray(summary?.[c])))throw fail('The source package summary is incomplete.');
 const allocations=[];for(const category of CATEGORIES)for(const row of summary[category]){if(!row||typeof row!=='object'||Array.isArray(row))throw fail('Invalid source funding row.');for(const [funder,amount]of Object.entries(row)){if(!funder||typeof amount!=='number'||!Number.isFinite(amount)||amount<0||amount>1e12)throw fail('Invalid source funding amount.');allocations.push({category,funder,amount});}}
 return {details,allocations};
}
export function createStartupSource({token=()=>process.env.PROVOST_STARTUP_QB_TOKEN,fetcher=fetch,fieldIds=()=>({summary:Number(process.env.PROVOST_STARTUP_SUMMARY_FIELD_ID)||null,dlc:Number(process.env.PROVOST_STARTUP_DLC_FIELD_ID)||null,status:Number(process.env.PROVOST_STARTUP_STATUS_FIELD_ID)||null})}={}){
 async function request(path,body){if(!token())throw fail('A dedicated Provost startup source connection must be configured.','SOURCE_SETUP');const r=await fetcher('https://api.quickbase.com/v1/'+path,{method:body?'POST':'GET',headers:{'QB-Realm-Hostname':'mit.quickbase.com',Authorization:'QB-USER-TOKEN '+token(),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(20000)});if(!r.ok)throw fail(r.status===401||r.status===403?'The Provost source connection is not authorized. Saved packages were retained.':'The Provost source could not be read. Saved packages were retained.',r.status===401||r.status===403?'SOURCE_SETUP':'SOURCE_UNAVAILABLE');return r.json();}
 return {configured:()=>Boolean(token()),async read(unit,current){
  const key=SOURCE_DLC[unit];if(!key)throw fail('Startup refresh is unavailable for this unit.','SOURCE_SETUP');
  const fields=await request('fields?tableId='+TABLE),configured=fieldIds();if(!Array.isArray(fields))throw fail('The source field configuration could not be verified.','SOURCE_SETUP');
  const id=(override,label)=>{const f=override?fields.find(f=>f.id===override):fields.find(f=>f.label===label);if(!f||!Number.isSafeInteger(f.id))throw fail('Configure and verify the Provost '+label+' field before refreshing.','SOURCE_SETUP');return f.id;};
  const summaryId=id(configured.summary,'Field URL'),dlcId=id(configured.dlc,'Related DLC'),statusId=id(configured.status,'Status');
  const shared=current.packages.filter(p=>p.sourceId&&p.units.length>1).map(p=>p.sourceId),select=[3,2,dlcId,statusId,summaryId],where=`{${dlcId}.TV.'${key}'}`+(shared.length?'OR'+shared.map(rid=>`{3.EX.'${rid}'}`).join('OR'):'');
  async function complete(){const rows=[];let total;for(let page=0;page<20;page++){const result=await request('records/query',{from:TABLE,select,where,sortBy:[{fieldId:3,order:'ASC'}],options:{top:100,skip:rows.length}});if(!Array.isArray(result.data)||!Number.isSafeInteger(result.metadata?.totalRecords)||total!==undefined&&total!==result.metadata.totalRecords)throw fail('The source request list changed or was incomplete. Retry refresh.');total=result.metadata.totalRecords;rows.push(...result.data);if(rows.length===total)break;if(!result.data.length||rows.length>total)throw fail('The source request list was incomplete.');}if(rows.length!==total||rows.length>100||new Set(rows.map(r=>r['3']?.value)).size!==rows.length)throw fail('The source request list was incomplete or too large.');return rows;}
  const first=await complete(),second=await complete(),signature=rows=>JSON.stringify(rows.map(r=>select.map(id=>r[String(id)]?.value??null)));
  if(signature(first)!==signature(second))throw fail('Source packages changed during refresh. Retry without replacing the saved view.');
  const packages=[];for(const row of second){const rid=row['3']?.value,owner=String(row[String(dlcId)]?.value||'').toUpperCase();if(!Number.isSafeInteger(rid)||rid<1||owner!==key&&!shared.includes(rid))throw fail('The source returned a package outside the authorized unit.');
   if(REVIEWED_DUPLICATES[unit]?.has(rid))continue;
   const parsed=parseStartupSummary(row[String(summaryId)]?.value);if(/^TEST(?:\s|,|$)/i.test(parsed.details.name))continue;
   // A rejected record remains visible as history; do not infer a cancelled obligation.
   packages.push({key:'provost:'+rid,sourceId:rid,name:parsed.details.name,status:String(row[String(statusId)]?.value||''),units:[unit],department:parsed.details.department||'',proposedStart:parsed.details.proposedStartDate||null,sourceName:'Provost startup app',sourceModifiedAt:row['2']?.value||null,allocations:parsed.allocations});
  }
  return {complete:true,packages,coverage:'Latest complete, authorized Provost department query plus previously verified shared requests. Test records are excluded; declined and rejected offers are retained.'};
 }};
}
