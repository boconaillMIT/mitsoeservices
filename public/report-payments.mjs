import {reportRecordLink} from './report-links.mjs';

export function paymentGroups(row){
 return [
  {label:'Outstanding',status:'Projected',amount:row.projected,description:'Included in FY27 outstanding commitments.'},
  {label:'Paid',status:'Actual',amount:row.actual,description:'Already paid. Excluded from outstanding commitments and not deducted again.'}
 ].map(group=>({...group,details:(row.details||[]).filter(d=>d.status===group.status)}));
}

export function appendPaymentGroups(doc,container,row,money){
 for(const group of paymentGroups(row)){
  if(!group.details.length)continue;
  const details=doc.createElement('details'),summary=doc.createElement('summary'),note=doc.createElement('p'),list=doc.createElement('ul');
  summary.textContent=`${group.label}: ${money(group.amount)} · ${group.details.length} payment allocation${group.details.length===1?'':'s'}`;
  note.textContent=group.description;
  for(const d of group.details){
   const item=doc.createElement('li');
   item.append(reportRecordLink(doc,'payment',d.payment,`Payment ${d.payment}`),doc.createTextNode(` · ${d.commitment} · ${group.label} · ${money(d.amount)}`));list.append(item);
  }
  details.append(summary,note,list);container.append(details);
 }
}
