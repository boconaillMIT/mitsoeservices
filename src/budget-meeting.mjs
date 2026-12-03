import {createHash} from 'node:crypto';
import {meetingModel} from '../public/budget-meeting-model.mjs';
export function budgetMeetingSnapshot({cycle,year,units,lines,generated_at,can_edit}){
 const data={cycle,year,units:units.map(u=>({key:u.key,label:u.label,name:u.name})),lines:lines.map(l=>({record_id:l.record_id,unit_key:l.unit_key,unit_label:l.unit_label,description:l.description,budget_sync_needed:Boolean(l.budget_sync_needed),qb_declined:l.qb_declined??null,priority:l.priority,requested:l.requested,qb_declined:l.qb_declined??null,soe:l.soe,provost:l.provost,scc:l.scc??null,scc_requested:l.request_funding?.scc??null,decision:l.decision,support_pct:l.support_pct,soe_pct:l.soe_pct,note:l.note,version:l.version,updated_by:l.updated_by,updated_at:l.updated_at})),generated_at,can_edit};
 for(let i=0;i<lines.length;i++)Object.assign(data.lines[i],{supported:lines[i].supported,scc_pct:lines[i].scc_pct??null,scc_amount:lines[i].scc_amount??null,decision_mode:lines[i].decision_mode||null,supported_amount:lines[i].supported_amount??null,soe_amount:lines[i].soe_amount??null,provost_amount:lines[i].provost_amount??null});
 data.lines.sort((a,b)=>a.unit_key.localeCompare(b.unit_key)||Number(a.record_id)-Number(b.record_id));
 data.revision=createHash('sha256').update(JSON.stringify([data.cycle,data.year,data.units,data.lines])).digest('hex');
 data.totals=meetingModel(data).totals;return data;
}
