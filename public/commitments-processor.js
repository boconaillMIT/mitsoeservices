import {setupPreparationsWorkspace} from './commitment-preparations-ui.mjs';
import {preparationPayment} from './commitment-preparation-selection.mjs';
import {setupPaymentWorkflow} from './commitment-payment-ui.mjs';
import {currentMitFiscalYear,filterCommitments,commitmentSummary,paymentSum,processorCsv,paymentPreparation,mitPaymentForms} from './commitments-processor-model.mjs';
import {setupCommitmentSuggestions,proposedSource} from './commitment-account-suggestions.mjs';
const $=id=>document.getElementById(id),el=(tag,value)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=value;return n;};
const money=v=>v===null?'Not entered':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(v);
let paymentYearInitialized=false,data=null,matching=[],page=1,generation=0,sort={key:'total',direction:'desc'},preparing=null,selectedSource=null,suggestions=null,paymentWorkflow=null,requestedMethod=null,workspace=null;
const ids={search:'cp-search',recipient:'cp-recipient',department:'cp-department',payment_year:'cp-payment-year',start_year:'cp-start-year',status:'cp-source-status',direction:'cp-direction',amount_basis:'cp-amount-basis',min:'cp-min',max:'cp-max'};
// Temporary opening filter requested by Brian; Clear filters still shows other commitments.
$('cp-search').value='TMP122226';
$('cp-source-status').append(new Option('Not closed (default)','not-closed'));$('cp-source-status').value='not-closed';
const hidePaidYears=el('input');hidePaidYears.id='cp-hide-paid-years';hidePaidYears.type='checkbox';hidePaidYears.checked=true;hidePaidYears.title='Hide commitments already paid for the selected fiscal year. Uncheck to include their payment history.';const hidePaidLabel=el('label');hidePaidLabel.className='cp-attestation';hidePaidLabel.append(hidePaidYears,document.createTextNode('Hide fully paid years'));$('cp-payment-year').parentElement.after(hidePaidLabel);
const filters=()=>({...Object.fromEntries(Object.entries(ids).map(([key,id])=>[key,$(id).value])),hide_paid_years:hidePaidYears.checked});
function link(text,url){const a=el('a',text);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;}
function fieldCell(text,numeric=false){const td=el('td',text);if(numeric)td.className='cp-money';return td;}
function paymentDetails(commitment,year){
 const td=el('td'),details=el('details'),selected=commitment.payments.filter(p=>!year||p.year===Number(year));
 details.append(el('summary',`${selected.length} payment record${selected.length===1?'':'s'}`));
 for(const [status,title] of [['Projected','Outstanding / scheduled'],['Actual','Paid'],['Cancelled','Cancelled'],['closed during cleanup','Closed during cleanup']]){
  const payments=selected.filter(p=>p.status===status);if(!payments.length)continue;
  details.append(el('h3',`${title}: ${money(paymentSum(payments))}`));
  if(status==='Actual')details.append(el('p','Already paid. Not included in scheduled Projected amounts.'));
  const ul=el('ul');for(const p of payments){const li=el('li');li.append(link(`Payment ${p.id}`,p.source_url),el('span',` · ${p.year?'FY'+String(p.year).slice(-2):p.year_label||'No FY'} · ${money(p.amount)} · ${p.type||'No payment type'}`));if(p.date)li.append(el('small','Payment date: '+p.date));if(p.reference)li.append(el('small','Document: '+p.reference));if(p.from.length)li.append(el('small','From: '+p.from.map(s=>`${s.account||'Unassigned'} (${money(s.amount)})`).join('; ')));if(p.to.length)li.append(el('small','To: '+p.to.join(', ')));if(status==='Projected'&&commitment.direction==='Outgoing'&&['Active','Pending'].includes(commitment.status)&&(commitment.remaining===null||commitment.remaining>0)){const actions=el('div');actions.className='cp-prepare-actions';for(const method of ['BTR','JV']){const b=el('button','Prepare '+method);b.type='button';b.setAttribute('aria-label','Prepare '+method+' for payment '+p.id);b.addEventListener('click',()=>prepare(commitment.id,{method,paymentId:p.id}));actions.append(b);}li.append(actions);}ul.append(li);}details.append(ul);
 }
 const unknown=selected.filter(p=>!['Projected','Actual','Cancelled','closed during cleanup'].includes(p.status));
 if(unknown.length)details.append(el('p',`${unknown.length} payment record(s) have another status; open the QuickBase commitment to review them.`));
 if(!selected.length)details.append(el('p','No payment schedule for this selection.'));
 td.append(details);if(commitment.direction==='Outgoing'&&['Active','Pending'].includes(commitment.status)&&(commitment.remaining===null||commitment.remaining>0)){const actions=el('div');actions.className='cp-prepare-actions';for(const method of ['BTR','JV']){const button=el('button','Prepare '+method);button.type='button';button.setAttribute('aria-label','Prepare '+method+' for '+(commitment.title||'commitment '+commitment.id));button.addEventListener('click',()=>prepare(commitment.id,{method}));actions.append(button);}td.append(actions);}return td;
}
function render(){
 if(!data)return;const f=filters();hidePaidYears.disabled=!f.payment_year;matching=filterCommitments(data.commitments,f,sort);document.querySelector('[data-sort="remaining"]').textContent=f.payment_year?'Remaining · FY'+f.payment_year.slice(-2):'Remaining · all years';const count=Math.max(1,Math.ceil(matching.length/50));page=Math.min(page,count);
 $('cp-results-title').textContent=`${matching.length} matching commitments`;
 const sections=['Outgoing','Incoming',''];$('cp-summary').replaceChildren(...sections.flatMap(direction=>{
  const rows=matching.filter(r=>direction?r.direction===direction:!['Outgoing','Incoming'].includes(r.direction));if(!rows.length)return [];
  const s=commitmentSummary(rows,f.payment_year),card=el('section');card.className='card';card.append(el('h3',direction||'Direction not entered'),el('strong',`${s.count} commitments`));const dl=el('dl');
  for(const [label,amount] of [['Total committed · all years',s.total],['Paid · Actual, all years',s.paid],['Remaining · '+(f.payment_year?'FY'+f.payment_year.slice(-2):'all years'),s.remaining],['Scheduled · '+(f.payment_year?'FY'+f.payment_year.slice(-2):'all years'),s.scheduled]]){const metric=el('div');metric.className='cp-summary-metric';metric.append(el('dt',label),el('dd',label.startsWith('Scheduled')&&amount===null?'Amount incomplete':money(amount)));dl.append(metric);}
  card.append(dl);if(s.missing)card.append(el('p',`${s.missing} commitment(s) have incomplete amounts. Totals above are known subtotals.`));return [card];
 }));
 const rows=matching.slice((page-1)*50,page*50).map(c=>{
  const tr=el('tr'),name=el('td');name.append(link(c.title||`Commitment ${c.id}`,c.source_url),el('small',`#${c.id} · ${c.direction||'Direction not entered'}`));if(c.category)name.append(el('small',c.category));
  tr.append(name,fieldCell(c.recipient||'—'),fieldCell(c.department||'—'),fieldCell(c.start_year?'FY'+String(c.start_year).slice(-2):'—'),...[c.total,c.paid,c.remaining_for_view,paymentSum(c.payments.filter(p=>p.status==='Projected'&&(!f.payment_year||p.year===Number(f.payment_year))))].map(v=>fieldCell(money(v),true)),fieldCell(c.status||'—'),paymentDetails(c,f.payment_year));const labels=['Commitment','Commitment person','DLC','Start FY','Total committed','Paid · Actual','Remaining','Scheduled','Status','Payment actions'];Array.from(tr.children).forEach((td,i)=>td.dataset.label=labels[i]);return tr;
 });
 if(!rows.length){const tr=el('tr'),td=el('td','No commitments match these filters.');td.colSpan=10;tr.append(td);rows.push(tr);}$('cp-rows').replaceChildren(...rows);
 $('cp-page').textContent=`Page ${page} of ${count}`;$('cp-prev').disabled=page===1;$('cp-next').disabled=page===count;$('cp-export').disabled=!matching.length;
 for(const button of document.querySelectorAll('[data-sort]')){const active=button.dataset.sort===sort.key;button.closest('th').setAttribute('aria-sort',active?(sort.direction==='asc'?'ascending':'descending'):'none');}
 $('cp-review').textContent=[data.unlinked_payment_count?`${data.unlinked_payment_count} payment record(s) are not linked to a current commitment. They are excluded from this commitment list.`:'',matching.some(c=>c.payments.some(p=>p.year===null))?'Some payment fiscal years are not entered or recognized. They remain visible under All payment years.':''].filter(Boolean).join(' ');
}
function populate(id,values,label){const select=$(id),prior=select.value;select.replaceChildren(new Option(label,''),...values.map(v=>new Option(String(v),String(v))));if(values.map(String).includes(prior))select.value=prior;}
async function load(){
 const run=++generation;data=null;matching=[];preparing=null;selectedSource=null;suggestions?.reset();$('cp-preparation').hidden=true;$('cp-refresh').disabled=true;$('cp-export').disabled=true;$('cp-prev').disabled=true;$('cp-next').disabled=true;$('cp-status').className='';$('cp-status').textContent='Loading commitments from QuickBase…';$('cp-checked').textContent='';$('cp-rows').replaceChildren();$('cp-summary').replaceChildren();$('cp-results-title').textContent='Commitments';$('cp-page').textContent='';$('cp-review').textContent='';
 try{
  const response=await fetch('/.netlify/functions/commitments-processor',{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(90000)});if(!response.ok)throw Error(response.status===401?'Please sign in again.':response.status===403?'This page requires school-wide Write or Administrator access.':'QuickBase commitments are unavailable. Use Refresh to retry.');
  const result=await response.json();if(run!==generation)return;if(!Array.isArray(result.commitments)||!result.checked_at)throw Error('The commitments response is incomplete.');data=result;
  const unique=key=>[...new Set(result.commitments.map(c=>c[key]).filter(v=>v!==null&&v!==''))].sort((a,b)=>String(a).localeCompare(String(b),undefined,{numeric:true}));
  populate('cp-department',unique('department'),'All DLCs');populate('cp-start-year',unique('start_year').reverse(),'All start years');const currentYear=currentMitFiscalYear();populate('cp-payment-year',[...new Set([currentYear,...result.commitments.flatMap(c=>c.payments.map(p=>p.year)).filter(Boolean)])].sort((a,b)=>b-a),'All payment years');if(!paymentYearInitialized){$('cp-payment-year').value=String(currentYear);paymentYearInitialized=true;}
  const status=$('cp-source-status').value;populate('cp-source-status',unique('status'),'All statuses');$('cp-source-status').append(new Option('Not closed (default)','not-closed'),new Option('Active + Pending','open'));$('cp-source-status').value=status;
  $('cp-checked').textContent='QuickBase checked '+new Date(result.checked_at).toLocaleString('en-US',{timeZone:'America/New_York',dateStyle:'medium',timeStyle:'short'})+' ET. Refresh to load subsequent changes.';
  $('cp-status').textContent=`${result.commitments.length} commitments loaded. All statuses and directions are available.`;page=1;render();workspace?.render();
 }catch(e){if(run===generation){$('cp-status').textContent=e.name==='TimeoutError'?'QuickBase took too long to respond. Use Refresh to retry.':e.message;$('cp-status').className='cp-error';}}
 finally{if(run===generation)$('cp-refresh').disabled=false;}
}
function closeAccountSuggestions(){const panel=$('cp-account-suggestions-panel'),button=$('cp-suggest-account');if(panel)panel.hidden=true;button?.setAttribute('aria-expanded','false');}
function updatePreparation(){
 closeAccountSuggestions();
 const recorded=paymentPreparation(preparing,$('cp-preparation-payment').value),p=selectedSource?proposedSource(recorded,selectedSource):recorded;
 paymentWorkflow?.prepare(p,preparing);if(requestedMethod)paymentWorkflow?.selectMethod(requestedMethod);
 $('cp-preparation-text').value=[`Commitment #${p.commitment_id}: ${p.title}`,`DLC: ${p.department||'Not entered'}`,`Commitment person: ${p.recipient||'Not entered'}`,p.payment_id?`QuickBase payment #${p.payment_id} — Projected`:'New payment — enter amount and accounts below',`Fiscal year: ${p.year?'FY'+String(p.year).slice(-2):'Not entered'}`,`Amount: ${money(p.amount)}`,`From: ${p.from.map(s=>`${s.account||'Unassigned'} — ${money(s.amount)}`).join('; ')||'Not entered'}`,`To: ${p.to_splits.length?p.to_splits.map(s=>`${s.account||'Unassigned'} — ${money(s.amount)}`).join('; '):p.to.join(', ')||'Not entered'}`,`Source record: ${p.source_url}`].join('\n');
 $('cp-preparation-status').textContent=selectedSource?'Proposed source account applied to this preparation only. QuickBase remains unchanged.':'Source checked just now. Review the recorded details below, then open the MIT form or download the JV upload. Missing details must be entered before continuing.';
}
async function prepare(id,{method=null,paymentId=null}={}){
 const filterYear=$('cp-payment-year').value;
 if(workspace)await workspace.saveIfEditing?.();await load();if(!data)return;const current=data.commitments.find(c=>c.id===id);
 try{if(!current)throw Error('This commitment is no longer available.');paymentPreparation(current);preparing=current;requestedMethod=method;
  $('cp-preparation-title').textContent='Prepare '+(method||'payment')+' · '+(current.title||'#'+current.id);
  $('cp-preparation-context').textContent=`${current.department||'DLC not entered'} · Recorded total ${money(current.total)} · Paid ${money(current.paid)} · Remaining ${money(current.remaining)} (all years)`;
  $('cp-preparation-payment').disabled=false;$('cp-preparation-payment').replaceChildren(new Option('New payment — enter details below',''),...current.payments.filter(p=>p.status==='Projected').map(p=>new Option(`#${p.id} · ${p.year?'FY'+String(p.year).slice(-2):'No FY'} · ${money(p.amount)} · ${p.type||'Type not entered'}`,p.id)));
  $('cp-preparation-payment').value=preparationPayment(current,{paymentId,year:filterYear});
  $('cp-open-jv').href=mitPaymentForms.jv;$('cp-open-btr').href=mitPaymentForms.btr;updatePreparation();$('cp-preparation').hidden=false;await workspace?.start();void suggestions.prepare(current);
 }catch(e){$('cp-status').textContent=e.message;}
}
$('cp-preparation-payment').onchange=()=>{selectedSource=null;updatePreparation();};
$('cp-close-preparation').onclick=()=>workspace?.show('pending');
$('cp-copy-preparation').onclick=async()=>{try{const p=paymentWorkflow.value();$('cp-preparation-text').value=[`Commitment #${p.commitment_id}: ${p.title}`,`Method: ${p.method}`,`Fiscal year: FY${p.year}`,`From: ${p.from.map(r=>r.account+' | '+r.amount+(r.gl?' | G/L '+r.gl:'')).join('; ')}`,`To: ${p.to.map(r=>r.account+' | '+r.amount+(r.gl?' | G/L '+r.gl:'')).join('; ')}`,`Source record: ${p.source_url}`].join('\n');await navigator.clipboard.writeText($('cp-preparation-text').value);$('cp-preparation-status').textContent='Payment details copied. Complete and submit in the MIT form.';}catch{$('cp-preparation-status').textContent='Select and copy the payment details above.';}};
$('cp-filters').addEventListener('submit',e=>e.preventDefault());for(const id of Object.values(ids))$(id).addEventListener('input',()=>{page=1;render();});
for(const button of document.querySelectorAll('[data-sort]'))button.addEventListener('click',()=>{sort={key:button.dataset.sort,direction:sort.key===button.dataset.sort&&sort.direction==='asc'?'desc':'asc'};page=1;render();});
$('cp-prev').onclick=()=>{page--;render();};$('cp-next').onclick=()=>{page++;render();};$('cp-refresh').onclick=load;
hidePaidYears.addEventListener('input',()=>{page=1;render();});
$('cp-clear').onclick=()=>{hidePaidYears.checked=true;for(const [key,id] of Object.entries(ids))$(id).value=key==='amount_basis'?'total':key==='status'?'not-closed':key==='payment_year'?String(currentMitFiscalYear()):'';sort={key:'total',direction:'desc'};page=1;render();};
$('cp-export').onclick=()=>{const url=URL.createObjectURL(new Blob([processorCsv(matching,$('cp-payment-year').value)],{type:'text/csv;charset=utf-8'})),a=el('a');a.href=url;a.download='SoE-commitments.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
paymentWorkflow=setupPaymentWorkflow({onSave:p=>workspace.save(p),onOpened:()=>workspace.opened(),onComplete:p=>workspace.complete(p),onDraftChange:()=>workspace?.changed(),onConfirmed:async result=>{await load();await workspace.completed(result);$('cp-status').textContent='Submission recorded as Actual in QuickBase payment #'+result.paymentId+'. '+(result.commitmentClosed?'The fully paid commitment is now Closed. ':result.closeWarning?result.closeWarning+' ':'')+'This is your confirmation, not an independent check of MIT posting.';}});
suggestions=setupCommitmentSuggestions({getAmount:()=>{try{return paymentWorkflow.fundingAmount();}catch{return null;}},onSelected:account=>{if(!preparing||!account&&!selectedSource)return;try{paymentWorkflow.chooseSource(account);selectedSource=account;workspace?.changed();}catch(e){$('cp-preparation-status').textContent=e.message;return false;}}});
workspace=setupPreparationsWorkspace({getCommitments:()=>data?.commitments||[],refreshPayments:load,getWorkflow:()=>paymentWorkflow,resume:async record=>{closeAccountSuggestions();const p=record.preparation;preparing=data?.commitments.find(c=>c.id===p.commitment_id)||{id:p.commitment_id,title:record.title,department:record.department,payments:[]};requestedMethod=p.method;selectedSource=null;$('cp-preparation-title').textContent='Payment preparation · '+record.title;$('cp-preparation-context').textContent=record.department+' · Commitment #'+p.commitment_id;$('cp-preparation-payment').replaceChildren(new Option(p.payment_id?'Saved payment #'+p.payment_id:'New payment',p.payment_id));$('cp-preparation-payment').value=p.payment_id;$('cp-preparation-payment').disabled=true;$('cp-open-jv').href=mitPaymentForms.jv;$('cp-open-btr').href=mitPaymentForms.btr;paymentWorkflow.restore({...p,...(record.completion?{reference:record.completion.reference,date:record.completion.date}:{})},preparing);$('cp-preparation-status').textContent='Saved details restored. Review these details and add the MIT reference when submitted.';$('cp-preparation-text').value='Saved preparation for commitment #'+p.commitment_id;void suggestions.prepare(preparing);}});
await load();await workspace.init();

$('cp-method').addEventListener('change',()=>{if(preparing){requestedMethod=$('cp-method').value;$('cp-preparation-title').textContent='Prepare '+requestedMethod+' · '+(preparing.title||'#'+preparing.id);}});

// Optional account research and source text stay available without dominating review.
const accountResearch=el('section'),suggestAccount=el('button','Suggest an account');accountResearch.id='cp-account-suggestions-panel';accountResearch.hidden=true;accountResearch.className='cp-optional';suggestAccount.id='cp-suggest-account';suggestAccount.type='button';suggestAccount.setAttribute('aria-controls',accountResearch.id);suggestAccount.setAttribute('aria-expanded','false');suggestAccount.addEventListener('click',()=>{accountResearch.hidden=!accountResearch.hidden;suggestAccount.setAttribute('aria-expanded',String(!accountResearch.hidden));if(!accountResearch.hidden)$('account-request-description')?.focus({preventScroll:true});});$('cp-payment-allocation-editors').before(suggestAccount,accountResearch);for(const id of ['cp-suggestion-status','cp-suggestion-retry','account-suggestions','cp-suggestion-selection','cp-suggestion-anchor'])if($(id))accountResearch.append($(id));
const recordedDetails=el('details');recordedDetails.className='cp-optional';recordedDetails.append(el('summary','Recorded payment details'));const recordedLabel=$('cp-preparation-text').parentElement;recordedLabel.before(recordedDetails);recordedDetails.append(recordedLabel);
