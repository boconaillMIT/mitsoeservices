import {SOURCE_FIELDS} from './budget-source-fields.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const sourceEditorLink=line=>`<details class="meeting-source"><summary data-source-summary="${line.record_id}">Edit source ask</summary><div data-source-panel="${line.record_id}"></div></details>`;
export function bindSourceEditor({content,cycle,api,getData,dirty,reload,status}){
 const snapshots=new Map();
 content.addEventListener('click',async e=>{const summary=e.target.closest('[data-source-summary]');if(!summary)return;const id=summary.dataset.sourceSummary,panel=content.querySelector(`[data-source-panel="${id}"]`);if(panel.querySelector('form'))return;
  panel.textContent='Loading the current QuickBase source request…';
  try{const line=getData().lines.find(l=>l.record_id===id),r=await fetch(api+'?'+new URLSearchParams({cycle,view:'source-ask',unit:line.unit_key,record_id:id}),{cache:'no-store'}),j=await r.json();if(!r.ok)throw Error(j.error||'Source ask unavailable.');snapshots.set(id,j);
   panel.innerHTML=`<form data-source-form="${id}"><p><strong>Changes here update the underlying QuickBase budget request.</strong> HQ funding recommendations are edited separately.</p>${SOURCE_FIELDS.map(([key,label,type])=>`<label>${label}${type==='text'?`<textarea name="${key}" maxlength="2000" required>${esc(j.values[key])}</textarea>`:`<input name="${key}" type="number" min="0" max="1000000000000" step="1" value="${j.values[key]??''}">`}</label>`).join('')}<p>Total requested: <strong data-source-total></strong></p><p>Blank funding fields remain blank. Original workbook context and historical approved funding are preserved.</p><button type="submit">Review changes to QuickBase…</button><span data-source-message role="status"></span></form>`;updateTotal(panel.querySelector('form'));
  }catch(error){panel.textContent=error.message+' Close and reopen to retry.';}
 });
 function updateTotal(form){const b=form.elements.recurring.value,n=form.elements.onetime.value;form.querySelector('[data-source-total]').textContent=b===''&&n===''?'Not entered':'$'+((Number(b)||0)+(Number(n)||0)).toLocaleString('en-US');}
 content.addEventListener('input',e=>{const form=e.target.closest('[data-source-form]');if(!form)return;dirty.add('source-'+form.dataset.sourceForm);updateTotal(form);form.querySelector('[data-source-message]').textContent='Unsaved source changes';});
 content.addEventListener('submit',async e=>{const form=e.target.closest('[data-source-form]');if(!form)return;e.preventDefault();e.stopImmediatePropagation();const id=form.dataset.sourceForm,msg=form.querySelector('[data-source-message]'),snapshot=snapshots.get(id),line=getData().lines.find(l=>l.record_id===id),values=Object.fromEntries(SOURCE_FIELDS.map(([key,,type])=>[key,type==='text'?form.elements[key].value.trim():form.elements[key].value===''?null:Number(form.elements[key].value)]));
  const changes=SOURCE_FIELDS.filter(([key])=>snapshot.values[key]!==values[key]).map(([key,label])=>`${label}: ${snapshot.values[key]??'(blank)'} → ${values[key]??'(blank)'}`);
  if(!changes.length){dirty.delete('source-'+id);msg.textContent='No source changes to save.';return;}
  if([...dirty].some(key=>key!=='source-'+id)){msg.textContent='Save other edited requests or decisions first.';return;}
  const confirmed=confirm(`Update the original QuickBase budget request?\n\n${line.unit_label}: ${line.description}\n\n${changes.join('\n')}\n\nThis updates the request used throughout the site and in Excel. Percentage-based recommendations recalculate if the ask changes; fixed-dollar recommendations remain fixed.\n\nSave these source changes to QuickBase?`);
  if(!confirmed){msg.textContent='Not saved. Your edits remain here.';return;}
  const button=form.querySelector('button');button.disabled=true;msg.textContent='Saving source request to QuickBase…';
  try{const r=await fetch(api,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({cycle,unit:line.unit_key,record_id:id,action:'source-ask',source_version:snapshot.version,values,confirm_source_update:true})}),j=await r.json();if(!r.ok)throw Error(j.error||'Source request was not saved.');dirty.delete('source-'+id);await reload();status.textContent='Source request saved to QuickBase. Roll-up totals refreshed.';}catch(error){msg.textContent=error.message;}finally{button.disabled=false;}
 });
}
