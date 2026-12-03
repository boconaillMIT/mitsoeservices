export async function loadExpectedIncome(result,fetcher=fetch){
 const response=await fetcher('/.netlify/functions/report-account-links',{cache:'no-store',credentials:'same-origin'});if(!response.ok)throw Error('Expected income could not be loaded. Please reload before using projected balances.');const data=await response.json();
 if(data.fy!=='FY'+result.period.slice(0,4))throw Error('The report fiscal year changed. Reload.');const values=new Map(data.accounts.map(r=>[r.key,r.expected_income]));for(const row of result.rows)applyExpectedIncome(row,values.get(row.key));result.can_edit_expected_income=data.can_edit_expected_income===true;result.expected_income_fy=data.fy;
}
export function reportForPublication(result){
 const copy=structuredClone(result);for(const row of copy.rows){if(Object.hasOwn(row,'after_before_expected_income'))row.after=row.after_before_expected_income;for(const field of ['after_before_expected_income','expected_income','expected_income_entry'])delete row[field];}return copy;
}
export function applyExpectedIncome(row,entry){
 if(!Object.hasOwn(row,'after_before_expected_income'))row.after_before_expected_income=row.after;
 row.expected_income_entry=entry||null;row.expected_income=entry?.amount??'0.00';
 const base=row.after_before_expected_income;row.after=base===null||base===undefined?null:((Math.round(Number(base)*100)+Math.round(Number(row.expected_income)*100))/100).toFixed(2);
}
export function expectedIncomeCell(doc,row,money,{canEdit=false,fy='FY2027',onSaved=()=>{}}={}){
 const td=doc.createElement('td'),value=doc.createElement('span');value.textContent=row.expected_income===null?'Unavailable':money(row.expected_income??0);td.append(value);
 const entry=row.expected_income_entry;if(entry){const stamp=doc.createElement('small');stamp.textContent=entry.by+' · '+new Date(entry.at).toLocaleString();td.append(stamp);}
 if(!canEdit)return td;
 const edit=doc.createElement('button');edit.type='button';edit.className='expected-income-edit';edit.textContent='Edit';edit.setAttribute('aria-label','Edit expected income for '+row.key);td.append(edit);
 edit.addEventListener('click',()=>{
  const dialog=doc.createElement('dialog'),form=doc.createElement('form'),title=doc.createElement('h2'),help=doc.createElement('p'),amountLabel=doc.createElement('label'),amount=doc.createElement('input'),noteLabel=doc.createElement('label'),note=doc.createElement('textarea'),save=doc.createElement('button'),cancel=doc.createElement('button'),status=doc.createElement('p');
  dialog.className='expected-income-dialog';title.textContent='Expected additional income · '+row.key;help.textContent='Additional income expected before June 30, '+fy.slice(2)+'. This is added in full to the projected balance. Reduce it as the money arrives so it is not counted twice.';amountLabel.textContent='Expected additional income ($)';amount.type='number';amount.min='0';amount.max='1000000000000';amount.step='0.01';amount.required=true;amount.value=row.expected_income??'0';amountLabel.append(amount);noteLabel.textContent='Note (optional)';note.maxLength=2000;note.rows=3;note.value=entry?.note||'';noteLabel.append(note);save.type='submit';save.textContent='Save expected income';cancel.type='button';cancel.textContent='Cancel';status.setAttribute('role','status');form.append(title,help,amountLabel,noteLabel,save,cancel,status);dialog.append(form);doc.body.append(dialog);
  const close=()=>{dialog.close();dialog.remove();};cancel.addEventListener('click',close);dialog.addEventListener('cancel',()=>dialog.remove());
  form.addEventListener('submit',async event=>{event.preventDefault();if(!form.reportValidity())return;save.disabled=true;status.textContent='Saving…';try{const response=await fetch('/.netlify/functions/report-account-links',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'expected-income',fy,account:row.key,amount:amount.value,note:note.value,revision:entry?.revision||null})});const data=await response.json();if(!response.ok)throw Error(data.error||'Unable to save expected income.');applyExpectedIncome(row,data.entry);close();onSaved();}catch(error){status.textContent=error.message;save.disabled=false;}});
  dialog.showModal();amount.focus();amount.select();
 });return td;
}
