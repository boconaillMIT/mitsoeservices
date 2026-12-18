// Invoked only in a new MIT tab associated with an explicit preparation from the authorized site.
async function fillPaymentDraft(p){
 const allowed=location.origin==='https://adminappsts.mit.edu'&&location.pathname==='/vpfforms/BudgetTransactionRequest.jsp'||location.origin==='https://atlas.mit.edu'&&location.pathname.startsWith('/jv/');if(!allowed)return {status:'wrong-page'};
 if(p.method==='BTR'){
  if([...p.from,...p.to].some(r=>!Number.isSafeInteger(r.amount)||r.amount<=0)||p.from.reduce((n,r)=>n+r.amount,0)!==p.to.reduce((n,r)=>n+r.amount,0))return {status:'needs-review',message:'BTR requires positive whole-dollar amounts with matching totals. Review fractional amounts on SoE Services; the helper will not silently round them.'};

  const ids=[['reqexpl',p.explanation.slice(0,200)],['reqcomment',p.explanation]];
  if(document.getElementById('reqyearhdr')?.value!==String(p.year))return {status:'needs-review',message:'The BTR fiscal year differs. Review the MIT form before filling.'};
  for(const [side,rows]of[['from',p.from],['to',p.to]])rows.forEach((r,i)=>ids.push([`req${side}co${i+1}`,r.account],[`req${side}gl${i+1}`,r.gl],[`req${side}amount${i+1}`,String(r.amount)]));
  if(ids.some(([id])=>!document.getElementById(id)))return {status:'needs-review',message:'Add the required allocation rows in MIT, then click the helper again.'};
  if(ids.some(([id,v])=>{const current=document.getElementById(id).value.trim();return current&&(/amount\d+$/.test(id)?current.replaceAll(',','')!==String(v):current!==String(v));}))return {status:'needs-review',message:'The form already contains different data. The helper did not overwrite it.'};
  const base=document.getElementById(p.base==='base'?'reqtype1':'reqtype2');if(!base)return {status:'needs-review',message:'The expected BTR type control is unavailable.'};base.click();
  const waitFor=async check=>{const until=Date.now()+15000;while(!check()){if(Date.now()>until)return false;await new Promise(resolve=>setTimeout(resolve,100));}return true;};
  for(const [id,v]of ids){
   const el=document.getElementById(id);el.focus();el.value=v;for(const event of ['input','change'])el.dispatchEvent(new Event(event,{bubbles:true}));el.blur();
   const lookup=/^(req(?:from|to))(co|gl)(\d+)$/.exec(id);
   if(lookup){const name=document.getElementById(lookup[1]+lookup[2]+'name'+lookup[3]);if(!name||!await waitFor(()=>name.value.trim()&&el.getAttribute('aria-invalid')!=='true'))return {status:'needs-review',message:'MIT has not validated '+id+'. Review its account or G/L lookup before continuing; no submission was made.'};}
   if(/amount\d+$/.test(id)&&!await waitFor(()=>el.getAttribute('aria-invalid')!=='true'))return {status:'needs-review',message:'MIT did not accept the whole-dollar amount. Review the highlighted line; no submission was made.'};
  }
  return {status:'filled',message:'BTR fields filled. Review cost-object/GL lookups and amounts, then complete MIT submission yourself.'};
 }
 if(p.method==='JV'){
  const progress=message=>({status:'progress',message}),review=message=>({status:'needs-review',message}),marker=document.documentElement.dataset;
  if(!p.jobId)return review('Open this preparation from SoE Services to start a new native JV draft.');
  const category=p.purpose==='funding'?'revenue':p.purpose==='cost-transfer'?'expense':'general';
  const changed=(el,value)=>{el.focus?.();el.value=String(value);for(const event of ['input','change'])el.dispatchEvent(new Event(event,{bubbles:true}));el.blur?.();};
  const value=el=>String(el?.value??'').trim(),number=el=>Number(value(el).replaceAll(',','').replaceAll('$',''));
  const waiting=(key,message,problem)=>{const stamp='soeLookup'+key;if(!marker[stamp])marker[stamp]=String(Date.now());return Date.now()-Number(marker[stamp])<15000?progress(message):review(problem);};
  const formatDate=d=>{const [y,m,day]=String(d).split('-');return m+'/'+day+'/'+y;};
  if(!/^\d{4}-\d{2}-\d{2}$/.test(p.date||'')||Number(p.date.slice(0,4))+(Number(p.date.slice(5,7))>=7?1:0)!==p.year)return review('Return to SoE Services and review the JV date and fiscal year.');
  const posting=document.getElementById('postingDate');if(posting&&value(posting)!==formatDate(p.date))return review('The Atlas posting date differs from the preparation. Review the date in Atlas before continuing.');
  if(document.getElementById('inputCostObject-0')){
   const inputs=[...document.querySelectorAll('input[id^="inputCostObject-"]')];
   const rowInfo=inputs.map(el=>{const i=el.id.split('-').at(-1),debit=document.getElementById('debit-input-'+i),credit=document.getElementById('credit-input-'+i);return {i,account:el,debit,credit,gl:document.getElementById('glInputBox-'+i),resolved:(()=>{const el=document.getElementById('edit-gl-'+i);return el&&/\b\d{6}\b/.test(el.textContent)?el:null;})(),description:document.getElementById('lineitemtext-'+i)};});
   let lines;
   if(category==='revenue'){
    const from=rowInfo.filter(r=>r.debit&&!r.credit),to=rowInfo.filter(r=>r.credit&&!r.debit);
    if(from.length>p.from.length||to.length>p.to.length||from.length+to.length!==rowInfo.length)return review('Atlas has a different allocation layout. Review the draft; no lines were removed.');
    for(const [side,rows,wanted]of [['From',from,p.from],['To',to,p.to]])if(rows.length<wanted.length){const add=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===`Add 1 '${side}'`);if(!add)return review('Add the required '+side+' allocation rows in Atlas, then click the helper again.');add.click();return progress('Adding a '+side+' allocation row…');}
    lines=[...from.map((row,i)=>({row,r:p.from[i],side:'from'})),...to.map((row,i)=>({row,r:p.to[i],side:'to'}))];
   }else{
    const wanted=[...p.from.map(r=>({r,side:'from'})),...p.to.map(r=>({r,side:'to'}))];if(rowInfo.length!==wanted.length)return review('Review the original transaction and add the required allocation rows in Atlas, then click the helper again.');lines=rowInfo.map((row,i)=>({row,...wanted[i]}));
   }
   const details=document.getElementById('details');if(!details)return review('The JV entry fields are incomplete. Review the draft in Atlas.');
   if(value(details)&&value(details)!==p.explanation)return review('The JV explanation already contains different text. It was preserved.');
   for(const {row,r,side}of lines){const debit=category==='expense'?side==='to':side==='from',amount=debit?row.debit:row.credit,other=debit?row.credit:row.debit;
    if(value(row.account)&&value(row.account)!==r.account||value(amount)&&number(amount)!==0&&number(amount)!==r.amount||other&&number(other)!==0)return review('Atlas already contains different accounts or amounts. The helper did not overwrite them.');
    if(row.resolved&&!row.resolved.textContent.includes(r.gl)||row.gl&&value(row.gl)&&value(row.gl)!==r.gl)return review('Atlas already contains a different G/L. The helper did not overwrite it.');
    const description=p.explanation.slice(0,row.description?.maxLength>0?row.description.maxLength:50);if(row.description&&value(row.description)&&value(row.description)!==description)return review('A JV line already contains different text. It was preserved.');
    if(!amount||!row.gl&&!row.resolved)return review('The expected native JV line controls are unavailable. Review the form.');
   }
   for(const {row,r,side}of lines){const amount=(category==='expense'?side==='to':side==='from')?row.debit:row.credit;
    if(!value(row.account)){changed(row.account,r.account);return progress('Filling a cost object and waiting for MIT validation…');}
    if(!row.account.classList?.contains('has-success')||row.account.getAttribute?.('aria-invalid')==='true'){const error=document.getElementById('inputCostObject-validation-'+row.i)?.textContent.trim();return waiting('Account'+row.i,'Waiting for Atlas to validate cost object '+r.account+'…','Atlas has not validated cost object '+r.account+(error?': '+error:'. Review its lookup before continuing.'));}
    if(!row.resolved||row.gl?.getAttribute?.('aria-invalid')==='true'){const started='soeGlStarted'+row.i;if(!marker[started]){marker[started]='1';changed(row.gl,r.gl);return progress('Looking up the G/L after cost-object validation…');}const matches=[...document.querySelectorAll('[role="option"],.ui-menu-item a,.ui-menu-item-wrapper')].filter(e=>e.getClientRects().length&&new RegExp('\\b'+r.gl+'\\b').test(e.textContent));if(matches.length===1){matches[0].click();return progress('Confirming the G/L lookup…');}const error=document.getElementById('glInputBox-validation-'+row.i)?.textContent.trim();return waiting('Gl'+row.i,'Waiting for Atlas to validate G/L '+r.gl+'…','Atlas has not validated G/L '+r.gl+(error?': '+error:'. Choose its matching lookup entry in Atlas, then click the helper again.'));}
    if(number(amount)!==r.amount){changed(amount,r.amount.toFixed(2));return progress('Filling a JV amount…');}
    const description=p.explanation.slice(0,row.description?.maxLength>0?row.description.maxLength:50);if(row.description&&!value(row.description)){changed(row.description,description);return progress('Filling the JV line description…');}
   }
   if(!value(details))changed(details,p.explanation);
   return {status:'filled',message:'Native Atlas JV draft filled. Review the category, accounts, G/Ls, dates and amounts. Nothing has been submitted.'};
  }
  if(document.getElementById('documentNumber'))return review('Expense transfer selected. Enter the original MIT document number and choose its line in Atlas, then click the helper again. No original transaction was invented.');
  const no=document.getElementById('uploadNo');
  if(!no){const create=[...document.querySelectorAll('a')].find(a=>a.textContent.trim()==='Create New');if(create){create.click();return progress('Opening a new native Atlas JV form…');}return progress('Waiting for the new Atlas JV form…');}
  const attached=[...document.querySelectorAll('input[type=file]')].some(e=>e.files?.length);if(attached)return review('A spreadsheet is already attached. It was preserved; start a new JV for native entry.');
  if(!no.checked){no.click();return progress('Selecting No for JV upload…');}
  const reason=document.getElementById(category);if(!reason)return review('The expected JV category is unavailable. Review the form.');
  const other=['expense','revenue','cashiers-deposits','internal-billing','general'].map(id=>document.getElementById(id)).find(e=>e?.checked&&e!==reason);if(other)return review('A different JV category is already selected. It was preserved.');
  if(!reason.checked){reason.click();return progress('Selecting '+(category==='revenue'?'Revenue Transfer':category==='expense'?'Expense (Cost) Transfer':'General')+'…');}
  if(category==='revenue'){const original=document.getElementById('revenueOriginalTransactionDate');if(!original)return progress('Waiting for the Revenue Transfer date field…');if(value(original)&&value(original)!==formatDate(p.date))return review('The original transaction date differs. Review it in Atlas.');if(!value(original)){changed(original,formatDate(p.date));return progress('Filling the funding transfer date…');}}
  if(category==='expense'){const type=document.getElementById('expense-type');if(!type)return progress('Waiting for the expense type field…');if(!['','noneselected','03'].includes(type.value))return review('An expense type is already selected. It was preserved.');if(type.value!=='03'){changed(type,'03');return progress('Selecting Other expense transfer…');}}
  if(category==='general')return review('Review the appropriate General JV reason and original date in Atlas. Salary corrections may require MIT’s salary distribution workflow.');
  if(marker.soeNativeJvContinued===p.jobId)return progress('Waiting for Atlas’s native entry form. Review any validation messages.');
  const next=document.getElementById('continue-button');if(!next||next.disabled)return progress('Waiting for the native JV Continue control…');marker.soeNativeJvContinued=p.jobId;next.click();return progress('Opening the native JV draft for review…');
 }
 return {status:'needs-review',message:'Unsupported preparation.'};
}
