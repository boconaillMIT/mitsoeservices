import {createQbTransport} from './budget-hq-qb.mjs';
import {SOURCE_FIELDS} from '../public/budget-source-fields.mjs';
const TABLE='br8dehttq',LABELS={description:'Revised Request Description',recurring:'Recurring (base) - DLC',onetime:'Non-recurring (non-base) - DLC',soe:'SoE Non-recurring (non-base) - SoE',provost_base:'Provost Recurring (base) - SoE',provost_non:'Provost Non-recurring (non-base) - SoE',scc:'SCC Non-recurring (non-base) - SoE request',requested:'Request Amount',original:'Original Request Description',year:'Budget Fiscal Year',department:'Department'};
const xml=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const version=text=>{const value=/<update_id>\s*([^<\s]+)\s*<\/update_id>/.exec(text)?.[1];if(!value||!/^[A-Za-z0-9_.-]{1,100}$/.test(value))throw Error('Source edit protection unavailable.');return value;};
export function validateSourceAsk(input){
 const value={};for(const [key,label,type] of SOURCE_FIELDS){const v=input?.[key];if(type==='text'){if(typeof v!=='string'||!v.trim()||v.length>2000)return {error:'Enter a request description of up to 2,000 characters.'};value[key]=v.trim();}else{if(v===null){value[key]=null;continue;}if(typeof v!=='number'||!Number.isSafeInteger(v)||v<0||v>1e12)return {error:label+': enter a non-negative whole dollar amount or leave blank.'};value[key]=v;}}
 if(value.recurring===null&&value.onetime===null)return {error:'Enter at least one base or non-base request amount.'};
 value.requested=(value.recurring??0)+(value.onetime??0);
 if((value.soe??0)+(value.provost_base??0)+(value.provost_non??0)+(value.scc??0)>value.requested)return {error:'The amounts asked of SoE, Provost and SCC exceed the total request.'};
 return {value};
}
export function createBudgetAskSourceStore({transport=createQbTransport()}={}){
 let ids;
 async function fields(){if(ids)return ids;const response=await transport.rest('fields?tableId='+TABLE,{method:'GET'}),list=Array.isArray(response)?response:response.fields;ids={};for(const [key,label]of Object.entries(LABELS)){const field=list.find(f=>f.label===label);if(!Number.isInteger(field?.id))throw Error('Request source field unavailable: '+label);ids[key]=field.id;}return ids;}
 async function read(id,{year,department}){
  if(!/^\d{1,12}$/.test(id))throw Error('Invalid request record.');const f=await fields();
  const before=version(await transport.native(TABLE,'API_GetRecordInfo',`<rid>${id}</rid>`));
  const response=await transport.rest('records/query',{body:{from:TABLE,select:[3,...Object.values(f)],where:`{3.EX.'${id}'}`,options:{top:1}}}),row=response.data?.[0];
  const after=version(await transport.native(TABLE,'API_GetRecordInfo',`<rid>${id}</rid>`));if(before!==after)return {conflict:true};
  if(!row||String(row['3']?.value)!==id)throw Error('Request source record unavailable.');
  const raw=Object.fromEntries(Object.entries(f).map(([k,fid])=>[k,row[String(fid)]?.value??null])),fy=/^(?:FY\s*)?(\d{2}|\d{4})$/i.exec(String(raw.year).trim()),sourceYear=fy?(fy[1].length===2?2000+Number(fy[1]):Number(fy[1])):null;
  if(sourceYear!==year||String(raw.department||'').trim()!==department)throw Error('Request source moved to another department or cycle. Reload the roll-up.');
  const values=Object.fromEntries(SOURCE_FIELDS.map(([k,,t])=>[k,t==='text'?String(raw.description||raw.original||''):raw[k]===null||raw[k]===''?null:Number(raw[k])]));
  return {version:after,values,requested:values.recurring===null&&values.onetime===null?(raw.requested===null?null:Number(raw.requested)):(values.recurring??0)+(values.onetime??0)};
 }
 return {read,async save(id,context,values,expected){const old=await read(id,context);if(old.conflict||old.version!==expected)return {conflict:true};const f=await fields();
  const changed=SOURCE_FIELDS.filter(([key])=>old.values[key]!==values[key]).map(([key,label])=>({key,label,before:old.values[key],after:values[key]}));
  if(!changed.length)return {unchanged:true,changes:[]};
  const body=`<rid>${id}</rid><update_id>${xml(expected)}</update_id>`+Object.entries(values).map(([k,v])=>`<field fid="${f[k]}">${xml(v)}</field>`).join('');
  try{await transport.native(TABLE,'API_EditRecord',body);}catch(e){if(e.qbCode==='31')return {conflict:true};throw e;}return {changes:changed};
 }};
}
