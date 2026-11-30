import {requestRevision} from '../public/budget-priority.mjs';
import {createQbTransport} from './budget-hq-qb.mjs';
// Only the fields needed by the thirteen budget-document reports. Never return source JSON or review notes.
export const DOCUMENT_FIELDS=[3,6,7,8,10,16,21,28,29,30,31,32,33,34,35,38,39,40,41,42,43,44,46,49,50,53,65];
export async function loadBudgetDocumentRecords(year,{transport=createQbTransport()}={}){
 if(!Number.isInteger(year)||year<2000||year>2099)throw Error('Invalid fiscal year.');
 const metadata=await transport.rest('fields?tableId=br8dehttq',{method:'GET'}),fields=Array.isArray(metadata)?metadata:metadata.fields;
 if(!Array.isArray(fields)||DOCUMENT_FIELDS.some(id=>!fields.some(f=>f.id===id)))throw Error('Budget document fields are unavailable.');
 const selected=fields.filter(f=>DOCUMENT_FIELDS.includes(f.id)),raw=[];let expected;
 for(let page=0;page<20;page++){
  const r=await transport.rest('records/query',{body:{from:'br8dehttq',select:DOCUMENT_FIELDS,where:`{16.EX.'${year}'}`,sortBy:[{fieldId:3,order:'ASC'}],options:{top:500,skip:raw.length}}});
  if(!Array.isArray(r.data)||!Number.isInteger(r.metadata?.totalRecords)||(expected!==undefined&&r.metadata.totalRecords!==expected))throw Error('Budget records changed while loading.');
  expected=r.metadata.totalRecords;raw.push(...r.data);if(raw.length===expected)break;if(!r.data.length||raw.length>expected)throw Error('Incomplete budget document records.');
 }
 if(raw.length!==expected||new Set(raw.map(r=>String(r[3]?.value))).size!==raw.length)throw Error('Incomplete or duplicate budget document records.');
 return {selected,raw};
}
export function budgetDocumentSnapshot({cycle,year,records,asks,decisions,applyDecision,unitInfo,generated_at}){
 const byId=new Map(records.raw.map(r=>[String(r[3]?.value),r]));
 const lines=asks.filter(a=>a.year===year).map(a=>{
  const r=byId.get(a.record_id);if(!r)throw Error('Budget document request is missing.');
  const source=Object.fromEntries(DOCUMENT_FIELDS.filter(id=>id!==65).map(id=>[id,r[id]?.value??null]));
  return {record_id:a.record_id,unit_key:a.unit_key,unit_label:unitInfo(a.unit_key,[a.unit]).label,description:a.revised||a.original||a.request||'Request',category:a.category,document_category:String(source[38]||'').trim(),rank:Number(source[50])>0?Number(source[50]):null,department_rank:String(source[49]??'').trim(),department_priority:requestRevision(a,a.unit_key,year)?.priority??null,requested:a.requested,recurring:a.recurring,onetime:a.onetime,source,...applyDecision(a,decisions[a.unit_key]?.[a.record_id])};
 });
 return {cycle,year,generated_at,lines,excluded_faculty_slots:records.raw.length-lines.length};
}
