import {setupReportWorkspace} from './report-workspace.mjs';
import {setupReportAccountNotes,accountNotesButton} from './report-account-notes.mjs';
import {setupSchoolSuggestions} from './school-account-suggestions.mjs';
import {appendPaymentGroups} from './report-payments.mjs';
import {expectedIncomeCell} from './report-expected-income.mjs';
import {comparisonAmount,balanceDelta,comparisonSummary,comparisonTotals} from './report-comparison.mjs';
import {installQuickRefresh} from './account-quick-refresh.mjs';
import {accountDateSummary} from './report-dates.mjs';
import {filterSortReport,installReportTable} from './report-table.mjs';
import {reportRecordLink,loadReportAccountLinks,reportFundingCell} from './report-links.mjs';
const $=id=>document.getElementById(id);
const money=v=>v===null?'Unavailable':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(v));
function el(tag,value){const n=document.createElement(tag);if(value!==undefined)n.textContent=value;return n;}
export function ensureComparisonLayout(doc=document){
 // Other site releases may still serve the original seven-column template.
 // Keep the comparison script compatible without replacing their backend changes.
 if(!doc.getElementById('published-comparison')){const note=doc.createElement('p');note.id='published-comparison';note.setAttribute('role','status');doc.getElementById('published-count').after(note);}
 const heading=doc.getElementById('published-rows').closest('table').tHead.rows[0];
 if(heading.cells.length===7){const before=heading.cells[3];for(const title of ['Prior-year balance','Balance delta']){const cell=doc.createElement('th');cell.textContent=title;heading.insertBefore(cell,before);}}
 if(heading.cells.length===9){const income=doc.createElement('th');income.textContent='FY27 income / funding (net)';heading.insertBefore(income,heading.cells[3]);}
 if(heading.cells.length===10){const th=doc.createElement('th');th.textContent='Expected additional income';heading.insertBefore(th,heading.cells[4]);}
 if(!doc.getElementById('published-funding-note')){const note=doc.createElement('p');note.id='published-funding-note';note.className='small';doc.getElementById('published-comparison').after(note);}
}
ensureComparisonLayout();
installQuickRefresh();
let result,workspace,matching=[],page=1;
const schoolSuggestions=setupSchoolSuggestions({getResult:()=>result,getView:()=>$('published-view').value,onAccount:key=>accountNotes.open(key)});
const accountNotes=setupReportAccountNotes({getResult:()=>result,onOpen:()=>workspace?.show('notes',{focus:false}),onChanged:()=>{schoolSuggestions?.invalidate();render();}});
const tableState=installReportTable($('published-rows').closest('table'),()=>{page=1;if(result)render();});
workspace=setupReportWorkspace({getResult:()=>result,openNotes:key=>accountNotes.open(key),money,onIncomeSaved:render});
function render(){
 const view=$('published-view').value,q=$('published-search').value.trim().toLowerCase(),selection=$('published-selection').value.split(/\n/).map(s=>s.trim().toLowerCase()).filter(Boolean);
 const base=result.rows.filter(r=>view!=='deans'||r.deans_discretionary);
 matching=filterSortReport(base.filter(r=>(!q||[r.key,r.name,r.category].some(v=>v.toLowerCase().includes(q)))&&(!selection.length||selection.some(s=>s===r.key.toLowerCase()||s===r.name.toLowerCase()))),tableState);
 const missing=selection.filter(s=>!base.some(r=>s===r.key.toLowerCase()||s===r.name.toLowerCase()));$('selection-status').textContent=missing.length?'No match in this view: '+missing.join(', '):'';
 const pages=Math.max(1,Math.ceil(matching.length/100));page=Math.min(page,pages);
 $('published-title').textContent=view==='deans'?'Dean’s discretionary accounts':'All SoE-controlled accounts';
 $('published-count').textContent=matching.length+' matching accounts · Balance period '+result.period+' · '+(result.include_pending?'Active + Pending':'Active')+' outgoing commitments';
 $('published-comparison').textContent=comparisonSummary(result);if(result.expected_income_unavailable)$('published-status').textContent='Expected-income projections could not be loaded. Reload to see projected balances.';$('published-funding-note').textContent='Income / funding = revenue + net transfers + budget allocations, excluding carryforward and draft transfers. Negative means net funding out. Recorded income is already reflected in balances. Expected additional income is separate and is added in full to After projections; reduce it as funding arrives to avoid counting it twice.'+(result.funding_as_of?' Income refreshed '+new Date(result.funding_as_of).toLocaleString()+'.':'');
 const rows=matching.slice((page-1)*100,page*100).map(r=>{const tr=el('tr'),name=el('td',r.name),account=el('td');account.append(reportRecordLink(document,'account',r.account_record_id,r.key));name.append(el('small',r.category));tr.append(account,name);tr.append(el('td',money(r.balance)),reportFundingCell(document,r,money),expectedIncomeCell(document,r,money,{canEdit:result.can_edit_expected_income,fy:result.expected_income_fy,onSaved:render}));for(const value of [comparisonAmount(r),balanceDelta(r),r.projected,r.estimate,r.after])tr.append(el('td',money(value)));const review=el('td',r.issues.join('; '));review.append(accountNotesButton(document,r,accountNotes));appendPaymentGroups(document,review,r,money);tr.append(review);return tr;});$('published-rows').replaceChildren(...rows);
 const available=matching.filter(r=>r.after!==null),footer=el('tr'),label=el('th',(available.length===matching.length?'TOTAL':'SUBTOTAL')+' · '+available.length+' accounts');label.colSpan=2;footer.append(label);const comparison=comparisonTotals(matching),funded=matching.filter(r=>r.funding),incomeTotal=funded.length?funded.reduce((n,r)=>n+Math.round(Number(r.funding.total)*100),0)/100:null;const currentTotal=available.reduce((n,r)=>n+Math.round(Number(r.balance)*100),0)/100;for(const value of [currentTotal,incomeTotal,matching.reduce((n,r)=>n+Math.round(Number(r.expected_income||0)*100),0)/100,comparison.prior,comparison.delta,...['projected','estimate','after'].map(key=>available.reduce((n,r)=>n+Math.round(Number(r[key])*100),0)/100)])footer.append(el('td',money(value)));footer.append(el('td',(available.length===matching.length?'':'Excludes '+(matching.length-available.length)+' accounts with unavailable projections. ')+'Income available for '+funded.length+' of '+matching.length+' accounts. Prior-year totals: '+comparison.count+' of '+comparison.total+' accounts with both balances.'));$('published-totals').replaceChildren(footer);
 $('published-page').textContent='Page '+page+' of '+pages;$('published-prev').disabled=page===1;$('published-next').disabled=page===pages;document.querySelector('main h1').textContent=$('published-title').textContent;workspace?.update(matching.length);
}
for(const id of ['published-view','published-search','published-selection'])$(id).addEventListener('input',()=>{if(id==='published-view')schoolSuggestions?.invalidate();page=1;if(result)render();});
$('published-prev').onclick=()=>{page--;render();};$('published-next').onclick=()=>{page++;render();};
$('published-export').onclick=()=>{const cell=v=>'"'+String(v??'').replaceAll('"','""')+'"',safe=v=>/^[=+@-]/.test(v)?"'"+v:v;const csv=[['Cost object','Name','Category','Balance at refresh','FY27 income / funding (net)','Expected additional income','Prior-year balance','Balance delta','FY27 outstanding commitments','FY27 estimate','After projections','Review','Balance period','Retrieved','Prior-year period'],...matching.map(r=>[r.key,safe(r.name),safe(r.category),r.balance,r.funding?.total??null,r.expected_income??null,comparisonAmount(r),balanceDelta(r),r.projected,r.estimate,r.after,safe(r.issues.join('; ')),result.period,result.retrieved,result.comparison?.period||''])].map(row=>row.map(cell).join(',')).join('\r\n');const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'})),a=el('a');a.href=url;a.download='FY27-published-accounts.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
try{const response=await fetch('/.netlify/functions/published-report',{cache:'no-store',credentials:'same-origin'});if(!response.ok)throw Error(response.status===404?'No report has been published yet. Ask a school administrator to refresh and publish.':'Published accounts are unavailable. Check your sign-in or try again later.');const data=await response.json();result=data.result;try{await loadReportAccountLinks(result);}catch{result.expected_income_unavailable=true;for(const row of result.rows){row.expected_income=null;row.after=null;}}$('published-view').value=new URLSearchParams(location.search).get('view')==='deans'?'deans':'all';$('published-status').textContent=accountDateSummary(data);$('published-flags').replaceChildren(...result.issues.map(v=>el('li',v)));render();$('published-content').hidden=false;}catch(e){$('published-status').textContent=e.message;}

