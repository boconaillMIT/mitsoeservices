import {accountPurposeIntent} from './account-purpose-intent.mjs';
import {uniqueSuggestionEvidence} from './account-suggestion-evidence.mjs';
import {checkAccountPurpose} from './account-purpose-check.mjs';
import {evaluateAccountGuidance,evaluateSchoolAccountGuidance} from './account-guidance.mjs';
import {moneyNumber} from './aeroastro-finance-model.mjs';
import {excludedBySuggestionFeedback,stripSuggestionFeedback} from './account-suggestion-feedback.mjs';

const stop=new Set('contribute contributes contributed contributing contribution contributions donate donates donated donating donation donations gift gifts dollar dollars party parties a an and are as at be by can cost costs expense expenses for from fund funds funding help i in is it me need of on or our pay payment please provide request requesting spend spending support that the this to use using want we with would'.split(' '));
const families=[['travel','trip','trips','conference','conferences','airfare','flight','flights'],['student','students'],['graduate','grad'],['undergraduate','undergrad'],['teaching','instruction','instructional','education','educational'],['equipment','instrument','instruments'],['fellowship','fellowships'],['scholarship','scholarships'],['research','researcher','researchers'],['renovation','renovations'],['salary','salaries'],['tuition'],['outreach'],['award','awards'],['lecture','lectures','lectureship','lectureships']];
function words(text){return String(text||'').toLowerCase().match(/[a-z0-9]+(?:['’-][a-z0-9]+)*/g)||[];}
function concept(word){return families.find(f=>f.includes(word))?.[0]||word;}
function terms(text){return [...new Set(words(text).filter(w=>w.length>2&&!stop.has(w)&&!/^\d+(?:[km])?$/.test(w)).map(concept))];}
export const accountSuggestionTerms=terms;
function restriction(text){return /\b(only|restrict\w*|must|cannot|not for|may not|prohibit\w*|subject to|approval|permission|designat\w*|earmark\w*)\b/i.test(text);}
function prohibited(text,query){
 // Exclude explicit negative-use statements; retain all other conditions for review.
 return [...String(text).matchAll(/\b(?:not (?:to be used )?for|cannot (?:be used (?:for|to)|fund)|may not (?:be used (?:for|to)|fund)|prohibited (?:for|from))\s+([^.;\n]+)/gi)]
  .some(m=>terms(m[1].split(/\b(?:but|however)\b/i)[0]).some(t=>query.includes(t)));
}
export function suggestAccounts(data,reference,description,{unit='aeroastro',includeFaculty=false,today=new Date().toISOString().slice(0,10),amount=null}={}){
 if(checkAccountPurpose(description).flagged)return [];
 const intent=accountPurposeIntent(String(description).slice(0,2000)),needed=moneyNumber(amount),query=terms(intent.expanded);
 if(needed===null||needed<=0)return [];
 if(data?.unit!==unit||data.kind!=='accounts'||!query.length||!data.currentAvailable)return [];
 const background=new Map((reference?.accounts||[]).map(a=>[a.account,a.entries]));
 return data.rows.filter(a=>moneyNumber(a.currentBalance)!==null&&moneyNumber(a.currentBalance)>=needed&&/^\d{7}$/.test(a.account)&&a.status==='Open'&&(a.control==='DP'||includeFaculty&&a.control==='FC')&&(!a.endDate||a.endDate>=today)).flatMap(a=>{
  const guidance=unit==='aeroastro'?evaluateAccountGuidance(reference,a.account,description,{inventoryAccount:a}):unit==='school'?evaluateSchoolAccountGuidance(reference,a.account,description,{inventoryAccount:a}):null;
  if(guidance&&!guidance.allowed)return [];
  let sources=[{label:'Account name',text:a.name||''},{label:'Budget Office purpose',text:a.classification||''},
   ...(background.get(a.account)||[]).map(e=>({label:(reference?.sourceLabel||'Handover')+' · '+e.section,text:[...(guidance?[e.section]:[]),e.text,...(e.fields||[]).map(([k,v])=>k+': '+v)].filter(Boolean).join('\n')})),
   ...(data.notes||[]).filter(n=>n.account===a.account).map(n=>({label:'Shared note'+(n.source?' · '+n.source:''),text:n.text||''}))];
  if(excludedBySuggestionFeedback(sources.map(s=>s.text).join('\n'),query,terms))return [];
  sources=sources.map(s=>({...s,text:stripSuggestionFeedback(s.text)}));
  const sourceText=sources.map(s=>s.text).join('\n');
  if(/\bprofessorship\b|\bendowed chair\b|\bchair account\b/i.test(sourceText)){
   const holder=a.currentHolder||/\bcurrent (?:chair\s*)?holder\s*:\s*([^;\n.]+)/i.exec(sourceText)?.[1]||'';
   const holderTerms=terms(holder).filter(t=>!['professor','prof','dr','holder','current'].includes(t));
   const namedHolder=holderTerms.length>0&&holderTerms.every(t=>query.includes(t));
   const salary=/\b(salar(?:y|ies)|benefits?)\b/i.test(description);
   const permitted=[...sourceText.matchAll(/\bpermitted (?:holder )?expenses\s*:\s*([^;\n.]+)/gi)].some(m=>terms(m[1]).some(t=>query.includes(t)));
   if(!namedHolder||!salary&&!permitted)return [];
   sources.push({label:'Professorship restriction',text:'Only the current holder’s salary and benefits, and explicitly permitted expenses directly linked to that holder. Confirm the fund terms before charging.'});
  }
  if(sources.some(s=>(unit==='school'||!guidance||s.label.startsWith('Shared note'))&&prohibited(s.text,query)))return [];
  if(guidance)sources.push(...guidance.evidence);
  const evidence=uniqueSuggestionEvidence(sources).map(s=>({...s,matches:query.filter(t=>terms(s.text).includes(t))})).filter(s=>s.matches.length);
  const matched=[...new Set(evidence.flatMap(s=>s.matches))];if(!matched.length&&guidance?.matchReason)matched.push(...(guidance.purposes||[]));if(!matched.length)return [];
  const score=(guidance?.conditional?-20:0)+(guidance?.matchKind==='related-gib'?24:guidance?.matchKind==='broad-discretionary'?3:0)+matched.length/query.length*10+evidence.reduce((n,s)=>n+s.matches.length*(s.label==='Account name'?2:1),0);
  return [{account:a,score,matched,evidence,matchKind:guidance?.matchKind||null,matchReason:guidance?.matchReason||null,conditions:uniqueSuggestionEvidence([...(guidance?.conditions||[]),...sources.filter(s=>restriction(s.text))])}];
 }).sort((a,b)=>b.score-a.score||a.account.account.localeCompare(b.account.account)).slice(0,5);
}

const node=(doc,tag,text)=>{const el=doc.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
export function setupAccountSuggestions({doc=document,getData,getReference,openAccount,onFeedback,getAmount,unit='aeroastro',anchorId='finance-view-description',unitLabel='AeroAstro',controllerLabel='Department',introText,referenceLabel='Handover guidance'}){
 const anchor=doc.getElementById(anchorId);if(!anchor)return null;
 if(!doc.getElementById('account-suggestions-styles')){const css=doc.createElement('link');css.id='account-suggestions-styles';css.rel='stylesheet';css.href='/account-suggestions.css';doc.head.append(css);}
 const box=node(doc,'section');box.className='card account-suggestions';box.id='account-suggestions';
 box.setAttribute('aria-labelledby','account-suggestions-title');
 const title=node(doc,'h2','Find an account for a request');title.id='account-suggestions-title';
 const intro=node(doc,'p',introText||'Describe the purpose, who benefits and any relevant program or faculty member. Potential matches use account names, handover guidance and shared notes. Check fund terms before charging.');
 const form=node(doc,'form'),label=node(doc,'label','Request description'),input=node(doc,'textarea');input.id='account-request-description';input.rows=3;input.maxLength=2000;input.required=true;input.placeholder='For example: conference travel for a '+unitLabel+' graduate student';label.htmlFor=input.id;label.append(input);
 const amountLabel=node(doc,'label','Amount needed'),amountInput=node(doc,'input');amountInput.id='account-request-amount';amountInput.type='number';amountInput.min='0.01';amountInput.step='0.01';amountInput.required=true;amountInput.readOnly=Boolean(getAmount);amountLabel.htmlFor=amountInput.id;amountLabel.append(amountInput);
 const facultyLabel=node(doc,'label'),faculty=node(doc,'input');faculty.type='checkbox';facultyLabel.append(faculty,doc.createTextNode(' Include faculty-controlled accounts (requires the account holder’s approval)'));
 const submit=node(doc,'button','Suggest accounts');submit.type='submit';const clear=node(doc,'button','Clear');clear.type='button';
 const privacy=node(doc,'p',onFeedback?'Your description stays in this browser tab unless you save feedback. Saving feedback adds the purpose and reason to shared account notes. Nothing is sent to an AI service.':'Your description stays in this browser tab. It is not saved or sent to an AI service.');privacy.className='small';
 const status=node(doc,'p');status.setAttribute('role','status');const results=node(doc,'div');
 const feedbackNotice=node(doc,'div');feedbackNotice.setAttribute('role','status');
 form.append(label,amountLabel,facultyLabel,submit,clear);box.append(title,intro,form,privacy,status,feedbackNotice,results);anchor.before(box);
 function reset(){results.replaceChildren();status.textContent='';feedbackNotice.replaceChildren();}
 function render(){
  reset();const purpose=checkAccountPurpose(input.value);if(purpose.flagged){status.textContent=purpose.message;return;}const data=getData();if(!data?.currentAvailable){status.textContent='Current '+unitLabel+' accounts must load before suggestions are available.';return;}
  const needed=moneyNumber(getAmount?getAmount():amountInput.value);if(getAmount)amountInput.value=needed??'';if(needed===null||needed<=0){status.textContent='Enter the amount needed before requesting suggestions. Only accounts with a verified posted balance covering that amount are eligible.';return;}
  const matches=suggestAccounts(data,getReference(),input.value,{unit,includeFaculty:faculty.checked,amount:needed});
  status.textContent=matches.length?`${matches.length} potential ${matches.length===1?'match':'matches'} · open accounts only · figures as of ${data.source?.asOf||'the latest account refresh'}. These are purpose matches, not funding approval.`:'No eligible account match with a verified balance covering the amount was found. Check the amount, purpose and fund conditions.';
  if(unit==='aeroastro'&&getReference()?.suggestionGuidance?.version!==1)status.textContent+=' Verified fund restrictions must load before AeroAstro suggestions are available.';
  if(!getReference())status.textContent+=' '+referenceLabel+' is unavailable.';
  if(data.notesAvailable===false)status.textContent+=' Shared notes are unavailable.';
  for(const match of matches){
   const article=node(doc,'article'),a=match.account,heading=node(doc,'h3'),button=node(doc,'button',a.account+' · '+a.name);button.type='button';button.addEventListener('click',()=>openAccount(a.account));heading.append(button);article.append(heading);
   const balance=moneyNumber(a.currentBalance);article.append(node(doc,'p',(a.control==='DP'?controllerLabel+' controlled':'Faculty controlled')+' · Current posted balance: '+(balance===null?'unavailable':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(balance))+(balance!==null&&balance<=0?' · No positive posted balance.':'')));
   if(match.matchReason)article.append(node(doc,'p',(match.matchKind==='broad-discretionary'?'Broader discretionary option: ':'Related GIB budget: ')+match.matchReason));
   article.append(node(doc,'p','Matched purpose: '+match.matched.join(', ')));
   const details=node(doc,'details'),summary=node(doc,'summary','Why this account?');details.append(summary);
   for(const e of match.evidence)details.append(node(doc,'h4',e.label),node(doc,'p',e.text));article.append(details);
   if(match.conditions.length){const conditions=node(doc,'details');conditions.open=unit==='aeroastro';conditions.append(node(doc,'summary','Fund restrictions and checks'));
    for(const e of match.conditions)conditions.append(node(doc,'h4',e.label),node(doc,'p',e.text));article.append(conditions);}
   if(onFeedback&&data.canNote===true){
    const feedback=node(doc,'details');feedback.append(node(doc,'summary','Not suitable — add reason'));
    const editor=node(doc,'form'),purposeLabel=node(doc,'label','Purpose to exclude'),purpose=node(doc,'input'),reasonLabel=node(doc,'label','Why is this account unsuitable?'),reason=node(doc,'textarea');
    purpose.value=input.value.trim().slice(0,1000);purpose.maxLength=1000;purpose.required=true;reason.rows=3;reason.maxLength=2500;reason.required=true;purposeLabel.append(purpose);reasonLabel.append(reason);
    const note=node(doc,'p','This excludes this account for requests containing this purpose. Edit the purpose if the exclusion should cover a broader or narrower use. Your reason will be shared in the account notes.'),save=node(doc,'button','Save reason and exclude'),message=node(doc,'p');save.type='submit';message.setAttribute('role','status');editor.append(purposeLabel,reasonLabel,note,save,message);feedback.append(editor);article.append(feedback);
    let operation=null,busy=false;editor.addEventListener('input',()=>{operation=null;});
    editor.addEventListener('submit',async event=>{event.preventDefault();if(busy)return;const savedPurpose=purpose.value.trim(),savedReason=reason.value.trim();if(!terms(savedPurpose).filter(t=>!/^fy\d{2,4}$/.test(t)).length){message.textContent='Enter a more specific purpose.';return;}busy=true;save.disabled=true;purpose.disabled=reason.disabled=true;operation||=crypto.randomUUID();message.textContent='Saving feedback to account notes…';
     try{await onFeedback({account:a.account,purpose:savedPurpose,reason:savedReason,action:'Exclude',operationId:operation});render();feedbackNotice.replaceChildren(node(doc,'p',`Reason saved to ${a.account}’s shared notes. This account is excluded for the matching purpose.`));
      const undo=node(doc,'button','Undo this exclusion');undo.type='button';let undoOperation=null;undo.addEventListener('click',async()=>{undo.disabled=true;undoOperation||=crypto.randomUUID();try{await onFeedback({account:a.account,purpose:savedPurpose,reason:'Undo the earlier suggestion exclusion for this purpose.',action:'Allow',operationId:undoOperation});render();feedbackNotice.replaceChildren(node(doc,'p','Exclusion undone. Both notes remain in the account history.'));}catch(error){undo.disabled=false;feedbackNotice.append(node(doc,'p',error.message));}});feedbackNotice.append(undo);
     }catch(error){message.textContent=error.message+' Your reason is retained. Retry after reviewing any account changes.';if(error.signInRequired){const signIn=node(doc,'a','Sign in with MIT in a new tab');signIn.href='/auth-login?returnTo='+encodeURIComponent((globalThis.location?.pathname||'/soe-hq')+(globalThis.location?.search||''));signIn.target='_blank';signIn.rel='noopener noreferrer';message.append(doc.createTextNode(' '),signIn);}}
     finally{busy=false;save.disabled=false;purpose.disabled=reason.disabled=false;}
    });
   }
   results.append(article);
  }
 }
 form.addEventListener('submit',e=>{e.preventDefault();if(input.value.trim())render();});input.addEventListener('input',reset);amountInput.addEventListener('input',reset);faculty.addEventListener('change',reset);
 clear.addEventListener('click',()=>{input.value='';if(!getAmount)amountInput.value='';faculty.checked=false;reset();});
 return {invalidate(){reset();if(getAmount)amountInput.value=moneyNumber(getAmount())??'';}};
}
