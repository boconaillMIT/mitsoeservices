// Shared by the meeting page and Excel export. Amounts are saved HQ recommendations.
export const MEETING_COLUMNS=[['unit_label','Unit'],['description','Request'],['requested','Total requested'],['soe','Planned SoE'],['provost','Planned Provost'],['scc_requested','SCC requested'],['status','HQ decision'],['note_display','Notes']];
export const MONEY_COLUMNS=new Set(['requested','soe','provost','scc_requested']);
export const meetingNote=line=>line.note?(line.note+(line.updated_by&&Number.isFinite(Date.parse(line.updated_at))?'\n'+line.updated_by+'@mit.edu · '+new Date(line.updated_at).toLocaleString('en-US',{timeZone:'America/New_York'})+' Eastern':'')):'';
export const meetingStatus=line=>line.decision==='support'?(line.decision_mode==='amounts'?'Supported':`Support ${line.support_pct}%`):line.decision==='decline'?'Declined':'Pending';
const total=(lines,key)=>{const values=lines.map(l=>l[key]).filter(v=>typeof v==='number'&&Number.isFinite(v));return values.length?Math.round(values.reduce((a,b)=>a+b,0)*100)/100:null;};
export function meetingTotals(lines){return {requested:total(lines,'requested'),soe:total(lines,'soe'),provost:total(lines,'provost'),scc_requested:total(lines,'scc_requested'),lines:lines.length,pending:lines.filter(l=>l.decision==='pending').length,unpriced:lines.filter(l=>l.requested===null).length};}
export function meetingModel(data,{unit='',search='',decision=''}={}){
 const unitKeys=new Set(data.units.map(u=>u.key));if(unitKeys.size!==data.units.length)throw Error('Duplicate meeting unit');
 const seen=new Set();for(const l of data.lines){if(!unitKeys.has(l.unit_key))throw Error('Unmapped meeting request');if(!/^\d{1,12}$/.test(l.record_id)||seen.has(l.record_id))throw Error('Invalid meeting request identity');seen.add(l.record_id);for(const k of MONEY_COLUMNS)if(l[k]!==null&&(typeof l[k]!=='number'||!Number.isFinite(l[k])))throw Error('Invalid meeting amount');}
 const term=search.trim().toLocaleLowerCase(),lines=data.lines.filter(l=>(!unit||l.unit_key===unit)&&(!decision||l.decision===decision)&&(!term||[l.unit_label,l.description,l.note].join(' ').toLocaleLowerCase().includes(term)));
 const groups=data.units.map(u=>{const rows=lines.filter(l=>l.unit_key===u.key).map(l=>({...l,status:meetingStatus(l),note_display:meetingNote(l)})).sort((a,b)=>(a.priority??Infinity)-(b.priority??Infinity)||a.description.localeCompare(b.description)||Number(a.record_id)-Number(b.record_id));return {...u,lines:rows,totals:meetingTotals(rows)};}).filter(g=>g.lines.length);
 const out=[];for(const g of groups){out.push(...g.lines.map(l=>({...l,kind:'request'})),{kind:'subtotal',unit_label:g.label+' subtotal',description:'',...g.totals,status:g.totals.pending?g.totals.pending+' pending':'',note:'',unit_key:g.key});}out.push({kind:'grandtotal',unit_label:'Overall total',description:'',...meetingTotals(lines),status:lines.filter(l=>l.decision==='pending').length+' pending',note:''});
 return {groups,rows:out,totals:meetingTotals(lines)};
}
