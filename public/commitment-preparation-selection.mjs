// Never pick an arbitrary payment when a commitment has several schedules.
export function preparationPayment(commitment,{paymentId=null,year=''}={}){
 const projected=commitment.payments.filter(p=>p.status==='Projected');
 if(paymentId!==null){const found=projected.find(p=>String(p.id)===String(paymentId));if(!found)throw Error('This payment is no longer scheduled.');return String(found.id);}
 const matches=projected.filter(p=>!year||p.year===Number(year));
 return matches.length===1?String(matches[0].id):'';
}
