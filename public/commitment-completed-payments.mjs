// Merge saved confirmations with recorded payments; never create or modify a payment.
export function completedPayments(preparations,commitments){
 const rows=new Map();for(const r of preparations||[]){const id=String(r.result?.paymentId||'');if(r.status==='completed'&&/^[1-9]\d*$/.test(id))rows.set(id,r);}
 for(const c of commitments||[]){if(c.direction!=='Outgoing')continue;for(const p of c.payments||[]){const id=String(p.id||'');if(p.status!=='Actual'||!/^[1-9]\d*$/.test(id)||rows.has(id))continue;
 rows.set(id,{id:'payment:'+id,status:'completed',historyOnly:true,recorded_amount:p.amount,updated_at:p.updated_at||'',updated_by:'',created_by:'',title:c.title||'Commitment #'+c.id,department:c.department||'',completion:{reference:p.reference||'',date:p.date||''},preparation:{commitment_id:String(c.id),payment_id:id,method:p.type==='Journal Voucher'?'JV':p.type==='Budget Transfer'?'BTR':p.type||'Payment',year:p.year,date:p.date||'',reference:p.reference||'',explanation:p.description||c.title||'',from:(p.from||[]).map(r=>({...r,gl:r.gl||''})),to:(p.to_splits||[]).map(r=>({...r,gl:r.gl||''}))},result:{saved:true,paymentId:id}});
 }}return [...rows.values()];
}
export function preparationAmount(record){if(Object.hasOwn(record,'recorded_amount'))return record.recorded_amount;const rows=record.preparation?.from||[];return !rows.length||rows.some(r=>r.amount===null||r.amount===undefined||r.amount==='')?null:rows.reduce((n,r)=>n+Math.round(Number(r.amount)*100),0)/100;}
