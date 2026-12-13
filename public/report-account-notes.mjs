const valid=row=>/^\d{7}$/.test(row?.key||'')&&/^[1-9]\d{0,12}$/.test(String(row?.account_record_id||''));
export async function accountNoteRequest(row,body=null,fetcher=fetch){
 if(!valid(row))throw Error('A verified QuickBase account record is required.');
 const response=await fetcher('/.netlify/functions/report-account-notes?'+new URLSearchParams({rid:row.account_record_id,account:row.key}),{credentials:'same-origin',cache:'no-store',redirect:'manual',headers:{Accept:'application/json'},...(body?{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify({action:'save',rid:String(row.account_record_id),version:body.version,noteKind:'explanation',text:body.text,flags:{},operationId:body.operationId})}:{})});
 const redirected=response.type==='opaqueredirect'||response.redirected||response.status>=300&&response.status<400;
 let result=null;try{result=await response.json();}catch{/* Preserve the actual HTTP status; do not replace auth or service errors with a JSON parsing error. */}
 const needsSignIn=redirected||response.status===401;
 if(needsSignIn)throw Object.assign(Error('Your MIT sign-in could not be verified for account notes. Sign in again in a new tab, then retry here.'),{status:401,signInRequired:true,code:'AUTH_REQUIRED'});
 if(!response.ok)throw Object.assign(Error(typeof result?.error==='string'?result.error:response.status===403?'You do not have permission to save notes for this account.':`The account-notes service returned HTTP ${response.status}. Please retry; existing notes have not been replaced.`),{status:response.status,code:result?.code||'NOTES_UNAVAILABLE'});
 if(!result||typeof result!=='object'||Array.isArray(result))throw Object.assign(Error('The account-notes service returned an unexpected response. Please reload your sign-in in a separate tab and retry.'),{status:response.status,code:'NOTES_INVALID_RESPONSE'});

 if(!body&&(result.unit!=='school'||result.account?.account!==row.key||String(result.account?.id)!==String(row.account_record_id)||!/^\d+$/.test(result.version||'')))throw Error('The account response did not match or its version is unavailable. Reload the page.');
 if(body&&result.saved!==true)throw Error('The note save could not be confirmed. Retry without changing the text.');
 return result;
}
const node=(doc,tag,text)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
export function accountNotesButton(doc,row,controller){
 const button=node(doc,'button','Account notes');button.type='button';button.disabled=!valid(row);button.addEventListener('click',()=>controller.open(row.key));return button;
}
export function setupReportAccountNotes({doc=document,getResult,onChanged=()=>{},onOpen=()=>{},request=accountNoteRequest}){
 const anchor=doc.getElementById('published-title'),panel=node(doc,'section');panel.className='card report-account-notes';panel.hidden=true;
 const title=node(doc,'h2'),intro=node(doc,'p','Additional notes are appended to this account’s QuickBase Notes field. Existing notes stay intact. Each addition records your Kerberos ID and date/time.'),status=node(doc,'p');status.setAttribute('role','status');
 const history=node(doc,'details'),summary=node(doc,'summary','Existing QuickBase notes'),existing=node(doc,'p');history.append(summary,existing);
 const form=node(doc,'form'),label=node(doc,'label','Additional account note'),text=node(doc,'textarea');text.id='report-account-note-text';text.rows=4;text.maxLength=6000;text.required=true;label.htmlFor=text.id;label.append(text);
 const save=node(doc,'button','Add note to QuickBase');save.type='submit';const reload=node(doc,'button','Reload latest notes'),close=node(doc,'button','Close');reload.type=close.type='button';form.hidden=true;form.append(label,save);panel.append(title,intro,status,history,form,reload,close);anchor.before(panel);
 let row=null,version=null,canWrite=false,busy=false,operation=null,blocked=false,requestId=0;
 const controls=()=>{text.disabled=busy;save.disabled=busy||blocked||!canWrite;reload.disabled=close.disabled=busy;};
 function apply(result){version=result.version;canWrite=result.canWrite===true;form.hidden=!canWrite;existing.textContent=result.account.notes||'No QuickBase notes yet.';
  row.account_guidance={...(row.account_guidance||{}),notes:result.account.notes||'',description:result.account.fundDescription||'',restriction:result.account.fundRestriction||'',control:result.account.control||'',closedMoved:result.account.flags?.closedMoved===true};onChanged();}
 async function load(){const id=++requestId;blocked=true;controls();status.textContent='Loading current QuickBase notes…';try{const result=await request(row);if(id!==requestId)return;apply(result);blocked=false;status.textContent=canWrite?'Ready to append a note.':'Your access is read-only.';}catch(e){if(id===requestId)status.textContent=e.message+' Your draft is retained.';}finally{if(id===requestId)controls();}}
 async function open(key){if(busy)return;const candidate=getResult()?.rows.find(r=>r.key===key);if(!valid(candidate))return;onOpen();
  if(!panel.hidden&&row?.key===key){panel.scrollIntoView({behavior:'smooth'});return;}
  if(text.value.trim()&&!confirm('Discard the unsaved account note?'))return;
  row=candidate;text.value='';operation=null;version=null;canWrite=false;blocked=true;form.hidden=true;history.open=false;existing.textContent='';title.textContent='Account notes · '+row.key+' · '+row.name;panel.hidden=false;panel.scrollIntoView({behavior:'smooth',block:'start'});await load();
 }
 text.addEventListener('input',()=>{operation=null;});reload.addEventListener('click',()=>load());
 close.addEventListener('click',()=>{if(text.value.trim()&&!confirm('Discard the unsaved account note?'))return;++requestId;panel.hidden=true;text.value='';operation=null;});
 form.addEventListener('submit',async e=>{e.preventDefault();if(busy||blocked||!canWrite||!text.value.trim())return;busy=true;controls();operation||=crypto.randomUUID();status.textContent='Appending note to QuickBase…';
  try{await request(row,{version,text:text.value.trim(),operationId:operation});text.value='';operation=null;await load();status.textContent=blocked?'Note saved to QuickBase. Reload to see the updated notes.':'Note saved to QuickBase.';}
  catch(e){if(e.status===409)blocked=true;status.textContent=e.message+' Your draft is retained.'+(e.status===409?' Reload latest notes, review the changes, then save again.':' Retry with the same text if the result is uncertain.');}
  finally{busy=false;controls();}
 });
 window.addEventListener('beforeunload',e=>{if(busy||text.value.trim()){e.preventDefault();e.returnValue='';}});
 return {open};
}
