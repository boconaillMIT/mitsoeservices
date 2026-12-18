import {createQbTransport} from './budget-hq-qb.mjs';import {createSnapshotRepository,encryptionKey,seal,unseal,unsealCompressed} from './nimbus-store.mjs';import {snapshotVersion,validateStartupSnapshot} from './startup-snapshot.mjs';
const xml=s=>String(s).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
export function createStartupRefreshStore({transport=createQbTransport(),table=process.env.NIMBUS_SNAPSHOTS_TABLE,key=encryptionKey}={}){
 const checked=()=>{if(!/^b[a-z0-9]+$/.test(table||''))throw Error('Startup history storage is not configured.');};
 const snapshots=createSnapshotRepository({table,query:(p,b)=>transport.rest(p,{body:b}),key});
 return {async read(unit){checked();const id='faculty-startups:'+unit+':v1',r=await transport.rest('records/query',{body:{from:table,select:[3,6,7,8],where:`{6.EX.'${id}'}AND{7.EX.'${unit}'}`,options:{top:2}}});if(r.data?.length!==1||r.metadata?.totalRecords!==1)throw Error('Startup snapshot is missing or ambiguous.');const row=r.data[0],rid=row['3']?.value,cipher=row['8']?.value;if(row['6']?.value!==id||row['7']?.value!==unit||!Number.isSafeInteger(rid))throw Error('Snapshot scope mismatch.');
  const info=await transport.native(table,'API_GetRecordInfo',`<rid>${rid}</rid>`),updateId=/<update_id>\s*([^<\s]+)\s*<\/update_id>/i.exec(info)?.[1],fields=[...info.matchAll(/<field>([\s\S]*?)<\/field>/gi)],nativeCipher=fields.find(m=>/<fid>\s*8\s*<\/fid>/.test(m[1]))?.[1].match(/<value>([\s\S]*?)<\/value>/i)?.[1];
  if(!updateId||nativeCipher!==cipher)throw Object.assign(Error('The startup view changed while loading. Reload before refreshing.'),{code:'CONFLICT'});
  const data=validateStartupSnapshot(String(cipher).startsWith('gz1.')?unsealCompressed(cipher,key(),unit+':'+id):unseal(cipher,key(),unit+':'+id),unit);return {data,version:snapshotVersion(data),rid,updateId};
 },async commit(unit,expected,next,archive){checked();validateStartupSnapshot(next,unit);const id='faculty-startups:'+unit+':v1';
  // History is append-only. A failed conditional latest-write leaves an unreferenced archive,
  // never a false success or an overwrite of a concurrent refresh.
  await snapshots.put(unit,archive.id,archive);
  try{await transport.native(table,'API_EditRecord',`<rid>${expected.rid}</rid><update_id>${xml(expected.updateId)}</update_id><field fid="8">${xml(seal(next,key(),unit+':'+id))}</field>`);}catch(e){if(e.qbCode)throw Object.assign(Error('Another refresh or view update won. Reload and retry.'),{code:'CONFLICT'});throw e;}
  const verified=await snapshots.get(unit,id);if(snapshotVersion(verified)!==snapshotVersion(next))throw Object.assign(Error('A newer startup refresh is already available. Reload the view.'),{code:'CONFLICT'});
 }};
}
