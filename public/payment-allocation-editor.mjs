export function amountCents(value){
 const text=String(value??'').trim().replace(/^\$\s*/,'');
 if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(text))return null;
 const cents=Math.round(Number(text.replaceAll(',',''))*100);
 return Number.isSafeInteger(cents)&&cents>0?cents:null;
}
const entered=r=>[r.account,r.amount,r.gl].some(v=>String(v??'').trim());
export function allocationTotal(rows){
 const used=rows.filter(entered);if(!used.length)return null;
 const values=used.map(r=>amountCents(r.amount));if(values.some(v=>v===null))return null;
 const total=values.reduce((a,b)=>a+b,0);return Number.isSafeInteger(total)?total/100:null;
}
export function validatedAllocations(rows,{side='Allocation',requireGl=false}={}){
 const used=rows.filter(entered);if(!used.length)throw Error(side+': enter at least one allocation.');
 if(used.length>3)throw Error(side+': use at most three allocations.');
 return used.map((r,i)=>{const name=`${side} allocation ${i+1}`,account=String(r.account||'').trim(),gl=String(r.gl||'').trim(),cents=amountCents(r.amount);
  if(!/^\d{7}$/.test(account))throw Error(name+': enter a seven-digit cost object.');
  if(cents===null)throw Error(name+': enter a positive amount with no more than two decimal places.');
  if(gl&&!/^\d{6}$/.test(gl)||requireGl&&!gl)throw Error(name+': enter a six-digit G/L.');
  return {account,amount:cents/100,...(gl?{gl}:{})};
 });
}
export function balancedAllocations(from,to,options={}){
 const source=validatedAllocations(from,{...options,side:'From'}),target=validatedAllocations(to,{...options,side:'To'});
 if(source.reduce((s,r)=>s+Math.round(r.amount*100),0)!==target.reduce((s,r)=>s+Math.round(r.amount*100),0))throw Error('From and To allocation totals must match.');
 return {from:source,to:target};
}
export function createAllocationEditor({doc=document,container,side,onChange=()=>{},onCommit=()=>{}}){
 const node=(tag,text)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
 const group=node('fieldset'),legend=node('legend',side+' allocations'),list=node('div'),add=node('button','Add '+side.toLowerCase()+' allocation'),total=node('p');group.className='cp-allocation-group';list.className='cp-allocation-list';add.type='button';add.className='cp-add-allocation';total.className='cp-allocation-total';group.append(legend,list,add,total);container.append(group);
 let controls=[];
 const raw=()=>controls.map(row=>Object.fromEntries(['account','amount','gl'].map(k=>[k,row[k].value])));
 function refresh(){controls.forEach((row,i)=>{for(const [key,label]of [['account','Cost object'],['amount','Amount $'],['gl','G/L']]){row[key].setAttribute('aria-label',`${side} ${label} ${i+1}`);}row.remove.setAttribute('aria-label',`Remove ${side.toLowerCase()} allocation ${i+1}`);});add.disabled=controls.length>=3;const amount=allocationTotal(raw());total.textContent=side+' total: '+(amount===null?'enter amounts':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(amount));}
 function append(value={}){const row=node('div');row.className='cp-allocation-row';const fields={};for(const [key,label]of [['account','Cost object'],['amount','Amount $'],['gl','G/L']]){const wrap=node('label',label),input=node('input');input.type='text';input.inputMode=key==='amount'?'decimal':'numeric';input.maxLength=key==='account'?7:key==='gl'?6:20;input.autocomplete='off';input.value=value[key]??'';wrap.append(input);row.append(wrap);fields[key]=input;input.addEventListener('input',()=>{refresh();onChange({field:key});});input.addEventListener('change',()=>onCommit({field:key}));}const remove=node('button','Remove');remove.type='button';row.append(remove);const control={...fields,remove};controls.push(control);remove.addEventListener('click',()=>{controls=controls.filter(c=>c!==control);row.remove();if(!controls.length)append();refresh();onChange({field:'rows'});});list.append(row);refresh();}
 add.addEventListener('click',()=>{if(controls.length<3){append();onChange({field:'rows'});}});
 return {rows:raw,roundBtrAmounts(){let changed=0;for(const row of controls){const cents=amountCents(row.amount.value);if(cents===null)continue;const whole=Math.floor((cents+50)/100);if(String(row.amount.value)!==String(whole)){row.amount.value=String(whole);changed++;}}refresh();return changed;},set(rows){controls=[];list.replaceChildren();for(const row of rows.length?rows:[{}])append(row);refresh();},setGls(recommended,previous){for(const row of controls)if(!row.gl.value.trim()||row.gl.value.trim()===previous)row.gl.value=recommended||'';refresh();},refresh};
}
