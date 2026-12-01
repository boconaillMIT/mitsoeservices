import {createHash} from 'node:crypto';
import {isFacultyHireSlot} from '../public/budget-model.mjs';
import {requestRevision} from '../public/budget-priority.mjs';
import {createQbTransport} from './budget-hq-qb.mjs';
// Only the fields needed by the budget preparation, budget-document and Budget Office reports. Never return source JSON or source review notes.
export const DOCUMENT_FIELDS=[2,3,5,6,7,8,9,10,11,16,21,28,29,30,31,32,33,34,35,38,39,40,41,42,43,44,46,49,50,53,55,65];
export async function loadBudgetDocumentRecords(year,{transport=createQbTransport()}={}){
 if(!Number.isInteger(year)||year<2000||year>2099)throw Error('Invalid fiscal year.');
 const metadata=await transport.rest('fields?tableId=br8dehttq',{method:'GET'}),fields=Array.isArray(metadata)?metadata:metadata.fields;
 if(!Array.isArray(fields)||DOCUMENT_FIELDS.some(id=>!fields.some(f=>f.id===id)))throw Error('Budget document fields are unavailable.');
 const selected=fields.filter(f=>DOCUMENT_FIELDS.includes(f.id));
 async function readYear(fiscalYear){const raw=[];let expected;
 for(let page=0;page<20;page++){
  const r=await transport.rest('records/query',{body:{from:'br8dehttq',select:DOCUMENT_FIELDS,where:`{16.EX.'${fiscalYear}'}`,sortBy:[{fieldId:3,order:'ASC'}],options:{top:500,skip:raw.length}}});
  if(!Array.isArray(r.data)||!Number.isInteger(r.metadata?.totalRecords)||(expected!==undefined&&r.metadata.totalRecords!==expected))throw Error('Budget records changed while loading.');
  expected=r.metadata.totalRecords;raw.push(...r.data);if(raw.length===expected)break;if(!r.data.length||raw.length>expected)throw Error('Incomplete budget document records.');
 }
 if(raw.length!==expected||new Set(raw.map(r=>String(r[3]?.value))).size!==raw.length)throw Error('Incomplete or duplicate budget document records.');
 return raw;
 }
 const [raw,history]=await Promise.all([readYear(year),readYear(year-1)]);return {selected,raw,history};
}
export function historicalReportPatterns(rows,unitKeyFor=v=>v){
 const categories=new Map(),groups=new Map();
 for(const r of rows||[]){const v=id=>r[id]?.value,category=String(v(38)||'').trim(),type=String(v(8)||'').trim(),department=unitKeyFor(String(v(6)||''));
  if(isFacultyHireSlot({category:type,description:String(v(41)||v(7)||'')}))continue;
  if(['Teaching Support','Staffing','Other Financial Support'].includes(category)&&type){if(!categories.has(type))categories.set(type,new Set());categories.get(type).add(category);}
  if(v(53)){if(!groups.has(department))groups.set(department,new Set());groups.get(department).add(String(v(53)));}
 }
 const unique=map=>Object.fromEntries([...map].filter(([,values])=>values.size===1).map(([key,values])=>[key,[...values][0]]));return {categories:unique(categories),groups:unique(groups)};
}
export function budgetDocumentSnapshot({cycle,year,records,asks,decisions,applyDecision,unitInfo,unitKeyFor,generated_at}){
 const patterns=historicalReportPatterns(records.history,unitKeyFor);
 const byId=new Map(records.raw.map(r=>[String(r[3]?.value),r]));
 const lines=asks.filter(a=>a.year===year).map(a=>{
  const r=byId.get(a.record_id);if(!r)throw Error('Budget document request is missing.');
  const source=Object.fromEntries(DOCUMENT_FIELDS.filter(id=>id!==65).map(id=>[id,r[id]?.value??null]));
  return {has_hq_decision:Boolean(decisions[a.unit_key]?.[a.record_id]),record_id:a.record_id,unit_key:a.unit_key,unit_label:unitInfo(a.unit_key,[a.unit]).label,description:a.revised||a.original||a.request||'Request',category:a.category,document_category:String(source[38]||patterns.categories[a.category]||'').trim(),category_inherited:!source[38]&&Boolean(patterns.categories[a.category]),rank_group:String(source[53]||patterns.groups[a.unit_key]||'Unassigned'),rank:Number(source[50])>0?Number(source[50]):null,department_rank:String(source[49]??'').trim(),department_priority:requestRevision(a,a.unit_key,year)?.priority??null,requested:a.requested,recurring:a.recurring,onetime:a.onetime,source,...applyDecision(a,decisions[a.unit_key]?.[a.record_id])};
 });
 const snapshot={cycle,year,generated_at,classification_year:year-1,lines,excluded_faculty_slots:records.raw.length-lines.length};snapshot.revision=createHash('sha256').update(JSON.stringify([snapshot.cycle,snapshot.year,snapshot.classification_year,snapshot.lines,snapshot.excluded_faculty_slots])).digest('hex');return snapshot;
}
