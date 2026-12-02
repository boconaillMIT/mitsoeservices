import {sumRequestFunding} from './budget-model.mjs';
const round=n=>Math.round((n+Number.EPSILON)*100)/100;
const nonnegative=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:0;
// Saved partial support declines the unsupported remainder; pending asks do not.
export function supportShortfall(line){
 if(line.decision!=='support'||!Number.isFinite(line.requested))return 0;
 const supported=Number.isFinite(line.supported)?line.supported:Number.isFinite(line.supported_amount)?line.supported_amount:Number.isFinite(line.support_pct)?Math.round(line.requested*line.support_pct/100):null;
 return supported===null?0:round(Math.max(0,line.requested-supported));
}
// Source and HQ declines describe the same ask, not separate deductions.
export function declinedAmount(line){return round(Math.max(nonnegative(line.qb_declined),line.decision==='decline'?nonnegative(line.requested):supportShortfall(line)));}
export function unresolvedDecline(line){const declined=declinedAmount(line);return declined>0&&(!Number.isFinite(line.requested)||declined!==line.requested)&&declined!==supportShortfall(line);}
export function cycleDeclineSummary(lines){
 const amounts=lines.map(line=>({line,declined:declinedAmount(line)})),values=lines.map(l=>l.requested).filter(Number.isFinite),gross=values.length?round(values.reduce((s,v)=>s+v,0)):null,amount=round(amounts.reduce((s,v)=>s+v.declined,0)),remaining=amounts.filter(({line,declined})=>!Number.isFinite(line.requested)||declined<line.requested||declined===0).map(v=>v.line);
 const partial=amounts.filter(({line,declined})=>declined>0&&(!Number.isFinite(line.requested)||declined!==line.requested));
 // Do not invent a funder split for a partial decline. Gross funder totals remain visible.
 const netFunding=partial.length?{dean:null,provost:null,scc:null,unassigned:null}:sumRequestFunding(remaining);
 if(!remaining.length&&!partial.length)for(const k of ['dean','provost','scc','unassigned'])netFunding[k]=0;
 return {amount,net_requested:!lines.length?0:gross===null?null:round(gross-amount),net_request_funding:netFunding,net_lines:remaining.length,net_pending:remaining.filter(l=>l.decision==='pending').length,partial_or_unpriced:partial.length,over_request:amounts.filter(({line,declined})=>Number.isFinite(line.requested)&&declined>line.requested).length};
}
