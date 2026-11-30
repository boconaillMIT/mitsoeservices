// Report IDs, fields, filters and groupings verified against QuickBase's budget app.
// Current QuickBase fields and the separate HQ recommendation overlay remain distinct.
export const REPORTS=[
 {id:'14',label:'Budget Cycle Review Decisions',section:'preparation',description:'Review each unit’s requests, recommended funding and HQ decisions',kind:'table',review:true,fields:[6,8,7,28,29,30,31,32,33,34,35],groups:[6]},
 {id:'prep-54',sourceId:'54',label:'Rank Order: Budget Cycle Request to Provost',section:'preparation',description:'Requests recommended to the Provost, with School and department priorities',kind:'table',ranked:true,provost:true,fields:[16,50,49,6,8,41,31,32,33,34,35,28,29,30],groups:[21,53]},
 {id:'31',label:'Requests & endorsed summary',description:'School-wide requests and recommended funding',kind:'summary',fields:[28,29,-1,31,32,33,46,35,-100],groups:[16]},
 {id:'34',label:'Table 1 · All DLC requests',description:'Requested base and non-base funding, by unit',kind:'table',fields:[6,41,28,29,30],groups:[6]},
 {id:'35',label:'Table 2 · Funding proposal',description:'Recommended support and funding offices, by request',kind:'table',fields:[6,41,31,32,33,35],groups:[6]},
 {id:'27',label:'Table 3 I · Teaching cost sharing',description:'Teaching support by type and funding office',kind:'summary',category:'Teaching Support',fields:[33,31,32,-1],groups:[8]},
 {id:'28',label:'Table 3 II · Staffing cost sharing',description:'Staffing by unit and staff description',kind:'summary',category:'Staffing',nonzero:true,fields:[33,31,32,-1],groups:['staff']},
 {id:'29',label:'Table 3 III · Other cost sharing',description:'Other financial support by unit and purpose',kind:'summary',category:'Other Financial Support',nonzero:true,fields:[33,31,32,-1],groups:['other']},
 {id:'54',ranked:true,label:'Table 4 · Rank order',description:'Requests recommended to the Provost, with School and department priorities',kind:'table',provost:true,fields:[16,50,49,6,8,41,31,32,33,34,35,28,29,30],groups:[21,53]},
 {id:'22',label:'Table 5 I · Provost teaching by unit',description:'Provost teaching support by unit and type',kind:'summary',category:'Teaching Support',provost:true,fields:[31,32,-1],groups:[6,8]},
 {id:'23',label:'Table 5 II · Provost teaching totals',description:'Provost teaching support by type',kind:'summary',category:'Teaching Support',provost:true,fields:[31,32],groups:[8]},
 {id:'56',label:'Table 5 III · SoE teaching by unit',description:'SoE teaching support by unit and type',kind:'summary',category:'Teaching Support',soe:true,fields:[33],groups:[6,8]},
 {id:'55',label:'Table 5 IV · SoE teaching totals',description:'SoE teaching support by type',kind:'summary',category:'Teaching Support',soe:true,fields:[33],groups:[8]},
 {id:'26',label:'D2 · Master list',description:'Requests and recommended funding by unit',kind:'summary',fields:[28,29,31,32,35,33],groups:[6]},
 {id:'58',label:'D2 · Requests & decisions',description:'Current requests and decisions by unit; historical source approvals in comparison mode',kind:'summary',fields:[28,29,42,43,44],groups:[6]},
 {id:'61',label:'Report for Budget Office - FY Prompt',section:'nimbus',description:'Funding by unit for the Budget Office submission slide',kind:'summary',office:true,fields:[55,42,43,44],groups:[6]}
];
export const REPORT_SECTIONS=[{key:'preparation',label:'Budget Preparation'},{key:'document',label:'For the SoE Budget Document'},{key:'nimbus',label:'Nimbus submission - Budget Office'}];
export const SOURCE_LABELS={"16":"Budget Fiscal Year","6":"Department","7":"Original Request Description","41":"Revised Request Description","8":"Request Nimbus category","9":"Funding source","53":"Grouping","46":"SCC Non-recurring (non-base) - SoE request","21":"Status of Initial Request","11":"Funding type","28":"Recurring (base) - DLC","31":"Provost Recurring (base) - SoE","42":"Provost Recurring (base) - Approved","29":"Non-recurring (non-base) - DLC","32":"Provost Non-recurring (non-base) - SoE","43":"Provost Non-recurring (non-base) - Approved","33":"SoE Non-recurring (non-base) - SoE","44":"SoE Non-recurring (non-base) - SoE_Approved","30":"Total GIB $ Request - DLC formula","49":"DLC Priority Rank","34":"Total GIB $ Request - SoE","50":"SoE Priority Rank","35":"Declined","55":"SoE Dean TBA SWEB","staff":"concatenate","other":"concatenate"};
export const COLORS={soe:'#a31f34',provost:'#27658a',scc:'#775397',requested:'#87949b',supported:'#31634d',declined:'#ac6c12'};
const TEXT=new Set([6,7,8,9,11,16,21,38,39,40,41,49,53,'staff','other']);
const has=v=>v!==null&&v!==undefined&&v!=='';
const number=v=>has(v)&&Number.isFinite(Number(v))?Number(v):null;
const round=n=>Math.round((n+Number.EPSILON)*100)/100;
export const sumValues=(rows,k)=>{const ns=rows.map(r=>r[k]).filter(Number.isFinite);return ns.length?round(ns.reduce((a,b)=>a+b,0)):null;};
const knownSum=values=>values.some(Number.isFinite)?round(values.reduce((n,v)=>n+(v??0),0)):null;
const allTotals=lines=>({requested:sumValues(lines,'requested'),supported:sumValues(lines,'supported'),soe:sumValues(lines,'soe'),provost:sumValues(lines,'provost'),scc:sumValues(lines,'scc'),pending:lines.filter(l=>l.decision==='pending').length,declined:lines.filter(l=>l.decision==='decline').length});
const sourceTotals=lines=>{const amounts=lines.map(l=>({requested:knownSum([number(l.source[28]),number(l.source[29])]),soe:number(l.source[33]),provost:knownSum([number(l.source[31]),number(l.source[32])]),scc:number(l.source[46]),supported:knownSum([number(l.source[31]),number(l.source[32]),number(l.source[33]),number(l.source[46])]),declined:number(l.source[35])}));return {requested:sumValues(amounts,'requested'),supported:sumValues(amounts,'supported'),soe:sumValues(amounts,'soe'),provost:sumValues(amounts,'provost'),scc:sumValues(amounts,'scc'),declined_amount:sumValues(amounts,'declined'),pending:lines.filter(l=>/pending/i.test(String(l.source[21]||''))).length,declined:amounts.filter(l=>l.declined>0).length};};
const status=l=>l.decision==='support'?'Recommended support':l.decision==='decline'?'Recommended decline':'Pending';
const label=(id,report)=>id===-100?'Total Endorsed':id===-1?report.id==='31'?'Total Request':'Total':SOURCE_LABELS[id]||String(id);
// A decision supplies a Provost total. Its base/non-base classification is known only
// for an ask containing one funding type. Mixed asks remain explicitly unallocated.
export function provostClassification(line){
 if(line.decision==='pending')return {base:null,nonbase:null,unallocated:null};
 if(line.decision==='decline'||line.provost===0)return {base:0,nonbase:0,unallocated:0};
 if((line.recurring??0)>0&&!(line.onetime>0))return {base:line.provost,nonbase:0,unallocated:0};
 if((line.onetime??0)>0&&!(line.recurring>0))return {base:0,nonbase:line.provost,unallocated:0};
 return {base:null,nonbase:null,unallocated:line.provost};
}
function value(line,id,report,basis){
 const source=line.source||{};
 if(id==='staff'||id==='other')return String(source[6]||'')+': '+String(source[id==='staff'?39:40]|| (basis==='latest'?line.description:'')||'');
 if(basis==='latest'){
  const split=provostClassification(line);
  const fields={6:source[6]||line.unit_label,7:source[7],8:line.category,16:source[16],21:status(line),28:line.recurring,29:line.onetime,30:line.requested,31:split.base,32:split.nonbase,33:line.soe,34:line.supported,35:line.decision==='pending'?null:line.decision==='decline'?line.requested:0,41:line.description,42:split.base,43:split.nonbase,44:line.soe,46:line.scc,49:line.department_rank||String(line.department_priority??''),50:line.rank,53:line.rank_group,55:number(source[55])};
  if(id===-100)return line.supported;
  if(id===-1)return report.id==='31'?line.requested:report.provost?line.provost:knownSum([line.soe,line.provost]);
  return TEXT.has(id)?String(fields[id]??''):fields[id]??null;
 }
 if(id===-100)return [31,32,33,46].reduce((n,k)=>n+(Number(source[k])||0),0);
 if(id===-1)return (report.id==='31'?[28,29]:report.provost?[31,32]:[33,31,32]).reduce((n,k)=>n+(Number(source[k])||0),0);
 return TEXT.has(id)?String(source[id]??''):number(source[id]);
}
const fundingFields=new Set([31,32,33,34,35,42,43,44,46,-100]);
export function reportTotals(rows,columns){return Object.fromEntries(columns.filter(c=>c.totalable).map(c=>[c.key,rows.some(r=>r.unresolved_fields?.includes(c.key))?null:sumValues(rows,c.key)]));}
function aggregateRows(rows,keys,columns){
 const groups=new Map();for(const row of rows){const values=keys.map(k=>row[k]||'Unspecified'),key=JSON.stringify(values);if(!groups.has(key))groups.set(key,{...Object.fromEntries(keys.map((k,i)=>[k,values[i]])),members:[]});groups.get(key).members.push(row);}
 return [...groups.values()].map(g=>({...g,...reportTotals(g.members,columns),unresolved_fields:[...new Set(g.members.flatMap(r=>r.unresolved_fields||[]))]}));
}
export function documentReportModel(data,reportId='31',{basis='latest',unit='',search='',decision=''}={}){
 const report=REPORTS.find(r=>r.id===String(reportId));if(!report)throw Error('Unknown budget document report.');if(!['latest','source'].includes(basis))throw Error('Invalid report basis.');
 const term=search.trim().toLowerCase(),lines=data.lines.filter(l=>(!unit||l.unit_key===unit)&&(!decision||l.decision===decision)&&(!term||[l.description,l.unit_label,l.category,l.document_category].join(' ').toLowerCase().includes(term)));
 let matching=lines.filter(l=>!report.category||(basis==='source'?String(l.source[38]||''):l.document_category)===report.category);
 const uncategorized=report.category?lines.filter(l=>!['Teaching Support','Staffing','Other Financial Support'].includes(basis==='source'?String(l.source[38]||''):l.document_category)):[];
 matching=matching.filter(l=>basis==='source'?(!report.nonzero||value(l,-1,report,basis)!==0)&&(!report.provost||has(l.source[31])||has(l.source[32]))&&(!report.soe||has(l.source[33]))&&(!report.ranked||String(l.source[50])!=='N/A'):
  (!report.nonzero||(value(l,-1,report,basis)??0)!==0)&&(!report.provost||l.decision==='support'&&l.provost>0)&&(!report.soe||l.decision==='support'&&l.soe>0));
 const ids=report.kind==='table'?report.fields:[...report.groups,...report.fields.filter(id=>!report.groups.includes(id))];
 const columns=ids.map(id=>({key:String(id),label:label(id,report),numeric:!TEXT.has(id),totalable:!TEXT.has(id)&&id!==50,qualifier:basis==='latest'&&fundingFields.has(id)?'HQ recommendation':basis==='latest'&&id===55?'QuickBase reference':''}));
 const allIds=[...new Set([...ids,...report.groups,9,11])];
 const raw=matching.map(l=>({record_id:l.record_id,unit_key:l.unit_key,description:l.description,decision:l.decision,...Object.fromEntries(allIds.map(id=>[String(id),value(l,id,report,basis)])),unresolved_fields:basis==='latest'&&provostClassification(l).unallocated>0?['31','32','42','43']:[],original_description_fallback:basis==='latest'&&!String(l.source[41]||'').trim()}));
 const sortIds=report.ranked?[21,53,50]:report.review?[6,9,11]:report.kind==='table'?[6]:report.groups;
 const compare=(a,b)=>{for(const id of sortIds){const x=a[id],y=b[id];if(id===50){const n=(x??Infinity)-(y??Infinity);if(n)return n;}else{const n=String(x??'').localeCompare(String(y??''),undefined,{numeric:true});if(n)return n;}}return Number(a.record_id)-Number(b.record_id);};
 raw.sort(compare);
 const rows=report.kind==='summary'?aggregateRows(raw,report.groups.map(String),columns):raw;
 const omittedScc=basis==='latest'&&!report.fields.includes(46)&&!report.fields.includes(34)&&!report.fields.includes(-100)?sumValues(matching,'scc'):null;
 return {report,basis,columns,rows,totals:reportTotals(rows,columns),matching,lines,uncategorized,summary:basis==='source'?sourceTotals(lines):allTotals(lines),groupColumns:report.kind==='table'?report.groups.map(id=>({key:String(id),label:SOURCE_LABELS[id]})):[],unranked:basis==='latest'&&report.ranked?matching.filter(l=>l.rank===null):[],unallocated:matching.filter(l=>basis==='latest'&&provostClassification(l).unallocated>0),omittedScc};
}
export function sortedReportRows(model,key,direction='asc'){
 if(!model.columns.some(c=>c.key===key))return model.rows;
 const numeric=model.columns.find(c=>c.key===key).numeric,order=direction==='desc'?-1:1;
 return [...model.rows].sort((a,b)=>{const x=a[key],y=b[key];if(x===null||x===undefined||x==='')return y===null||y===undefined||y===''?0:1;if(y===null||y===undefined||y==='')return -1;return order*(numeric?x-y:String(x).localeCompare(String(y),undefined,{numeric:true}));});
}
// Shared presentation rows keep HTML, print and CSV grouping/subtotals identical.
export function reportDisplayRows(model,rows=model.rows){
 if(!model.groupColumns.length)return rows.map(r=>({...r,kind:'data'}));
 const groups=new Map();for(const row of rows){const values=model.groupColumns.map(c=>row[c.key]||'Unspecified'),key=JSON.stringify(values);if(!groups.has(key))groups.set(key,{label:model.groupColumns.map((c,i)=>c.label+': '+values[i]).join(' · '),rows:[]});groups.get(key).rows.push(row);}
 return [...groups.values()].flatMap(g=>[{kind:'group',label:g.label},...g.rows.map(r=>({...r,kind:'data'})),{kind:'subtotal',label:g.label+' subtotal',...reportTotals(g.rows,model.columns)}]);
}
export function documentReportCsv(model,rows=model.rows){
 const cell=v=>{if(v==null)return '';const s=String(v);return '"'+(/^[\s]*[=+@-]/.test(s)&&typeof v!=='number'?"'":'')+s.replace(/"/g,'""')+'"';};
 const title=model.report.label+' · '+(model.basis==='latest'?'Latest HQ meeting recommendations; legacy QuickBase columns — not final approvals':'Current QuickBase report fields');
 const matrix=[[title],model.columns.map(c=>c.label),...reportDisplayRows(model,rows).map(r=>model.columns.map((c,i)=>r.kind==='group'||r.kind==='subtotal'?i===0?r.label:r.kind==='subtotal'&&c.totalable?r[c.key]:'':r[c.key])),model.columns.map((c,i)=>i===0?'Total':c.totalable?model.totals[c.key]:'')];
 return '\ufeff'+matrix.map(r=>r.map(cell).join(',')).join('\r\n');
}
