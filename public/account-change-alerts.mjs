import {displayDate} from './report-dates.mjs';
const cash=value=>value===null?'Unavailable':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(value));
export async function installAccountChangeAlerts(doc=document,win=window){
 const requested=new URLSearchParams(win.location.search).get('changes'),id=requested&&requested!=='1'?requested:null;
 const box=doc.createElement('section');box.className='card';box.id='account-change-alerts';
 const node=(tag,text)=>{const item=doc.createElement(tag);if(text!==undefined)item.textContent=String(text);return item;};
 try{const response=await fetch('/.netlify/functions/account-change-alerts'+(id?'?id='+encodeURIComponent(id):''),{credentials:'same-origin',cache:'no-store'});if(response.status===401||response.status===403)return;const data=await response.json();if(!response.ok)throw Error(data.error||'Change alerts are unavailable.');if(!data.enabled&&!data.record&&!requested)return;
  box.append(node('h2','Large account changes'));const rules=data.record?.rules||data.rules;
  if(rules)box.append(node('p','Flags changes in balances or commitments of '+cash(rules.absolute_dollars)+' or more, or at least '+rules.relative_percent+'% with a minimum '+cash(rules.relative_minimum_dollars)+' change. Compared with the previous successful refresh.'));
  const record=data.record;
  if(!record){box.append(node('p','Monitoring is enabled. The first comparison will appear after the next successful account refresh.'));}
  else{
   box.append(node('p',record.accounts.length+' accounts flagged · Previous refresh: '+displayDate(record.baseline_retrieved)+' · New refresh: '+displayDate(record.retrieved)));
   if(id)box.append(node('p','This is the saved change report for this refresh. The main account table below shows the latest published balances.'));
   if(record.commitment_selection_changed)box.append(node('p','The pending-commitment selection changed between these reports; this can affect commitment movements.'));
   box.append(node('p',record.compared_accounts+' existing accounts compared. '+record.new_accounts+' new accounts and '+record.unavailable_accounts+' accounts had unavailable comparison amounts; those amounts were not treated as zero.'));
   if(!record.accounts.length)box.append(node('p','No changes met these thresholds.'));
   else{const label=node('label','Filter flagged accounts'),input=node('input');input.type='search';input.id='account-alert-filter';label.htmlFor=input.id;const wrap=node('div');wrap.className='table-wrap';const table=node('table'),head=node('thead'),heading=node('tr'),body=node('tbody');for(const text of ['Account','Account name','Measure','Previous','New','Change','Change %'])heading.append(node('th',text));head.append(heading);table.append(head,body);wrap.append(table);
    const render=()=>{const term=input.value.trim().toLowerCase(),rows=[];for(const account of record.accounts.filter(a=>!term||[a.key,a.name].some(v=>String(v).toLowerCase().includes(term))))for(const metric of account.triggers){const movement=account.movements[metric],row=node('tr');for(const value of [account.key,account.name,movement.label,cash(movement.before),cash(movement.after),cash(movement.delta),movement.percent===null?'Not applicable':movement.percent.toFixed(2)+'%'])row.append(node('td',value));rows.push(row);}body.replaceChildren(...rows);};input.addEventListener('input',render);box.append(label,input,wrap);render();}
  }
 }catch(error){if(!requested)return;box.append(node('h2','Account change report'),node('p',error.message));}
 doc.getElementById('published-status')?.after(box);
}
if(typeof document!=='undefined')installAccountChangeAlerts();
