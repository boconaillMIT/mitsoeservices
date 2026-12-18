export const UNIT_LABELS={nse:'NSE',aeroastro:'AeroAstro',be:'BE',cee:'CEE',cheme:'ChemE',eecs:'EECS',dmse:'DMSE',meche:'MechE',imes:'IMES',idss:'IDSS'};
const aliases={'nuclear science and engineering':'NSE','nuclear science & engineering':'NSE','aeronautics and astronautics':'AeroAstro','aeronautics & astronautics':'AeroAstro','school of engineering':'SoE','mechanical engineering':'MechE','dept material science and engineering':'DMSE','materials science & engineering':'DMSE','electrical engineering & computer science':'EECS','chemical engineering':'ChemE','biological engineering':'BE','civil & environmental engineering':'CEE','plasma sciences & fusion center':'PSFC','stephen a. schwarzman college of computing':'SCC','research lab of electronics':'RLE'};
export const funderLabel=f=>aliases[String(f).trim().toLowerCase()]||String(f);
const cents=n=>Math.round(n*100);
const categoryLabel=c=>({'Base Salary Funding':'Base salary','Summer Salary Funding':'Summer salary','Graduate Student Support Funding':'Graduate student support','Post Doctoral Support Funding':'Postdoctoral support','Computer/Instrumentation/Lab Equipment Funding':'Equipment and instrumentation','Discretionary Funding':'Discretionary','Other Funding':'Other funding','Housing Support Funding':'Housing support','Materials, Services & Travel Funding':'Materials, services & travel','Space Renovations Funding':'Space renovations','NIFAL Funding':'NIFAL','Faculty Partners Funding':'Faculty partners'}[c]||c);
export function normalizePackages(data,unit){
 if(data.unit!==unit||!Array.isArray(data.packages))throw Error('Startup scope mismatch.');
 const local=UNIT_LABELS[unit]||unit;
 return data.packages.map(p=>{
  if(!p.units?.includes(unit))throw Error('Package membership mismatch.');
  const rows={},amounts=new Map([[local,0]]),base=[];
  for(const a of p.allocations){if(!Number.isFinite(a.amount)||a.amount<0)throw Error('Invalid allocation amount.');const category=categoryLabel(a.category),funder=funderLabel(a.funder),value=cents(a.amount);
   if(category==='Base salary'){base.push({funder,amount:value/100});continue;}
   if(!value)continue;(rows[category]??={})[funder]=(cents(rows[category][funder]||0)+value)/100;amounts.set(funder,(amounts.get(funder)||0)+value);
  }
  const rank=f=>f===local?0:f==='SoE'?1:2;
  const funders=Object.fromEntries([...amounts].sort(([a],[b])=>rank(a)-rank(b)||a.localeCompare(b)).map(([f,v])=>[f,v/100]));
  const rawStatus=p.status||'Not provided',inactive=/declined|rejected/i.test(rawStatus),proposed=/pending|draft|submitted|negotiat/i.test(rawStatus)&&!/accepted|processed/i.test(rawStatus);
  const status=inactive?(/rejected/i.test(rawStatus)?'Rejected':'Declined'):/signed/i.test(rawStatus)?'Signed offer':/processed/i.test(rawStatus)?'Processed':/accepted/i.test(rawStatus)?'Accepted':proposed?'Proposed':rawStatus;
  const name=p.name.includes(',')?p.name.split(',').slice(1).join(',').trim()+' '+p.name.split(',')[0].trim():p.name;
  return {changeFlag:p.changeFlag||null,id:p.key,name,department:p.units.map(u=>UNIT_LABELS[u]||u).join(' + '),status,rawStatus,proposed,inactive,note:p.units.length>1?'Joint appointment · '+(p.primaryUnit?UNIT_LABELS[p.primaryUnit]+' primary':'shared package'):rawStatus,local:funders[local]||0,total:[...amounts.values()].reduce((s,n)=>s+n,0)/100,funders,rows,base,source:p.sourceName||(p.sourceId?'Provost startup app':'Supplied startup workbook'),sourceDate:p.sourceDate||'Saved source snapshot',sourceNote:p.sourceNote||'',terms:p.terms||[],commitmentRecord:p.commitment||null,sourceId:p.sourceId||null,proposedStart:p.proposedStart||null};
 });
}
