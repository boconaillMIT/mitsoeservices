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
  // The worker creates a new Atlas tab for this job. Never open an existing JV.
  const progress=message=>({status:'progress',message});
  const marker=document.documentElement.dataset;
  if(p.jobId&&document.getElementById('inputCostObject-0')){
   const lines=[...p.from.map(r=>({...r,side:'from'})),...p.to.map(r=>({...r,side:'to'}))],number=el=>Number(String(el?.value??'').replaceAll(',',''));
   for(let i=0;i<lines.length;i++){const r=lines[i],debit=(p.purpose==='cost-transfer'?r.side==='to':r.side==='from');if(document.getElementById('inputCostObject-'+i)?.value!==r.account||!document.getElementById('edit-gl-'+i)?.textContent.includes(r.gl)||number(document.getElementById('debit-input-'+i))!==(debit?r.amount:0)||number(document.getElementById('credit-input-'+i))!==(debit?0:r.amount))return {status:'needs-review',message:'Atlas imported lines differ from the preparation. Review the draft; nothing was submitted.'};}
   if(document.getElementById('inputCostObject-'+lines.length))return {status:'needs-review',message:'Atlas has additional lines. Review the draft; nothing was submitted.'};
   const details=document.getElementById('details');if(!details)return {status:'needs-review',message:'The JV lines are imported. Add the explanation and review the draft in Atlas.'};
   const current=String(details.value??details.textContent??'').trim();if(current&&current!==p.explanation)return {status:'needs-review',message:'The JV explanation already contains different text. It was preserved.'};
   if('value' in details)details.value=p.explanation;else details.textContent=p.explanation;for(const event of ['input','change'])details.dispatchEvent(new Event(event,{bubbles:true}));
   return {status:'filled',message:'Populated Atlas JV draft ready for your review. Check all details, including the partial-transfer question. Nothing has been submitted.'};
  }
  const uploadYes=document.getElementById('uploadYes');
  const files=[...document.querySelectorAll('input[type=file]')].filter(e=>e.getClientRects().length);
  if(!uploadYes&&!files.length&&p.jobId){
   const create=[...document.querySelectorAll('a')].find(a=>a.textContent.trim()==='Create New');
   if(create){create.click();return progress('Opening a new Atlas JV upload form…');}
  }
  if(uploadYes&&!uploadYes.checked&&p.jobId){uploadYes.click();return progress('Selecting the Atlas spreadsheet-upload option…');}
  const inputs=[...document.querySelectorAll('input[type=file]')].filter(e=>e.getClientRects().length);
  if(!inputs.length&&p.jobId)return progress('Waiting for Atlas’s new JV upload form…');
  if(inputs.length!==1)return {status:'needs-review',message:'Open a new Atlas JV and its spreadsheet-upload option, then click the helper. No existing JV has been changed.'};
  if(p.jobId&&marker.soeJvJob===p.jobId){
   if(marker.soeJvContinued==='yes')return progress('Waiting for Atlas to import the workbook. Review any validation messages in Atlas.');
   if(Date.now()-Number(marker.soeJvAttached)<1200||!document.body.textContent.includes('MIT-JV-preparation.xlsx'))return progress('Waiting for Atlas to finish attaching the workbook…');
   const next=document.getElementById('continue-button');if(!next||next.disabled)return progress('Waiting for Atlas’s import control…');
   marker.soeJvContinued='yes';next.click();return progress('Importing the workbook into a JV draft for review…');
  }
  if(inputs[0].files.length)return {status:'needs-review',message:'An upload is already selected. The helper did not replace it.'};
  if(p.jobId){
   const type=document.getElementById('general-type'),posting=document.getElementById('postingDate');
   if(!type||!posting)return {status:'needs-review',message:'Atlas’s expected General JV upload controls are unavailable. Review the form; nothing was uploaded.'};
   if(!/^\d{4}-\d{2}-\d{2}$/.test(p.date||''))return {status:'needs-review',message:'Return to SoE Services and review the JV date.'};
   const [year,month,day]=p.date.split('-'),expected=month+'/'+day+'/'+year;
   if(posting.value!==expected||Number(year)+(Number(month)>=7?1:0)!==p.year)return {status:'needs-review',message:'The Atlas posting date or fiscal year differs from the preparation. Review it before uploading.'};
   if(type.value!=='noneselected'&&type.value!==''&&type.value!=='05')return {status:'needs-review',message:'Atlas already has a different General JV reason selected. The helper did not change it.'};
   const original=document.getElementById('generalDate');if(!original)return {status:'needs-review',message:'Atlas’s original transaction date control is unavailable.'};
   if(original.value&&original.value!==expected)return {status:'needs-review',message:'Atlas already has a different original transaction date. It was preserved.'};
   if(p.purpose!=='funding'&&!original.value)return {status:'needs-review',message:'Enter the original transaction date for this cost correction in Atlas, then click the helper again.'};
   if(!original.value){original.value=expected;for(const event of ['input','change'])original.dispatchEvent(new Event(event,{bubbles:true}));}
   type.value='05';type.dispatchEvent(new Event('change',{bubbles:true}));
  }
  const bytes=Uint8Array.from(atob(p.workbook),c=>c.charCodeAt(0)),dt=new DataTransfer();dt.items.add(new File([bytes],'MIT-JV-preparation.xlsx',{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));inputs[0].files=dt.files;inputs[0].dispatchEvent(new Event('change',{bubbles:true}));if(p.jobId){marker.soeJvJob=p.jobId;marker.soeJvAttached=String(Date.now());return progress('Workbook attached. Preparing the populated Atlas draft…');}return {status:'filled',message:'Workbook attached. Review it in Atlas; nothing has been submitted.'};
 }
 return {status:'needs-review',message:'Unsupported preparation.'};
}
