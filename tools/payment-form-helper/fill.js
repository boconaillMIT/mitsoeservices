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
  if(inputs[0].files.length)return {status:'needs-review',message:'An upload is already selected. The helper did not replace it.'};
  if(p.jobId){
   const type=document.getElementById('general-type'),posting=document.getElementById('postingDate');
   if(!type||!posting)return {status:'needs-review',message:'Atlas’s expected General JV upload controls are unavailable. Review the form; nothing was uploaded.'};
   if(!/^\d{4}-\d{2}-\d{2}$/.test(p.date||''))return {status:'needs-review',message:'Return to SoE Services and review the JV date.'};
   const [year,month,day]=p.date.split('-'),expected=month+'/'+day+'/'+year;
   if(posting.value!==expected||Number(year)+(Number(month)>=7?1:0)!==p.year)return {status:'needs-review',message:'The Atlas posting date or fiscal year differs from the preparation. Review it before uploading.'};
   if(type.value!=='noneselected'&&type.value!==''&&type.value!=='05')return {status:'needs-review',message:'Atlas already has a different General JV reason selected. The helper did not change it.'};
   type.value='05';type.dispatchEvent(new Event('change',{bubbles:true}));
  }
  const bytes=Uint8Array.from(atob(p.workbook),c=>c.charCodeAt(0)),dt=new DataTransfer();dt.items.add(new File([bytes],'MIT-JV-preparation.xlsx',{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));inputs[0].files=dt.files;inputs[0].dispatchEvent(new Event('change',{bubbles:true}));return {status:'filled',message:'JV workbook attached in Atlas. Click Continue in Atlas to import and review the lines. Nothing has been submitted.'};
 }
 return {status:'needs-review',message:'Unsupported preparation.'};
}
