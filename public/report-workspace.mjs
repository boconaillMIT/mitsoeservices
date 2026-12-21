import {expectedIncomeCell} from './report-expected-income.mjs';

const node=(doc,tag,text)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
export function setupReportWorkspace({doc=document,getResult,openNotes,money,onIncomeSaved}){
 const content=doc.getElementById('published-content'),suggestions=doc.getElementById('account-suggestions'),notes=doc.querySelector('.report-account-notes');
 const overview=node(doc,'section');overview.id='report-workspace';overview.setAttribute('aria-label','Account tools');
 const heading=doc.querySelector('main h1');if(heading?.nextElementSibling?.tagName==='P')heading.nextElementSibling.textContent='Choose a task below. Open the account list when you need the full detail.';
 const toolbar=node(doc,'div'),scope=doc.getElementById('published-view'),scopeLabel=doc.querySelector('label[for="published-view"]'),count=node(doc,'span');toolbar.className='report-workspace-scope';toolbar.append(scopeLabel,scope,count);const filters=doc.getElementById('published-search').closest('.card'),searchGroup=node(doc,'div'),selectedGroup=node(doc,'details'),selectedSummary=node(doc,'summary','Choose specific accounts');searchGroup.append(doc.querySelector('label[for="published-search"]'),doc.getElementById('published-search'));selectedGroup.append(selectedSummary,doc.querySelector('label[for="published-selection"]'),doc.getElementById('published-selection'),doc.getElementById('selection-status'));filters.prepend(searchGroup,selectedGroup);filters.classList.add('report-search-controls');
 const grid=node(doc,'div'),utilities=node(doc,'div');grid.className='report-task-grid';utilities.className='report-utility-actions';utilities.setAttribute('role','group');utilities.setAttribute('aria-label','Downloads and administration');overview.append(toolbar,grid,utilities);suggestions.before(overview);
 const panels=node(doc,'div');panels.id='report-task-panels';overview.after(panels);overview.before(doc.getElementById('published-status'));
 const entries=new Map();let active=null;
 function add(id,title,description,action){
  const card=node(doc,'article'),button=node(doc,'button',title),caption=node(doc,'p',description);card.className='report-task-card';button.type='button';card.append(button,caption);(['download','refresh','about'].includes(id)?utilities:grid).append(card);
  const entry={id,card,button,caption};entries.set(id,entry);
  if(action){button.addEventListener('click',action);return entry;}
  const panel=node(doc,'section'),bar=node(doc,'div'),h=node(doc,'h2',title),back=node(doc,'button','Back to overview');bar.className='report-panel-heading';panel.id='report-panel-'+id;panel.className='report-task-panel';panel.hidden=true;h.tabIndex=-1;h.id=panel.id+'-title';panel.setAttribute('aria-labelledby',h.id);back.type='button';bar.append(h,back);panel.append(bar);panels.append(panel);Object.assign(entry,{panel,heading:h});button.setAttribute('aria-controls',panel.id);button.setAttribute('aria-expanded','false');
  button.addEventListener('click',()=>show(active===id?null:id));back.addEventListener('click',()=>{show(null,{focus:false});button.focus();overview.scrollIntoView({behavior:'smooth',block:'start'});});return entry;
 }
 function show(id,{focus=true}={}){
  active=id;for(const e of entries.values())if(e.panel){e.panel.hidden=e.id!==id;e.button.setAttribute('aria-expanded',String(e.id===id));}
  if(id==='income'&&selectedIncomeKey)showIncome(selectedIncomeKey);const e=entries.get(id);if(e?.panel&&focus){e.heading.focus({preventScroll:true});e.panel.scrollIntoView({behavior:'smooth',block:'start'});}
 }
 const find=add('find','Suggest an Account','Describe a request and see potential accounts, reasons and conditions.');find.panel.append(suggestions);suggestions.classList.remove('card');
 const list=add('accounts','Browse accounts','Search, sort, filter and compare balances, commitments and projections.');list.panel.append(content);
 const noteTask=add('notes','Account notes','Read account notes or append a new note to QuickBase.');
 function picker(parent,labelText,onSelect){
  const form=node(doc,'form'),label=node(doc,'label',labelText),search=node(doc,'input'),select=node(doc,'select'),open=node(doc,'button','Open account');search.type='search';search.placeholder='Find by account number or name';search.setAttribute('aria-label',labelText+' search');select.setAttribute('aria-label',labelText);open.type='submit';form.className='report-account-picker';label.append(search,select);form.append(label,open);parent.append(form);let available=[];
  const fill=()=>{const old=select.value,q=search.value.trim().toLowerCase();select.replaceChildren(new Option('Choose an account',''));for(const r of available.filter(r=>!q||[r.key,r.name].some(v=>String(v).toLowerCase().includes(q))))select.append(new Option(r.key+' · '+r.name,r.key));if([...select.options].some(o=>o.value===old))select.value=old;};
  search.addEventListener('input',fill);form.addEventListener('submit',e=>{e.preventDefault();if(select.value)onSelect(select.value);else select.focus();});return {update:rows=>{available=rows;fill();}};
 }
 const notePicker=picker(noteTask.panel,'Choose an account for notes',key=>openNotes(key));noteTask.panel.append(notes);
 const download=add('download','Download CSV','Download the selected view, using the current account-list filters.',()=>doc.getElementById('published-export').click());
 const income=add('income','Expected income','Review or update additional income expected before fiscal year-end.');income.card.hidden=true;
 let selectedIncomeKey=null;const incomeDetail=node(doc,'div');
 function showIncome(key){
  const result=getResult(),r=result?.rows.find(r=>r.key===key);selectedIncomeKey=key;incomeDetail.replaceChildren();if(!r)return;
  incomeDetail.append(node(doc,'h3',r.key+' · '+r.name));const table=node(doc,'table'),body=node(doc,'tbody'),line=node(doc,'tr');line.append(node(doc,'th','Expected additional income'),expectedIncomeCell(doc,r,money,{canEdit:result.can_edit_expected_income,fy:result.expected_income_fy,onSaved:()=>{onIncomeSaved();showIncome(key);incomeDetail.querySelector('.expected-income-edit')?.focus();}}));body.append(line);table.append(body);incomeDetail.append(table,node(doc,'p','Use Edit to change the projection. This is separate from income already received.'));
 }
 const incomePicker=picker(income.panel,'Choose an account for expected income',showIncome);income.panel.append(incomeDetail);
 const advanced=doc.querySelector('a[href*="refresh=1"]'),refresh=advanced?.closest('section');if(refresh){const task=add('refresh','Refresh account data','Administrators: update published balances and commitments.');task.panel.append(refresh);}
 const about=add('about','Sources & calculations','Check data dates, calculation assumptions and source warnings.');
 const sourceDetails=doc.getElementById('published-flags').closest('details');sourceDetails.open=true;const calculation=sourceDetails.querySelector('p');if(calculation)calculation.textContent='After projections = balance at refresh minus outstanding FY27 commitments minus the remaining spending estimate plus expected additional income. Actual payments and recorded income are already reflected in balances and are not counted again. Totals follow the account-list filters.';about.panel.append(sourceDetails,doc.getElementById('published-funding-note'));
 // Change reports are installed asynchronously by the existing alerts module.
 const moveAlerts=()=>{const box=doc.getElementById('account-change-alerts');if(!box||box.dataset.workspaceMoved)return;box.dataset.workspaceMoved='true';const task=add('changes','Account changes','Review large balance and commitment movements since the prior refresh.');task.panel.append(box);const summary=[...box.querySelectorAll('p')].find(p=>/accounts flagged/.test(p.textContent));if(summary)task.caption.textContent=summary.textContent.split('·')[0].trim()+' · Review the changes.';if(new URLSearchParams(location.search).has('changes'))show('changes',{focus:false});};
 moveAlerts();if(typeof MutationObserver!=='undefined')new MutationObserver(moveAlerts).observe(doc.querySelector('main'),{childList:true});
 doc.getElementById('report-account-note-text')?.addEventListener('input',()=>{noteTask.caption.textContent=doc.getElementById('report-account-note-text').value.trim()?'You have an unsaved account note.':'Read account notes or append a new note to QuickBase.';});
 function update(matchingCount){
  const result=getResult(),rows=(result?.rows||[]).filter(r=>scope.value!=='deans'||r.deans_discretionary);count.textContent=result?rows.length+' accounts in this view':'Loading accounts…';const reviewCount=rows.filter(r=>r.issues?.length||r.balance===null||r.after===null).length;list.caption.textContent=reviewCount?`Search and compare accounts · ${reviewCount} accounts need source or projection review.`:'Search, sort, filter and compare balances, commitments and projections.';about.caption.textContent=result?.issues?.length?result.issues.length+' source warnings · Review the calculation notes.':'Check data dates, calculation assumptions and source warnings.';
  for(const e of entries.values())e.button.disabled=!result&&e.id!=='about'&&e.id!=='changes';
  download.caption.textContent=result?`${matchingCount} matching accounts · CSV follows the current account-list filters.`:'Download the selected account view as CSV.';
  const allowed=rows.filter(r=>/^[1-9]\d*$/.test(String(r.account_record_id||'')));notePicker.update(allowed);incomePicker.update(rows);if(selectedIncomeKey&&!rows.some(r=>r.key===selectedIncomeKey)){selectedIncomeKey=null;incomeDetail.replaceChildren();}income.card.hidden=!result?.can_edit_expected_income;
  if(!result?.can_edit_expected_income&&active==='income')show(null,{focus:false});
  if(!doc.getElementById('report-account-note-text').value.trim())noteTask.caption.textContent='Read account notes or append a new note to QuickBase.';
 }
 update(0);return {show,update};
}
