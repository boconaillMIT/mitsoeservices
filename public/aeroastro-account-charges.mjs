const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>v===null?'Not loaded':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(v);
export const chargeYears=(now=new Date())=>{const current=now.getUTCFullYear()+(now.getUTCMonth()>=6?1:0);return [current,current-1];};
export function accountChargesButton(account,now=new Date()){
 if(!/^\d{7}$/.test(account))return '';
 return `<details class="account-charges" data-account-charges="${account}"><summary>People charged<span class="sr-only"> to account ${account}</span></summary><div class="account-charges-body"><label>Fiscal year<select data-charge-year>${chargeYears(now).map((y,i)=>`<option value="${y}">FY${y} · ${i?'Previous':'Current'} year</option>`).join('')}</select></label><div data-charge-content role="status"></div></div></details>`;
}
export function chargesHtml(data){
 if(!data.available)return `<p>${esc(data.message||'Person-level charges have not been loaded for this fiscal year.')}</p>`;
 const total=(a,b)=>a===null||b===null?'—':money(Math.round((a+b)*100)/100),month=p=>['Jul','Aug','Sep','Oct','Nov','Dec','Jan','Feb','Mar','Apr','May','Jun'][p-1];
 const amounts=r=>`<dl class="account-charge-amounts"><div><dt>Salary</dt><dd>${money(r.salary)}</dd></div><div><dt>Tuition</dt><dd>${money(r.tuition)}</dd></div><div><dt>Total</dt><dd>${total(r.salary,r.tuition)}</dd></div></dl>`;
 const unloaded=['salary','tuition'].filter(k=>data.coverage[k].state!=='verified');
 return `<p>FY${esc(data.fiscalYear)} · Posted through ${esc(data.asOf)}. Net charges include corrections and transfers. Benefits are excluded.</p>${unloaded.length?`<p>${unloaded.map(k=>k==='salary'?'Salary':'Tuition').join(' and ')} charges have not been loaded; combined totals are unavailable.</p>`:''}${data.people.length?data.people.map(p=>`<article class="account-charge-person"><strong>${esc(p.name)}</strong>${amounts(p)}<details><summary>Monthly charges</summary>${p.months.map(m=>`<div class="account-charge-month"><strong>${month(m.period)}</strong>${amounts(m)}</div>`).join('')}</details></article>`).join(''):`<p>${unloaded.length?'No people are listed in the loaded charge categories.':'No salary or tuition charges for this fiscal year.'}</p>`}<div class="account-charge-total"><strong>Account totals · loaded categories</strong>${amounts(data.totals)}</div>`;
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
