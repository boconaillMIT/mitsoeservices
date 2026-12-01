// Read-only flags: source values and saved HQ plans are never reconciled by writing.
const num=v=>v===null||v===undefined||v===''?null:Number.isFinite(Number(v))?Number(v):null;
const sum=vs=>vs.some(v=>v!==null)?vs.reduce((n,v)=>n+(v??0),0):null;
const differs=(a,b)=>a!==null&&b!==null&&Math.abs(a-b)>.005;
export function budgetReportReview(lines){
 const issues=[];for(const line of lines){const s=line.source||{},base=num(s[28]),non=num(s[29]),total=sum([base,non]),request=num(s[10]),local=sum([num(s[31]),num(s[32]),num(s[33]),num(s[46])]),declined=num(s[35]),add=(kind,message)=>issues.push({record_id:line.record_id,unit:line.unit_label,description:line.description,kind,message});
  if(differs(request,total))add('request-amount',`Request Amount is $${request.toLocaleString('en-US')}; base plus non-base requested is $${total.toLocaleString('en-US')}. The report retains its original QuickBase fields.`);
  if(local>0&&declined>0)add('funding-and-decline',`QuickBase contains $${local.toLocaleString('en-US')} in proposed funding and $${declined.toLocaleString('en-US')} in Declined. Both entries are preserved for review.`);
  if(line.has_hq_decision&&line.decision!=='pending'){
   const pairs=[['SoE',num(s[33]),num(line.soe)],['Provost',sum([num(s[31]),num(s[32])]),num(line.provost)],['SCC',num(s[46]),num(line.scc)]];
   const differences=pairs.filter(([,a,b])=>differs(a,b)).map(([name,a,b])=>`${name}: QuickBase $${a.toLocaleString('en-US')}, saved HQ $${b.toLocaleString('en-US')}`);
   if(differences.length)add('hq-comparison',differences.join('; ')+'. No values have been changed.');
  }
 }return issues;
}
