export function currentMitFiscalYear(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'numeric'}).formatToParts(now);
 const year=Number(parts.find(p=>p.type==='year').value),month=Number(parts.find(p=>p.type==='month').value);
 return year+(month>=7?1:0);
}
export const paymentSum=payments=>payments.some(p=>p.amount===null)?null:payments.reduce((n,p)=>n+Math.round(p.amount*100),0)/100;
export const mitPaymentForms=Object.freeze({jv:'https://atlas.mit.edu/atlas/Main.action?tab=home&sapSystemId=PS1&sub=group_jourvouch',btr:'https://adminappsts.mit.edu/vpfforms/BudgetTransactionRequest.jsp'});
export function paymentPreparation(commitment,paymentId=''){
 if(commitment.direction!=='Outgoing'||!['Active','Pending'].includes(commitment.status))throw Error('Choose an Active or Pending outgoing commitment to prepare a payment.');
 if(commitment.remaining!==null&&commitment.remaining<=0)throw Error('This commitment is already fully paid. Review it in QuickBase before preparing another payment.');
 const payment=paymentId?commitment.payments.find(p=>p.id===String(paymentId)):null;
 if(paymentId&&(!payment||payment.status!=='Projected'))throw Error('This payment is no longer Projected. Refresh and review its current status.');
 return {commitment_id:commitment.id,payment_id:payment?.id||'',title:commitment.title,department:commitment.department,recipient:commitment.recipient,amount:payment?.amount??null,year:payment?.year??null,from:payment?.from||[],to:payment?.to||[],to_splits:payment?.to_splits||[],source_url:payment?.source_url||commitment.source_url};
}
const selectedPayments=(row,year)=>row.payments.filter(p=>!year||p.year===Number(year));
export function remainingForYear(row,year=''){if(!year)return row.remaining;const payments=selectedPayments(row,year);if(payments.some(p=>!['Actual','Projected','Cancelled','closed during cleanup'].includes(p.status)))return null;return paymentSum(payments.filter(p=>p.status==='Projected'));}
export function filterCommitments(rows,filters={},sort={key:'title',direction:'asc'}){
 const q=String(filters.search||'').trim().toLocaleLowerCase(),recipient=String(filters.recipient||'').trim().toLocaleLowerCase();
 const status=filters.status??'not-closed';
 const found=rows.filter(r=>{
  if(status==='not-closed'&&/^closed\b/i.test(r.status))return false;
  if(q&&![r.id,r.title,r.recipient,r.department,r.category,...r.payments.flatMap(p=>[p.reference,p.description,...p.from.map(s=>s.account),...p.to])].some(v=>String(v??'').toLocaleLowerCase().includes(q)))return false;
  if(recipient&&!r.recipient.toLocaleLowerCase().includes(recipient))return false;
  if(filters.department&&r.department!==filters.department)return false;
  if(filters.start_year&&r.start_year!==Number(filters.start_year))return false;
  if(filters.payment_year&&!selectedPayments(r,filters.payment_year).length)return false;
  if(filters.payment_year&&filters.hide_paid_years===true){const payments=selectedPayments(r,filters.payment_year);if(payments.some(p=>p.status==='Actual')&&payments.every(p=>['Actual','Cancelled','closed during cleanup'].includes(p.status)))return false;}
  if(status==='open'&&!['Active','Pending'].includes(r.status))return false;
  if(status&&status!=='open'&&status!=='not-closed'&&r.status!==status)return false;
  if(filters.direction&&r.direction!==filters.direction)return false;
  const amount=filters.amount_basis==='remaining'?remainingForYear(r,filters.payment_year):r[filters.amount_basis||'total'];
  for(const key of ['min','max'])if(filters[key]!==''&&filters[key]!==undefined){const n=Number(filters[key]);if(!Number.isFinite(n)||amount===null||key==='min'&&amount<n||key==='max'&&amount>n)return false;}
  return true;
 }).map(r=>({...r,remaining_for_view:remainingForYear(r,filters.payment_year),scheduled:paymentSum(selectedPayments(r,filters.payment_year).filter(p=>p.status==='Projected'))}));
 const allowed=['title','recipient','department','start_year','total','paid','remaining','scheduled','status','direction'],key=allowed.includes(sort.key)?sort.key:'title',direction=sort.direction==='desc'?-1:1;
 return found.sort((a,b)=>{const x=key==='remaining'?a.remaining_for_view:a[key],y=key==='remaining'?b.remaining_for_view:b[key];if(x===null||y===null||x===''||y==='')return Number(x===null||x==='')-Number(y===null||y==='');const delta=typeof x==='number'?x-y:String(x).localeCompare(String(y),undefined,{numeric:true,sensitivity:'base'});return direction*delta||Number(a.id)-Number(b.id);});
}
export function commitmentSummary(rows,year=''){
 const valid=field=>rows.filter(r=>r[field]!==null),sum=field=>valid(field).reduce((n,r)=>n+Math.round(r[field]*100),0)/100;
 return {count:rows.length,total:sum('total'),paid:sum('paid'),remaining:year?paymentSum(rows.map(r=>({amount:remainingForYear(r,year)}))):sum('remaining'),missing:rows.filter(r=>r.total===null||r.paid===null).length,scheduled:paymentSum(rows.flatMap(r=>selectedPayments(r,year).filter(p=>p.status==='Projected')))};
}
export function processorCsv(rows,year=''){
 const safe=v=>{const s=String(v??'');return /^[=+@\-\t\r]/.test(s)?"'"+s:s;},cell=v=>'"'+String(v??'').replaceAll('"','""')+'"';
 return '\ufeff'+[['Commitment ID','Commitment','Commitment person','DLC','Start fiscal year','Direction','Status','Total committed (all years)','Paid Actual (all years)',year?'Remaining unpaid (FY'+year+')':'Remaining commitment (all years)','Scheduled Projected (selected payment FY)','Payment fiscal year'],...rows.map(r=>[r.id,safe(r.title),safe(r.recipient),safe(r.department),r.start_year,r.direction,safe(r.status),r.total,r.paid,remainingForYear(r,year),paymentSum(selectedPayments(r,year).filter(p=>p.status==='Projected')),year||'All'])].map(row=>row.map(cell).join(',')).join('\r\n');
}

export const paymentSourceSignature=p=>JSON.stringify([p.id,p.commitment_id,p.updated_at,p.year,p.status,p.amount,p.type,p.date,p.reference,p.from,p.to_splits]);
