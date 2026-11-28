import {chargeYears} from './aeroastro-account-charges.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>v===null?'Not loaded':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(v);
const amounts=r=>`<dl class="account-charge-amounts"><div><dt>Salary</dt><dd>${money(r.salary)}</dd></div><div><dt>Tuition</dt><dd>${money(r.tuition)}</dd></div><div><dt>Total</dt><dd>${r.salary===null||r.tuition===null?'—':money(Math.round((r.salary+r.tuition)*100)/100)}</dd></div></dl>`;
export function personChargesButton(person,now=new Date()){
 if(!/^[-a-zA-Z0-9_:]{1,100}$/.test(person||''))return '';
 return `<details class="account-charges" data-person-charges="${esc(person)}"><summary>Charged accounts</summary><div class="account-charges-body"><label>Fiscal year<select data-person-charge-year>${chargeYears(now).map((y,i)=>`<option value="${y}">FY${y} · ${i?'Previous':'Current'} year</option>`).join('')}</select></label><div data-person-charge-content role="status"></div></div></details>`;
}
export function personChargesHtml(data){
 if(!data.available)return `<p>${esc(data.message||'Account charges by person have not been loaded for this fiscal year.')}</p>`;
 const month=p=>['Jul','Aug','Sep','Oct','Nov','Dec','Jan','Feb','Mar','Apr','May','Jun'][p-1];
 return `<p>FY${esc(data.fiscalYear)} · Verified AeroAstro accounts only. Net posted salary and tuition; benefits are excluded.</p>${!data.complete?`<p>Charge records are available for ${esc(data.loadedAccounts)} of ${esc(data.inventoryAccounts)} accounts. Totals include verified charges only; some salary or tuition details have not been loaded.</p>`:''}${data.accounts.length?data.accounts.map(a=>`<article class="account-charge-person"><strong>${esc(a.account)} · ${esc(a.name)}</strong><p>Posted through ${esc(a.asOf)}</p>${amounts(a)}<details><summary>Monthly charges</summary>${a.months.map(m=>`<div class="account-charge-month"><strong>${month(m.period)}</strong>${amounts(m)}</div>`).join('')}</details></article>`).join(''):`<p>${data.complete&&Object.values(data.totals).every(v=>v!==null)?'No salary or tuition charges to AeroAstro accounts for this fiscal year.':'No charges for this person in the account data loaded so far.'}</p>`}<div class="account-charge-total"><strong>${data.complete?'Total':'Total · verified charges'}</strong>${amounts(data.totals)}</div>`;
}
export function setupPersonCharges(root,{request=async(person,fy)=>{const r=await fetch('/units/aeroastro/finance/person-charges?'+new URLSearchParams({person,fy}),{cache:'no-store'});if(r.status===401)throw Error('Your MIT session has expired. Sign in again.');const data=await r.json();if(!r.ok)throw Error(data.error||'Charged accounts could not be loaded.');return data;}}={}){
 const pending=new WeakMap();
 async function load(panel){const fy=panel.querySelector('[data-person-charge-year]').value,person=panel.dataset.personCharges,content=panel.querySelector('[data-person-charge-content]'),token={};pending.set(panel,token);content.textContent='Loading charged accounts…';content.setAttribute('aria-busy','true');
  try{const data=await request(person,fy);if(pending.get(panel)!==token||!panel.isConnected)return;if(data.unit!=='aeroastro'||data.person!==person||data.fiscalYear!==Number(fy))throw Error('The charge source could not be verified.');content.innerHTML=personChargesHtml(data);}catch(e){if(pending.get(panel)!==token||!panel.isConnected)return;content.textContent=e.message+' ';const retry=document.createElement('button');retry.type='button';retry.textContent='Retry';retry.dataset.personChargeRetry='';content.append(retry);}finally{if(pending.get(panel)===token)content.removeAttribute('aria-busy');}
 }
 root.addEventListener('toggle',e=>{if(e.target.matches?.('[data-person-charges]')&&e.target.open&&!pending.has(e.target))load(e.target);},true);
 root.addEventListener('change',e=>{if(e.target.matches('[data-person-charge-year]'))load(e.target.closest('[data-person-charges]'));});
 root.addEventListener('click',e=>{if(e.target.closest('[data-person-charge-retry]'))load(e.target.closest('[data-person-charges]'));});
}
