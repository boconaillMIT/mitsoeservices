import {randomUUID} from 'node:crypto';import {snapshotVersion,validateStartupSnapshot} from './startup-snapshot.mjs';
const allocationMap=p=>{const result={};for(const a of p.allocations){const k=JSON.stringify([a.category,a.funder]);result[k]=(result[k]||0)+Math.round(a.amount*100);}return Object.fromEntries(Object.entries(result).filter(([,v])=>v).sort(([a],[b])=>a.localeCompare(b)));};
export function comparePackages(before,after){const changes=[];for(const field of ['name','status','department','proposedStart'])if((before[field]??null)!==(after[field]??null))changes.push({field,before:before[field]??null,after:after[field]??null});const a=allocationMap(before),b=allocationMap(after);for(const k of [...new Set([...Object.keys(a),...Object.keys(b)])].sort()){if((a[k]||0)===(b[k]||0))continue;const [category,funder]=JSON.parse(k);changes.push({field:'allocation',category,funder,before:(a[k]||0)/100,after:(b[k]||0)/100});}return changes;}
export function planStartupRefresh(current,source,{at,actor,runId}){
 validateStartupSnapshot(current,current.unit);if(source.complete!==true||!Array.isArray(source.packages))throw Error('Incomplete source capture; saved packages were retained.');
 validateStartupSnapshot({schema:1,unit:current.unit,checkedAt:at,packages:source.packages},current.unit);
 const prior=new Map(current.packages.filter(p=>p.sourceId).map(p=>[p.sourceId,p])),seen=new Set(),packages=[],changes=[];
 for(const incoming of source.packages){if(!incoming.sourceId||seen.has(incoming.sourceId))throw Error('Invalid or duplicate source request ID.');seen.add(incoming.sourceId);const before=prior.get(incoming.sourceId);
  if(!before){const next={...incoming,sourceDate:'Checked '+at,changeFlag:{kind:'new',at,runId}};packages.push(next);changes.push({key:next.key,name:next.name,kind:'new',fields:[]});continue;}
  const next={...before,...incoming,key:before.key,units:before.units,sourceDate:'Checked '+at};delete next.notReturnedAt;
  const fields=comparePackages(before,next);if(before.notReturnedAt)fields.push({field:'visibility',before:'Not returned by source',after:'Returned by source'});
  if(fields.length){next.changeFlag={kind:'updated',at,runId};changes.push({key:next.key,name:next.name,kind:'updated',fields});}packages.push(next);
 }
 for(const before of current.packages){if(!before.sourceId){packages.push(before);continue;}if(seen.has(before.sourceId))continue;const next={...before,notReturnedAt:before.notReturnedAt||at};if(!before.notReturnedAt){next.changeFlag={kind:'not-returned',at,runId};changes.push({key:next.key,name:next.name,kind:'not-returned',fields:[{field:'visibility',before:'Returned by source',after:'Not returned by source; saved package retained'}]});}packages.push(next);}
 const summary={new:changes.filter(c=>c.kind==='new').length,updated:changes.filter(c=>c.kind==='updated').length,notReturned:changes.filter(c=>c.kind==='not-returned').length};
 const entry={id:runId,at,actor,summary,changes},next={...current,checkedAt:at,coverage:source.coverage||current.coverage,packages,lastRefresh:entry,refreshHistory:[entry,...(current.refreshHistory||[])].slice(0,50),previousArchive:runId};
 validateStartupSnapshot(next,current.unit);return {next,entry,summary,changed:changes.length>0};
}
export async function refreshStartupView({unit,expectedVersion,actor,source,store,now=()=>new Date(),uuid=randomUUID}){
 const current=await store.read(unit);if(current.version!==expectedVersion||snapshotVersion(current.data)!==expectedVersion)throw Object.assign(Error('The startup view has changed. Reload before refreshing.'),{code:'CONFLICT'});
 const fresh=await source.read(unit,current.data),at=now().toISOString(),id='faculty-startups:'+unit+':history:'+uuid(),plan=planStartupRefresh(current.data,fresh,{at,actor,runId:id});
 const archive={schema:1,id,unit,at,actor,previousArchive:current.data.previousArchive||null,before:current.data,after:plan.next};await store.commit(unit,current,plan.next,archive);
 return {at,summary:plan.summary,changed:plan.changed};
}
