// Report IDs, fields, filters and groupings verified against QuickBase's budget app.
// The default uses the same applyDecision result as Meetings Roll-up; source mode is explicitly separate.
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
export const SOURCE_LABELS={6:'Unit',7:'Original request',9:'Funding source',11:'Funding type',55:'SoE Dean TBA SWEB',8:'Request type',16:'Fiscal year',21:'Initial request status',28:'Requested base',29:'Requested non-base',30:'Total requested',31:'Provost base endorsed',32:'Provost non-base endorsed',33:'SoE non-base endorsed',34:'Total endorsed',35:'Initial decline',41:'Revised request',42:'Provost base approved',43:'Provost non-base approved',44:'SoE non-base approved',46:'SCC endorsed',49:'Department rank',50:'School rank',53:'Grouping',staff:'Unit / staff description',other:'Unit / other support'};
export const COLORS={soe:'#a31f34',provost:'#27658a',scc:'#775397',sweb:'#587153',requested:'#87949b',supported:'#31634d',declined:'#ac6c12'};
const TEXT=new Set([6,7,8,9,11,16,21,38,39,40,41,49,53,'staff','other']);
const value=(l,id,report)=>{
 if(id==='staff'||id==='other')return String(l.source[6]||'')+': '+String(l.source[id==='staff'?39:40]||'');
 if(id<0){if(id===-100)return [31,32,33,46].reduce((n,k)=>n+(Number(l.source[k])||0),0);return (report.id==='31'?[28,29]:report.provost?[31,32]:[33,31,32]).reduce((n,k)=>n+(Number(l.source[k])||0),0);}
 const v=l.source[id];return TEXT.has(id)?String(v??''):v===null||v===''||v===undefined?null:Number(v);
};
const has=v=>v!==null&&v!==undefined&&v!=='';
const round=n=>Math.round((n+Number.EPSILON)*100)/100;
export const sumValues=(rows,k)=>{const ns=rows.map(r=>r[k]).filter(Number.isFinite);return ns.length?round(ns.reduce((a,b)=>a+b,0)):null;};
const allTotals=lines=>({requested:sumValues(lines,'requested'),supported:sumValues(lines,'supported'),soe:sumValues(lines,'soe'),provost:sumValues(lines,'provost'),scc:sumValues(lines,'scc'),pending:lines.filter(l=>l.decision==='pending').length,declined:lines.filter(l=>l.decision==='decline').length});
const status=l=>l.decision==='support'?'Recommended support':l.decision==='decline'?'Recommended decline':'Pending';
function groupRows(lines,keys,fields){
 const groups=new Map();for(const l of lines){const labels=keys.map(k=>l[k]||'Unspecified'),key=JSON.stringify(labels);if(!groups.has(key))groups.set(key,{...Object.fromEntries(keys.map((k,i)=>[k,labels[i]])),members:[]});groups.get(key).members.push(l);}
 return [...groups.values()].map(g=>({...g,...Object.fromEntries(fields.map(k=>[k,sumValues(g.members,k)])),count:g.members.length,pending:g.members.filter(l=>l.decision==='pending').length}));
}
export function documentReportModel(data,reportId='31',{basis='latest',unit='',search='',decision=''}={}){
 const report=REPORTS.find(r=>r.id===String(reportId));if(!report)throw Error('Unknown budget document report.');if(!['latest','source'].includes(basis))throw Error('Invalid report basis.');
 const term=search.trim().toLowerCase(),lines=data.lines.filter(l=>(!unit||l.unit_key===unit)&&(!decision||l.decision===decision)&&(!term||[l.description,l.unit_label,l.category,l.document_category].join(' ').toLowerCase().includes(term)));
 let matching=lines.filter(l=>(!report.category||(basis==='source'?String(l.source[38]||''):l.document_category)===report.category));
 const uncategorized=report.category?lines.filter(l=>!['Teaching Support','Staffing','Other Financial Support'].includes(basis==='source'?String(l.source[38]||''):l.document_category)):[];
 if(basis==='source'){
  matching=matching.filter(l=>(!report.nonzero||value(l,-1,report)!==0)&&(!report.provost||has(l.source[31])||has(l.source[32]))&&(!report.soe||has(l.source[33]))&&(!report.ranked||String(l.source[50])!=='N/A'));
  if(report.review)matching.sort((a,b)=>[6,9,11].map(k=>String(a.source[k]??'').localeCompare(String(b.source[k]??''))).find(n=>n!==0)||Number(a.record_id)-Number(b.record_id));
  const ids=[...report.groups,...report.fields.filter(f=>!report.groups.includes(f))],columns=ids.map(id=>({key:String(id),label:id<0?(id===-100?'Total endorsed':report.id==='31'?'Total requested':'Total'):SOURCE_LABELS[id]||String(id),numeric:!TEXT.has(id)}));
  const raw=matching.map(l=>({record_id:l.record_id,unit_key:l.unit_key,description:l.description,...Object.fromEntries(ids.map(id=>[String(id),value(l,id,report)]))}));
  const rows=report.kind==='summary'?groupRows(raw,report.groups.map(String),report.fields.map(String)):raw;
  const exactRows=report.ranked?rows.sort((a,b)=>String(a[21]||'').localeCompare(String(b[21]||''))||String(a[53]||'').localeCompare(String(b[53]||''))||(a[50]??Infinity)-(b[50]??Infinity)):rows;
  return {report,basis,columns,rows:exactRows,totals:Object.fromEntries(columns.filter(c=>c.numeric).map(c=>[c.key,sumValues(rows,c.key)])),matching,lines,uncategorized,summary:allTotals(lines)};
 }
 matching=matching.filter(l=>(!report.nonzero||(l.supported??0)>0)&&(!report.provost||l.decision==='support'&&l.provost>0)&&(!report.soe||l.decision==='support'&&l.soe>0));
 const prepared=matching.map(l=>({...l,status:status(l),pending:l.decision==='pending'?1:0,declined_ask:l.decision==='decline'?l.requested:null,type:l.category||'Unspecified',staff:l.unit_label+': '+(String(l.source[39]||'').trim()||l.description),other:l.unit_label+': '+(String(l.source[40]||'').trim()||l.description)}));
 let columns,rows;
 const col=(key,label,numeric=false)=>({key,label,numeric}),funds=[col('soe','Planned SoE',true),col('provost','Planned Provost',true),col('scc','Planned SCC',true),col('supported','Recommended total',true)];
 if(report.id==='34'){
  columns=[col('unit_label','Unit'),col('description','Request'),col('recurring','Requested base',true),col('onetime','Requested non-base',true),col('requested','Total requested',true)];rows=prepared;
 }else if(report.kind==='table'){
  columns=[...(report.ranked?[col('rank_group','Ranking group'),col('rank','School rank',true),col('department_rank','Department rank')]:[]),col('unit_label','Unit'),...(report.review?[col('type','Request type')]:[]),col('description','Request'),...(report.review?[col('recurring','Requested base',true),col('onetime','Requested non-base',true)]:[]),col('requested','Requested',true),...funds,...(report.review?[col('declined_ask','Declined asks',true)]:[]),col('status','HQ decision')];
  rows=prepared.sort((a,b)=>report.ranked?String(a.rank_group||'').localeCompare(String(b.rank_group||''))||(a.rank??Infinity)-(b.rank??Infinity)||a.unit_label.localeCompare(b.unit_label):a.unit_label.localeCompare(b.unit_label));
 }else{
  const keys=report.id==='31'?['fiscal_year']:report.id==='28'?['staff']:report.id==='29'?['other']:report.id==='26'||report.id==='58'||report.office?['unit_label']:report.id==='22'||report.id==='56'?['unit_label','type']:['type'];
  const aggregate=prepared.map(l=>({...l,fiscal_year:data.cycle.toUpperCase()}));
  const amounts=report.id==='31'||report.id==='26'||report.id==='58'?['recurring','onetime','requested','soe','provost','scc','supported','declined_ask']:['soe','provost','scc','supported'];
  columns=[...keys.map(k=>col(k,{fiscal_year:'Fiscal year',unit_label:'Unit',type:'Request type',staff:'Unit / staff',other:'Unit / other support'}[k])),...amounts.filter(k=>!report.provost||k==='provost').filter(k=>!report.soe||k==='soe').map(k=>col(k,{recurring:'Requested base',onetime:'Requested non-base',requested:'Total requested',soe:'Planned SoE',provost:'Planned Provost',scc:'Planned SCC',supported:'Recommended total',declined_ask:'Declined asks'}[k],true)),col('pending','Pending asks',true)];
  rows=groupRows(aggregate,keys,amounts);
 }
 return {report,basis,columns,rows,totals:Object.fromEntries(columns.filter(c=>c.numeric).map(c=>[c.key,sumValues(rows,c.key)])),matching,lines,uncategorized,summary:allTotals(lines),unranked:report.ranked?matching.filter(l=>l.rank===null):[]};
}
export function sortedReportRows(model,key,direction='asc'){
 if(!model.columns.some(c=>c.key===key))return model.rows;
 const numeric=model.columns.find(c=>c.key===key).numeric,order=direction==='desc'?-1:1;
 return [...model.rows].sort((a,b)=>{const x=a[key],y=b[key];if(x===null||x===undefined||x==='')return y===null||y===undefined||y===''?0:1;if(y===null||y===undefined||y==='')return -1;return order*(numeric?x-y:String(x).localeCompare(String(y),undefined,{numeric:true}));});
}
export function documentReportCsv(model,rows=model.rows){
 const cell=v=>{if(v==null)return '';const s=String(v);return '"'+(/^[\s]*[=+@-]/.test(s)&&typeof v!=='number'?"'":'')+s.replace(/"/g,'""')+'"';};
 const title=model.report.label+' · '+(model.basis==='latest'?'Latest HQ meeting decisions':'Original QuickBase report fields');
 return '\ufeff'+[[title],model.columns.map(c=>c.label),...rows.map(r=>model.columns.map(c=>r[c.key])),['Total',...model.columns.slice(1).map(c=>c.numeric&&!['rank','50'].includes(c.key)?model.totals[c.key]:'')]].map(r=>r.map(cell).join(',')).join('\r\n');
}
