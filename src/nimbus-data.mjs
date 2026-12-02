import {createHash,randomUUID} from 'node:crypto';
import legacy from './nimbus-legacy-config.cjs';
import {searchSnapshot,STORAGE} from './nimbus-refresh-index.mjs';
import access from './access.cjs';
import units from './units.cjs';
import {columns,parseFieldFilters,matchesField,compareRows} from '../public/nimbus-table-model.mjs';
import {qbRequest,createSnapshotRepository,pointerStore,unitAccounts} from './nimbus-store.mjs';
export const LABELS=['Transaction Key','Fiscal Year','Fiscal Period','Supervisor MIT ID','Approved Date Source Serial','Document Type','Document Type Code','Cost Collector ID','Cost Collector Name','GL Account ID','GL Account Name','Line Item Text','Public Comment','Submitted By','Approved By','Transaction Number','Transaction Line Number','Base Amount','Non Base Amount'];
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
// Document type/code must participate in both inclusion and exclusion searches.
const searchIndices=[0,3,5,6,7,8,9,10,11,12,13,14,15];
const quote=v=>String(v).replace(/\\/g,'\\\\').replace(/'/g,"\\'");
export function fiscalYears(value=''){
 const text=String(value).trim();if(!text)return [];
 const error=()=>Error('Use a four-digit year, comma-separated years (2026, 2027), or a range (2025-2027). Ranges include both endpoints. Choose up to 100 years.');
 if(text.length>400)throw error();const years=new Set();
 for(const part of text.split(',')){const m=/^\s*([1-9]\d{3})(?:\s*[-–—]\s*([1-9]\d{3}))?\s*$/.exec(part);if(!m)throw error();const first=Number(m[1]),last=Number(m[2]||m[1]);if(last<first||last-first>=100)throw error();for(let y=first;y<=last;y++){years.add(String(y));if(years.size>100)throw error();}}
 return [...years].sort();
}
function filters(params){const q=String(params.q||'').trim().slice(0,400),exclude=String(params.exclude||'').trim().slice(0,400),years=fiscalYears(params.year);const tokens=q.split(/[,;\r\n]+/).map(v=>v.trim()).filter(Boolean),omissions=exclude.split(/[,;\r\n]+/).map(v=>v.trim()).filter(Boolean);if(tokens.length+omissions.length>9)throw Error('Use up to nine search and exclusion terms.');const page=Number(params.page||1);if(!Number.isSafeInteger(page)||page<1||page>100000)throw Error('Invalid page.');const explicitSort=params.sort!==undefined&&params.sort!=='',sort=explicitSort?Number(params.sort):4,direction=params.direction||(explicitSort?'asc':'desc');if(sort!==null&&!columns.includes(sort)||!['asc','desc'].includes(direction))throw Error('Invalid sort field.');const match=params.match||'all';if(!['all','any'].includes(match))throw Error('Choose All terms or Any term.');return {q,tokens,omissions,years,page,sort,direction,match,fields:parseFieldFilters(params.fields)};}
export function validRows(rows,accounts,maxRows=500){
 if(!Array.isArray(rows)||!rows.length||rows.length>maxRows)throw Error('Invalid Nimbus batch size.');
 const allowed=accounts?new Set(accounts):null;
 return rows.map(row=>{
  if(!Array.isArray(row)||row.length!==19)throw Error('The export must contain the 19 Nimbus columns.');
  const clean=row.map(v=>v===null||v===undefined?'':String(v));
  if(clean.some(v=>v.length>20000)||!clean[0]||!/^\d{4}$/.test(clean[1])||!/^\d{7}$/.test(clean[7]))throw Error('Invalid Nimbus row or account.');
  if(allowed&&!allowed.has(clean[7]))throw Error('The export includes an account outside the trusted unit account list. No new dataset was published. Ask a school administrator to review the account mapping.');
  for(const index of [17,18])if(clean[index]&&!/^-?\d{1,15}(\.\d{1,2})?$/.test(clean[index]))throw Error('Invalid Nimbus amount.');
  return clean;
 });
}
async function legacySearch(f,query){
 const pf=legacy.imports.fields;
 const imported=await query('records/query',{from:legacy.imports.id,select:[pf['Import Status']],where:`{${pf['Source SHA256']}.EX.'${legacy.sha256}'}`,options:{top:2}});
 if(imported.data?.length!==1||imported.data[0][pf['Import Status']]?.value!=='Verified')throw Error('The original SoE import could not be verified.');
 const tables=legacy.partitions.filter(t=>!f.years.length||f.years.some(y=>Number(y)>=Number(t.years[0])&&Number(y)<=Number(t.years[1])));
 const wheres=tables.map(t=>{
  const fields=t.fields,terms=[];
  if(f.years.length)terms.push('('+f.years.filter(y=>Number(y)>=Number(t.years[0])&&Number(y)<=Number(t.years[1])).map(y=>`{${fields['Fiscal Year']}.EX.'${y}'}`).join('OR')+')');
  if(f.tokens.length){const groups=f.tokens.map(token=>'('+searchIndices.map(i=>`{${fields[LABELS[i]]}.CT.'${quote(token)}'}`).join('OR')+')');terms.push('('+groups.join(f.match==='any'?'OR':'AND')+')');}
  for(const token of f.omissions)for(const i of searchIndices)terms.push(`{${fields[LABELS[i]]}.XCT.'${quote(token)}'}`);
  for(const filter of f.fields){const id=fields[LABELS[filter.index]],v=quote(filter.value);if(filter.op==='date')terms.push(`{${id}.GTE.'${Math.floor(filter.value)}'}AND{${id}.LT.'${Math.floor(filter.value)+1}'}`);else terms.push(`{${id}.${({contains:'CT','=':'EX','>':'GT','<':'LT','>=':'GTE','<=':'LTE'})[filter.op]}.'${v}'}`);}
  return terms.join('AND');
 });
 const counts=await Promise.all(tables.map((t,i)=>query('records/query',{from:t.id,select:[3],where:wheres[i],options:{top:1}}).then(r=>{if(!Number.isSafeInteger(r.metadata?.totalRecords))throw Error('Incomplete Nimbus result.');return r.metadata.totalRecords;})));
 const total=counts.reduce((a,b)=>a+b,0),pages=Math.max(1,Math.ceil(total/100)),page=Math.min(f.page,pages);let skip=(page-1)*100,left=100;const rows=[];
 if(f.sort!==null){
  // Merge independently sorted partitions before pagination, rather than sorting one page.
  const streams=tables.map((t,i)=>({t,i,offset:0,buffer:[],cursor:0}));
  const refill=async s=>{if(s.offset>=counts[s.i])return;const top=Math.min(100,counts[s.i]-s.offset),r=await query('records/query',{from:s.t.id,select:LABELS.map(l=>s.t.fields[l]),where:wheres[s.i],sortBy:[{fieldId:s.t.fields[LABELS[f.sort]],order:f.direction.toUpperCase()},{fieldId:s.t.fields['Source Row'],order:'ASC'}],options:{skip:s.offset,top}});if(r.metadata?.totalRecords!==counts[s.i]||r.data?.length!==top)throw Error('Nimbus records changed during search. Search again.');s.buffer=r.data.map(raw=>LABELS.map(l=>raw[s.t.fields[l]]?.value??''));s.cursor=0;s.offset+=top;};
  await Promise.all(streams.map(refill));
  for(let n=0;n<skip+100&&n<total;n++){let best=null;for(const s of streams)if(s.cursor<s.buffer.length&&(!best||compareRows(s.buffer[s.cursor],best.buffer[best.cursor],f.sort,f.direction)<0))best=s;if(!best)throw Error('Incomplete sorted results.');const row=best.buffer[best.cursor++];if(n>=skip)rows.push(row);if(best.cursor===best.buffer.length&&n+1<skip+100)await refill(best);}
  return {source:'legacy',total,pages,page,rows,labels:LABELS,search_terms:f.tokens,excluded_terms:f.omissions,refreshed_at:null};
 }
 for(let i=0;i<tables.length&&left;i++){if(skip>=counts[i]){skip-=counts[i];continue;}const t=tables[i],top=Math.min(left,counts[i]-skip),r=await query('records/query',{from:t.id,select:LABELS.map(label=>t.fields[label]),where:wheres[i],sortBy:[{fieldId:t.fields['Source Row'],order:'ASC'}],options:{skip,top}});if(r.metadata?.totalRecords!==counts[i]||r.data?.length!==top)throw Error('Nimbus records changed during search. Search again.');rows.push(...r.data.map(raw=>LABELS.map(label=>raw[t.fields[label]]?.value??'')));left-=top;skip=0;}
 return {source:'legacy',total,pages,page,rows,labels:LABELS,excluded_terms:f.omissions,refreshed_at:null,note:'Original verified SoE-wide import. Refresh date was not recorded.'};
}
async function loadSnapshot(scope,head,repository){
 const m=await repository.get(scope,head.manifest);
 if(m.schema!==1||m.scope!==scope||m.run!==head.run||!Array.isArray(m.chunks)||m.chunks.length>4000||m.rows!==head.rows)throw Error('Invalid snapshot manifest.');
 const rows=[];
 for(let offset=0;offset<m.chunks.length;offset+=10){const group=await Promise.all(m.chunks.slice(offset,offset+10).map(async(c,j)=>{if(c.id!==scope+':'+head.run+':'+(offset+j))throw Error('Invalid snapshot chunk.');const chunk=await repository.get(scope,c.id);if(!Array.isArray(chunk)||digest(chunk)!==c.hash)throw Error('Snapshot integrity check failed.');return chunk;}));for(const chunk of group)rows.push(...chunk);}
 if(rows.length!==m.rows)throw Error('Incomplete snapshot.');return {rows,manifest:m};
}
export function createNimbusDataHandler({authorize=access.authorize,store=pointerStore,repository=()=>createSnapshotRepository(),accounts=unitAccounts,query=qbRequest,now=()=>new Date(),uuid=randomUUID}={}){return async event=>{
 const reply=(status,data)=>({statusCode:status,headers:{...access.noStore,'Content-Type':'application/json'},body:JSON.stringify(data)});
 if(!['GET','POST'].includes(event.httpMethod))return reply(405,{error:'GET or POST required.'});
 const params=event.queryStringParameters||{},scope=params.unit||'school';
 if(scope!=='school'&&!Object.hasOwn(units.ALL_UNITS,scope))return reply(404,{error:'Unit not found.'});
 const auth=await authorize(event,{scope,minimum:scope==='school'?'admin':event.httpMethod==='POST'?'write':'read'});if(!auth.user)return auth;
 if(scope==='soe-fake'&&event.httpMethod==='POST')return reply(403,{error:'SOE Fake is a fictional test unit. Live Warehouse exports cannot be imported here.'});
 if(event.httpMethod==='POST'){
  const h=Object.fromEntries(Object.entries(event.headers||{}).map(([k,v])=>[k.toLowerCase(),v]));
  if(!process.env.APP_ORIGIN||h.origin!==process.env.APP_ORIGIN||h['content-type']?.split(';')[0]!=='application/json')return reply(403,{error:'Same-origin JSON required.'});
  if(typeof event.body!=='string'||event.body.length>4000000)return reply(413,{error:'Upload batch too large.'});
  let body;try{body=JSON.parse(event.body);}catch{return reply(400,{error:'Invalid JSON.'});}
  try{
   const s=await store(),r=repository();
   if(body.action==='begin'){
    if(!Number.isSafeInteger(body.rows)||body.rows<1||body.rows>100000||typeof body.filename!=='string'||body.filename.length>200||!/^[a-f0-9]{64}$/.test(body.sha256||''))return reply(400,{error:'Invalid source details.'});
    const current=await s.getWithMetadata('head:'+scope,{type:'json'}),run=uuid(),allow=await accounts(scope),pending={scope,run,owner:auth.kerberos,created:now().toISOString(),expected:body.rows,filename:body.filename,sha256:body.sha256,accounts:allow,headEtag:current?.etag||null,rows:0,chunks:[]};
    await s.setJSON('pending:'+scope+':'+run,pending,{onlyIfNew:true});return reply(200,{run});
   }
   if(!/^[a-f0-9-]{36}$/.test(body.run||''))return reply(400,{error:'Invalid refresh ID.'});
   const pendingKey='pending:'+scope+':'+body.run,p=await s.getWithMetadata(pendingKey,{type:'json'}),v=p?.data;
   if(!v||v.scope!==scope||v.owner!==auth.kerberos||now()-new Date(v.created)>86400000)return reply(403,{error:'This refresh is not available to your login.'});
   if(body.action==='batch'){
    if(body.index!==v.chunks.length)return reply(409,{error:'Refresh sequence changed. Start a new refresh.'});
    const rows=validRows(body.rows,v.accounts);if(v.rows+rows.length>v.expected)throw Error('Too many rows.');
    const id=scope+':'+v.run+':'+body.index;await r.put(scope,id,rows);
    v.rows+=rows.length;v.chunks.push({id,hash:digest(rows)});
    const updated=await s.setJSON(pendingKey,v,{onlyIfMatch:p.etag});if(!updated.modified)return reply(409,{error:'Refresh changed. Start a new refresh.'});return reply(200,{rows:v.rows});
   }
   if(body.action==='finish'){
    if(v.rows!==v.expected)throw Error('Incomplete export; the previous snapshot remains published.');
    const head={scope,run:v.run,rows:v.rows,manifest:scope+':'+v.run+':manifest',refreshed_at:now().toISOString(),refreshed_by:auth.kerberos,filename:v.filename,sha256:v.sha256};
    const manifest={schema:1,...head,chunks:v.chunks};await r.put(scope,head.manifest,manifest);
    const loaded=await loadSnapshot(scope,head,r),seen=new Set();
    for(const row of loaded.rows){const key=[row[1],row[0],row[7]].join('|');if(seen.has(key))throw Error('Duplicate Nimbus transaction lines need review.');seen.add(key);}
    const saved=await s.setJSON('head:'+scope,head,v.headEtag?{onlyIfMatch:v.headEtag}:{onlyIfNew:true});if(!saved.modified)return reply(409,{error:'A newer refresh was published. Your export has not replaced it.'});
    return reply(200,{rows:head.rows,refreshed_at:head.refreshed_at});
   }
   return reply(400,{error:'Unknown refresh action.'});
  }catch(e){return reply(400,{error:/trusted unit|outside the trusted|Invalid Nimbus|Duplicate Nimbus|Incomplete export|Too many rows|19 Nimbus/.test(e.message)?e.message:'The refresh could not be saved or verified. The previous saved dataset remains available.'});}
 }
 try{
  const s=await store(),head=await s.get('head:'+scope,{type:'json'});
  if(params.action==='status')return reply(200,{scope,canRefresh:scope==='school'||auth.canWrite,saved:head?{rows:head.rows,refreshed_at:head.refreshed_at,refreshed_by:head.refreshed_by,filename:head.filename,source_completed_at:head.source_completed_at||null}:null,legacyAvailable:scope==='school'});
  let f;try{f=filters(params);}catch(error){return reply(400,{error:error.message});}
  if(params.source==='legacy'){if(scope!=='school')return reply(403,{error:'The SoE-wide dataset is school-administrator-only.'});return reply(200,await legacySearch(f,query));}
  if(!head){if(scope==='school')return reply(200,await legacySearch(f,query));return reply(200,{source:'saved',total:0,pages:1,page:1,rows:[],labels:LABELS,excluded_terms:f.omissions,note:'No Nimbus export has been published for this unit yet.'});}
  if(head.scope!==scope)throw Error('Invalid saved scope.');
  if(head.storage===STORAGE){if(scope!=='school')throw Error('Invalid refresh scope.');return reply(200,await searchSnapshot({head,store:s,repository:repository(),filters:f,params,labels:LABELS}));}
  const saved=await loadSnapshot(scope,head,repository()),matches=saved.rows.filter(row=>{
   if(f.years.length&&!f.years.includes(String(row[1])))return false;const values=searchIndices.map(i=>String(row[i]||'').toLowerCase());return (!f.tokens.length||f.tokens[f.match==='any'?'some':'every'](t=>values.some(v=>v.includes(t.toLowerCase()))))&&!f.omissions.some(t=>values.some(v=>v.includes(t.toLowerCase())))&&f.fields.every(filter=>matchesField(row,filter));
  }),total=matches.length,pages=Math.max(1,Math.ceil(total/100)),page=Math.min(f.page,pages);
  if(f.sort!==null)matches.sort((a,b)=>compareRows(a,b,f.sort,f.direction));
  return reply(200,{source:'saved',total,pages,page,rows:matches.slice((page-1)*100,page*100),labels:LABELS,search_terms:f.tokens,excluded_terms:f.omissions,refreshed_at:head.refreshed_at,refreshed_by:head.refreshed_by});
 }catch{return reply(503,{error:'Saved Nimbus data could not be verified or searched. No other unit or SoE-wide dataset has been substituted.'});}
};}
export const handler=createNimbusDataHandler();
