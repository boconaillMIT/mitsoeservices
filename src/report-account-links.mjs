import {qbRequest} from './nimbus-store.mjs';
// Link only accounts already present in the authorized report. Account numbers
// are distinct from QuickBase's internal record IDs.
export async function addReportAccountLinks(result,query=qbRequest){
 const wanted=new Set(result.rows.map(r=>r.key)),ids=new Map(),guidance=new Map(),ambiguous=new Set();let skip=0;
 while(true){
  const page=await query('records/query',{from:'br2xvsvpw',select:[3,7,11,20,21,22,28],sortBy:[{fieldId:3,order:'ASC'}],options:{top:1000,skip}});
  for(const r of page.data){const key=String(r['7']?.value??''),id=String(r['3']?.value??'');if(!wanted.has(key)||!/^[1-9]\d*$/.test(id))continue;if(ids.has(key))ambiguous.add(key);ids.set(key,id);guidance.set(key,{control:String(r['11']?.value||''),description:String(r['20']?.value||'').slice(0,30000),restriction:String(r['21']?.value||'').slice(0,30000),notes:String(r['22']?.value||'').slice(0,30000),closedMoved:r['28']?.value===true});}
  skip+=page.data.length;if(skip>=page.metadata.totalRecords)break;if(!page.data.length)throw Error('Incomplete QuickBase account catalogue');
 }
 return {...result,rows:result.rows.map(r=>({...r,account_record_id:ambiguous.has(r.key)?null:ids.get(r.key)||null,account_guidance:ambiguous.has(r.key)?null:guidance.get(r.key)||null}))};
}
