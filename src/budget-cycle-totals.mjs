import {sumRequestFunding} from '../public/budget-model.mjs';
const round=n=>Math.round((n+Number.EPSILON)*100)/100;
const nonnegative=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:0;
// A source decline and an HQ decline describe the same ask, not two deductions.
export function declinedAmount(line){return round(Math.max(nonnegative(line.qb_declined),line.decision==='decline'?nonnegative(line.requested):0));}
export function cycleDeclineSummary(lines){
 const amounts=lines.map(line=>({line,declined:declinedAmount(line)})),values=lines.map(l=>l.requested).filter(Number.isFinite),gross=values.length?round(values.reduce((s,v)=>s+v,0)):null,amount=round(amounts.reduce((s,v)=>s+v.declined,0)),remaining=amounts.filter(({line,declined})=>!Number.isFinite(line.requested)||declined<line.requested||declined===0).map(v=>v.line);
 const partial=amounts.filter(({line,declined})=>declined>0&&(!Number.isFinite(line.requested)||declined!==line.requested));
 // Do not invent a funder split for a partial decline. Gross funder totals remain visible.
 const netFunding=partial.length?{dean:null,provost:null,scc:null,unassigned:null}:sumRequestFunding(remaining);
 if(!remaining.length&&!partial.length)for(const k of ['dean','provost','scc','unassigned'])netFunding[k]=0;
 return {amount,net_requested:!lines.length?0:gross===null?null:round(gross-amount),net_request_funding:netFunding,net_lines:remaining.length,net_pending:remaining.filter(l=>l.decision==='pending').length,partial_or_unpriced:partial.length,over_request:amounts.filter(({line,declined})=>Number.isFinite(line.requested)&&declined>line.requested).length};
}
