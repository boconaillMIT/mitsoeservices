const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>v===null?'Not loaded':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(v);
export function chargeAmounts(r,includeTuition=true){
 const salary=`<div><dt>Salary</dt><dd>${money(r.salary)}</dd></div>`;if(!includeTuition)return `<dl class="account-charge-amounts">${salary}</dl>`;
 return `<dl class="account-charge-amounts">${salary}<div><dt>Tuition</dt><dd>${money(r.tuition)}${r.tuition===0?' <span class="muted">(none charged)</span>':''}</dd></div><div><dt>Total</dt><dd>${r.salary===null||r.tuition===null?'—':money(Math.round((r.salary+r.tuition)*100)/100)}</dd></div></dl>`;
}
export const chargeYears=(now=new Date())=>{const current=now.getUTCFullYear()+(now.getUTCMonth()>=6?1:0);return [current,current-1];};
export function accountChargesButton(account,now=new Date()){
 if(!/^\d{7}$/.test(account))return '';
 return `<details class="account-charges" data-account-charges="${account}"><summary>People charged<span class="sr-only"> to account ${account}</span></summary><div class="account-charges-body"><label>Fiscal year<select data-charge-year>${chargeYears(now).map((y,i)=>`<option value="${y}">FY${y} · ${i?'Previous':'Current'} year</option>`).join('')}</select></label><div data-charge-content role="status"></div></div></details>`;
}
export function chargesHtml(data){
 if(!data.available)return `<p>${esc(data.message||'Person-level charges have not been loaded for this fiscal year.')}</p>`;
 const month=p=>p>12?'Closing adjustment · period '+p:['Jul','Aug','Sep','Oct','Nov','Dec','Jan','Feb','Mar','Apr','May','Jun'][p-1];
 const amounts=chargeAmounts;
 const showTuition=data.people.some(p=>p.isStudent!==false);
 const unloaded=['salary','tuition'].filter(k=>(showTuition||k==='salary')&&data.coverage[k].state==='not-loaded');
 return `<p>FY${esc(data.fiscalYear)} · Posted through ${esc(data.asOf)}. Net charges include corrections and transfers. Benefits are excluded.</p>${unloaded.length?`<p>${unloaded.map(k=>k==='salary'?'Salary':'Tuition').join(' and ')} charges have not been loaded; combined totals are unavailable.</p>`:''}${reconciliationHtml(data.coverage)}${data.people.length?data.people.map(p=>`<article class="account-charge-person"><strong>${esc(p.name)}</strong>${amounts(p,p.isStudent!==false)}<details><summary>Monthly charges</summary>${p.months.map(m=>`<div class="account-charge-month"><strong>${month(m.period)}</strong>${amounts(m,p.isStudent!==false)}</div>`).join('')}</details></article>`).join(''):`<p>${unloaded.length?'No people are listed in the loaded charge categories.':'No salary or tuition charges for this fiscal year.'}</p>`}<div class="account-charge-total"><strong>Total documented charges · loaded categories</strong>${amounts(data.totals,showTuition)}</div>`;
}
// Account-wide differences are informational and never allocated to an individual.
export function reconciliationHtml(coverage,{includeTuition=true}={}){
 const rows=['salary','tuition'].filter(k=>(includeTuition||k==='salary')&&coverage[k].state==='documented');if(!rows.length)return '';
 return `<details class="account-charge-reconciliation"><summary>Account reconciliation</summary><p>Individual charges below come from named payroll or tuition entries. Account-wide posting differences are shown separately and are not assigned to a person.</p>${rows.map(k=>{const c=coverage[k],r=c.reconciliation;return `<h4>${k==='salary'?'Salary':'Tuition'}</h4><dl class="account-charge-amounts"><div><dt>Documented people</dt><dd>${money(c.detailTotal)}</dd></div><div><dt>Posted ledger</dt><dd>${money(r.postedTotal)}</dd></div><div><dt>Difference · ledger less detail</dt><dd>${money(r.difference)}</dd></div></dl><details><summary>Differences by posting period and GL</summary>${r.items.map(i=>`<p>Period ${i.period} · GL ${esc(i.gl)}: detail ${money(i.detail)}, ledger ${money(i.posted)}, difference ${money(i.difference)}</p>`).join('')}</details>`;}).join('')}</details>`;
}
export function setupAccountCharges(root,{request=async(account,fy)=>{const r=await fetch('/units/aeroastro/finance/account-charges?'+new URLSearchParams({account,fy}),{cache:'no-store'});if(r.status===401)throw Error('Your MIT session has expired. Sign in again.');const data=await r.json();if(!r.ok)throw Error(data.error||'Person charges could not be loaded.');return data;}}={}){
 const pending=new WeakMap();
 async function load(panel){const select=panel.querySelector('[data-charge-year]'),content=panel.querySelector('[data-charge-content]'),fy=select.value,account=panel.dataset.accountCharges,token={};pending.set(panel,token);content.textContent='Loading people charged…';content.setAttribute('aria-busy','true');
  try{const data=await request(account,fy);if(pending.get(panel)!==token||!panel.isConnected)return;if(data.unit!=='aeroastro'||data.account!==account||data.fiscalYear!==Number(fy))throw Error('The charge source could not be verified.');content.innerHTML=chargesHtml(data);}catch(e){if(pending.get(panel)!==token||!panel.isConnected)return;content.textContent=e.message+' ';const retry=document.createElement('button');retry.type='button';retry.textContent='Retry';retry.dataset.chargeRetry='';content.append(retry);}finally{if(pending.get(panel)===token)content.removeAttribute('aria-busy');}
 }
 root.addEventListener('toggle',e=>{if(e.target.matches?.('[data-account-charges]')&&e.target.open&&!pending.has(e.target))load(e.target);},true);
 root.addEventListener('change',e=>{if(e.target.matches('[data-charge-year]'))load(e.target.closest('[data-account-charges]'));});
 root.addEventListener('click',e=>{if(e.target.closest('[data-charge-retry]'))load(e.target.closest('[data-account-charges]'));});
}
