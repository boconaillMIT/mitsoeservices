import {setupAccountSuggestions} from './aeroastro-account-suggestions.mjs';
import {schoolSuggestionSource} from './school-account-suggestions.mjs';
import {accountNoteRequest} from './report-account-notes.mjs';
import {suggestionFeedbackNote} from './account-suggestion-feedback.mjs';

export async function saveCommitmentSuggestionFeedback(row,feedback,request=accountNoteRequest){
 const text=suggestionFeedbackNote(feedback),current=await request(row);
 if(current.canWrite!==true)throw Error('You do not have permission to add account notes.');
 await request(row,{text,version:current.version,operationId:feedback.operationId});
 return request(row);
}

export async function loadCommitmentSuggestionAccounts(fetcher=fetch){
 const options={credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(60000)};
 const [balances,guidance]=await Promise.all([fetcher('/.netlify/functions/published-report',options),fetcher('/.netlify/functions/report-account-links',options)]);
 if(!balances.ok||!guidance.ok)throw Error('Account suggestions are unavailable. Retry to load the current account list and guidance.');
 const report=(await balances.json()).result,links=await guidance.json();
 if(!Array.isArray(report?.rows)||!Array.isArray(links.accounts)||links.fy!=='FY'+report.period?.slice(0,4))throw Error('The account period changed. Retry suggestions.');
 const seen=new Set(),index=new Map();
 for(const row of links.accounts){if(index.has(row.key))throw Error('Account guidance is ambiguous. Retry suggestions.');index.set(row.key,row);}
 return {...report,rows:report.rows.map(row=>{if(!/^\d{7}$/.test(row.key)||seen.has(row.key))throw Error('Account inventory is unavailable.');seen.add(row.key);const link=index.get(row.key);return {...row,account_record_id:link?.recordId||null,account_guidance:link?.guidance||null};})};
}
export function proposedSource(preparation,account){
 if(!/^\d{7}$/.test(account?.key)||account.balance===null||!['DP','FC'].includes(account.account_guidance?.control)||account.account_guidance.closedMoved)throw Error('Choose an eligible open account from the suggestions.');
 return {...preparation,from:[{account:account.key,amount:preparation.amount}]};
}
export function setupCommitmentSuggestions({doc=document,onSelected,fetcher=fetch}){
 let result=null,generation=0;
 const review=doc.createElement('div');review.id='cp-suggestion-selection';doc.getElementById('cp-suggestion-anchor').before(review);
 const lookup=key=>result?.rows.find(r=>r.key===key);
 const element=(tag,text)=>{const node=doc.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
 const controller=setupAccountSuggestions({doc,unit:'school',unitLabel:'SoE',controllerLabel:'School',anchorId:'cp-suggestion-anchor',referenceLabel:'QuickBase account guidance',
  introText:'Describe the commitment’s purpose to find potential source accounts using the same matching as the account balances view. Matches use account names, fund descriptions, restrictions and explanatory notes. Check the fund conditions before using an account.',
  getData:()=>schoolSuggestionSource(result,'all').data,getReference:()=>schoolSuggestionSource(result,'all').reference,
  onFeedback:async feedback=>{const account=lookup(feedback.account);if(!account)throw Error('Reload the account suggestions before saving.');const latest=await saveCommitmentSuggestionFeedback(account,feedback);account.account_guidance={control:latest.account.control,description:latest.account.fundDescription||'',restriction:latest.account.fundRestriction||'',notes:latest.account.notes||'',closedMoved:latest.account.flags?.closedMoved===true};clearChoice();},
  openAccount:key=>{
   review.replaceChildren();const account=lookup(key);if(!account)return;
   review.append(element('h3',`Review suggested account ${account.key} · ${account.name}`),element('p','Using this account replaces the source splits only in the payment details you copy below. The existing QuickBase payment stays unchanged.'));
   if(account.account_guidance?.control==='FC')review.append(element('p','Faculty-controlled account: obtain the account holder’s approval before charging.'));
   if(/^[1-9]\d*$/.test(String(account.account_record_id||''))){const a=element('a','View account details →');a.href='/soe-hq/account-review/'+account.account_record_id;a.target='_blank';a.rel='noopener noreferrer';review.append(a);}
   const use=element('button','Use as sole source in this preparation');use.type='button';use.addEventListener('click',()=>{onSelected(account);review.replaceChildren(element('p',`Proposed source: ${account.key} · ${account.name}`));const clear=element('button','Restore recorded source accounts');clear.type='button';clear.addEventListener('click',()=>{onSelected(null);review.replaceChildren();});review.append(clear);});review.append(use);
  }
 });
 // Keep the explicit account-choice controls immediately after the suggestions.
 doc.getElementById('cp-suggestion-anchor').before(review);
 const status=doc.getElementById('cp-suggestion-status'),retry=doc.getElementById('cp-suggestion-retry');
 const clearChoice=()=>{review.replaceChildren();onSelected(null);},box=doc.getElementById('account-suggestions');
 box.addEventListener('input',clearChoice);
 box.addEventListener('click',event=>{if(event.target.closest('button')?.textContent==='Clear')clearChoice();});
 let current=null;
 async function prepare(commitment){
  const run=++generation;current=commitment;result=null;controller.invalidate();clearChoice();
  doc.getElementById('account-request-description').value=[commitment.title,commitment.category,commitment.department,commitment.recipient].filter(Boolean).join(' · ').slice(0,2000);
  status.textContent='Loading source accounts and QuickBase guidance…';retry.disabled=true;
  try{const loaded=await loadCommitmentSuggestionAccounts(fetcher);if(run!==generation)return;result=loaded;status.textContent='Source accounts loaded. Edit the request description if needed, then choose Suggest accounts.';}
  catch(error){if(run===generation)status.textContent=error.message;}
  finally{if(run===generation)retry.disabled=false;}
 }
 retry.addEventListener('click',()=>{if(current)prepare(current);});
 return {prepare,reset(){generation++;current=null;result=null;controller.invalidate();review.replaceChildren();status.textContent='';}};
}
