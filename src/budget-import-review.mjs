// Read-only reconciliation. A difference is a review item, never a write instruction.
import {createHash} from 'node:crypto';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),get=(r,id)=>r?.[id]?.value??null;
const calculated=f=>Boolean(f.mode==='formula'||f.fieldType?.startsWith('formula')||f.properties?.formula||f.properties?.summaryFunction||f.properties?.lookupReferenceFieldId);
export async function readBudgetImportSnapshot(transport){
 const response=await transport.rest('fields?tableId=br8dehttq',{method:'GET'}),fields=Array.isArray(response)?response:response.fields;
 if(!Array.isArray(fields)||![2,3,5].every(id=>fields.some(f=>f.id===id)))throw Error('Budget review metadata is incomplete.');
 const rows=[];let expected;
 for(let page=0;page<40;page++){
  const r=await transport.rest('records/query',{body:{from:'br8dehttq',select:fields.map(f=>f.id),sortBy:[{fieldId:3,order:'ASC'}],options:{top:500,skip:rows.length}}});
  if(!Array.isArray(r.data)||!Number.isInteger(r.metadata?.totalRecords)||expected!==undefined&&expected!==r.metadata.totalRecords)throw Error('Budget records changed while loading.');
  expected=r.metadata.totalRecords;rows.push(...r.data);if(rows.length===expected)break;if(!r.data.length||rows.length>expected)throw Error('Incomplete budget review snapshot.');
 }
 if(rows.length!==expected||new Set(rows.map(r=>String(get(r,3)))).size!==rows.length)throw Error('Incomplete or duplicate budget review records.');
 return {table:'br8dehttq',at:new Date().toISOString(),fields,rows};
}
export function reviewBudgetImport(snapshot,proposals){
 if(!snapshot||!Array.isArray(snapshot.fields)||!Array.isArray(snapshot.rows)||!Array.isArray(proposals)||proposals.length>1000)throw Error('Provide a budget snapshot and up to 1,000 proposed rows.');
 const fields=new Map(snapshot.fields.map(f=>[f.label,f]));if(fields.size!==snapshot.fields.length)throw Error('Ambiguous budget field labels.');
 const sourceId=fields.get('Workbook Source Key')?.id,byId=new Map(),byKey=new Map();
 for(const row of snapshot.rows){const id=String(get(row,3));if(!/^\d+$/.test(id)||byId.has(id))throw Error('Duplicate or missing current record ID.');byId.set(id,row);const key=get(row,sourceId);if(key){if(byKey.has(key))throw Error('Duplicate workbook source keys need review.');byKey.set(key,row);}}
 const items=[],seen=new Set();
 for(const proposal of proposals){
  if(!proposal||!proposal.values||Array.isArray(proposal.values)||typeof proposal.values!=='object')throw Error('Each proposed row needs named field values.');
  const id=proposal.record_id===undefined?'':String(proposal.record_id),key=proposal.source_key??'';
  if(id&&!/^\d{1,12}$/.test(id)||typeof key!=='string'||key.length>250||!id&&!key)throw Error('Match each proposed row by record ID or workbook source key.');
  const a=id?byId.get(id):null,b=key?byKey.get(key):null;
  let issue=id&&!a?'Record ID no longer exists; do not create a replacement.':a&&b&&a!==b?'Record ID and workbook source key identify different records.':a&&key&&get(a,sourceId)!==key?'Workbook source key does not match the record.':null;
  const row=a||b,identity=row?'rid:'+get(row,3):id?'rid:'+id:'key:'+key;if(seen.has(identity))throw Error('Multiple proposed rows target the same record.');seen.add(identity);
  const changes=[];
  for(const [label,value]of Object.entries(proposal.values)){
   const f=fields.get(label);if(!f)throw Error('Unknown budget field: '+label);if(value!==null&&!['string','number','boolean'].includes(typeof value)||typeof value==='number'&&!Number.isFinite(value))throw Error('Unsupported proposed value for '+label);
   const before=get(row,f.id),readOnly=f.id<=5||calculated(f),protectedField=/Approved|Declined|Status of Initial Request/.test(label)||label==='Workbook Source Key'||label==='Workbook Source JSON';
   if(row&&!Object.hasOwn(row,String(f.id)))throw Error('Snapshot is missing a proposed field. Reload before review.');
   if(!same(before,value)){changes.push({field_id:f.id,field:label,current:before,proposed:value,requires_review:true,read_only:readOnly,protected:protectedField});if(readOnly)issue='A proposed change targets a system or calculated field.';}
  }
  items.push({record_id:row?String(get(row,3)):id||null,source_key:key||get(row,sourceId)||null,status:issue?'blocked':!row?'new-row-review':changes.length?'differences-review':'unchanged',issue,unit:get(row,fields.get('Department')?.id),year:get(row,fields.get('Budget Fiscal Year')?.id),record_last_modified_at:get(row,2),record_last_modified_by:get(row,5),changes});
 }
 const basis=JSON.stringify([snapshot.fields,snapshot.rows]),revision=createHash('sha256').update(basis).digest('hex');
 return {schema:1,table:'br8dehttq',snapshot_at:snapshot.at,snapshot_revision:revision,policy:'Preserve existing entries. Review every difference before any separately authorized edit; record-level last editor is not field authorship.',can_apply:false,automatic_updates:[],counts:Object.fromEntries(['unchanged','differences-review','new-row-review','blocked'].map(status=>[status,items.filter(i=>i.status===status).length])),items};
}
export function budgetImportReviewHtml(review){
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),show=v=>v===null?'(blank)':typeof v==='object'?JSON.stringify(v):String(v);
 return '<!doctype html><html lang="en"><meta charset="utf-8"><title>Budget import differences for review</title><style>body{font:16px system-ui;max-width:1200px;margin:2rem auto;padding:0 1rem;color:#20282e}h1{color:#750014}summary{cursor:pointer;font-weight:bold;padding:1rem;background:#f1f3f5}details{margin:1rem 0}table{border-collapse:collapse;width:100%}th,td{padding:.7rem;border-bottom:1px solid #ddd;text-align:left;vertical-align:top;white-space:pre-wrap;overflow-wrap:anywhere}th{background:#750014;color:white}p{line-height:1.5}.tag{font-weight:bold;color:#750014}</style><h1>Budget import differences for review</h1><p><strong>Existing QuickBase entries are preserved. This report cannot save changes.</strong></p><p>Figures checked '+esc(review.snapshot_at)+'. '+esc(JSON.stringify(review.counts))+'.</p><p>Every difference, including filling a blank, requires review. “Last editor” applies to the record and does not establish who wrote each field. A fresh comparison is required before an approved edit.</p>'+review.items.map(item=>'<details><summary>'+esc(item.unit||'New / unmatched row')+' · record '+esc(item.record_id||'new')+' · '+esc(item.status)+' · '+item.changes.length+' differences</summary>'+(item.issue?'<p class="tag">'+esc(item.issue)+'</p>':'')+'<p>Last editor: '+esc(show(item.record_last_modified_by))+' · '+esc(item.record_last_modified_at)+'</p><table><thead><tr><th>Field</th><th>Current QuickBase value</th><th>Proposed import value</th><th>Review</th></tr></thead><tbody>'+item.changes.map(c=>'<tr><td>'+esc(c.field)+'</td><td>'+esc(show(c.current))+'</td><td>'+esc(show(c.proposed))+'</td><td>'+(c.read_only?'Blocked: system/calculated field':c.protected?'Protected field: explicit review required':'Review required')+'</td></tr>').join('')+'</tbody></table></details>').join('')+'</html>';
}
