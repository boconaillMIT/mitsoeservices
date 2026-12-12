import {moneyNumber} from './aeroastro-finance-model.mjs';

const stop=new Set('a an and are as at be by can cost costs expense expenses for from fund funds funding help i in is it me need of on or our pay payment please provide request requesting spend spending support that the this to use using want we with would'.split(' '));
const families=[['travel','trip','trips','conference','conferences','airfare','flight','flights'],['student','students'],['graduate','grad'],['undergraduate','undergrad'],['teaching','instruction','instructional','education','educational'],['equipment','instrument','instruments'],['fellowship','fellowships'],['scholarship','scholarships'],['research','researcher','researchers'],['renovation','renovations'],['salary','salaries'],['tuition'],['outreach'],['award','awards'],['lecture','lectures','lectureship','lectureships']];
function words(text){return String(text||'').toLowerCase().match(/[a-z0-9]+(?:['’-][a-z0-9]+)*/g)||[];}
function concept(word){return families.find(f=>f.includes(word))?.[0]||word;}
function terms(text){return [...new Set(words(text).filter(w=>w.length>2&&!stop.has(w)).map(concept))];}
function restriction(text){return /\b(only|restrict\w*|must|cannot|not for|may not|prohibit\w*|subject to|approval|permission|designat\w*|earmark\w*)\b/i.test(text);}
function prohibited(text,query){
 // Exclude explicit negative-use statements; retain all other conditions for review.
 return [...String(text).matchAll(/\b(?:not (?:to be used )?for|cannot (?:be used (?:for|to)|fund)|may not (?:be used (?:for|to)|fund)|prohibited (?:for|from))\s+([^.;\n]+)/gi)]
  .some(m=>terms(m[1].split(/\b(?:but|however)\b/i)[0]).some(t=>query.includes(t)));
}
export function suggestAccounts(data,reference,description,{unit='aeroastro',includeFaculty=false,today=new Date().toISOString().slice(0,10)}={}){
 const query=terms(String(description).slice(0,2000));
 if(data?.unit!==unit||data.kind!=='accounts'||!query.length||!data.currentAvailable)return [];
 const background=new Map((reference?.accounts||[]).map(a=>[a.account,a.entries]));
 return data.rows.filter(a=>/^\d{7}$/.test(a.account)&&a.status==='Open'&&(a.control==='DP'||includeFaculty&&a.control==='FC')&&(!a.endDate||a.endDate>=today)).flatMap(a=>{
  const sources=[{label:'Account name',text:a.name||''},{label:'Budget Office purpose',text:a.classification||''},
   ...(background.get(a.account)||[]).map(e=>({label:(reference?.sourceLabel||'Handover')+' · '+e.section,text:[e.text,...(e.fields||[]).map(([k,v])=>k+': '+v)].filter(Boolean).join('\n')})),
   ...(data.notes||[]).filter(n=>n.account===a.account).map(n=>({label:'Shared note'+(n.source?' · '+n.source:''),text:n.text||''}))];
  if(sources.some(s=>prohibited(s.text,query)))return [];
  const evidence=sources.map(s=>({...s,matches:query.filter(t=>terms(s.text).includes(t))})).filter(s=>s.matches.length);
  const matched=[...new Set(evidence.flatMap(s=>s.matches))];if(!matched.length)return [];
  const score=matched.length/query.length*10+evidence.reduce((n,s)=>n+s.matches.length*(s.label==='Account name'?2:1),0);
  return [{account:a,score,matched,evidence,conditions:sources.filter(s=>restriction(s.text))}];
 }).sort((a,b)=>b.score-a.score||a.account.account.localeCompare(b.account.account)).slice(0,5);
}

const node=(doc,tag,text)=>{const el=doc.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
export function setupAccountSuggestions({doc=document,getData,getReference,openAccount,unit='aeroastro',anchorId='finance-view-description',unitLabel='AeroAstro',controllerLabel='Department',introText,referenceLabel='Handover guidance'}){
 const anchor=doc.getElementById(anchorId);if(!anchor)return null;
 const box=node(doc,'section');box.className='card account-suggestions';box.id='account-suggestions';
 box.setAttribute('aria-labelledby','account-suggestions-title');
 const title=node(doc,'h2','Find an account for a request');title.id='account-suggestions-title';
 const intro=node(doc,'p',introText||'Describe the purpose, who benefits and any relevant program or faculty member. Potential matches use account names, handover guidance and shared notes. Check fund terms before charging.');
 const form=node(doc,'form'),label=node(doc,'label','Request description'),input=node(doc,'textarea');input.id='account-request-description';input.rows=3;input.maxLength=2000;input.required=true;input.placeholder='For example: conference travel for a '+unitLabel+' graduate student';label.htmlFor=input.id;label.append(input);
 const facultyLabel=node(doc,'label'),faculty=node(doc,'input');faculty.type='checkbox';facultyLabel.append(faculty,doc.createTextNode(' Include faculty-controlled accounts (requires the account holder’s approval)'));
 const submit=node(doc,'button','Suggest accounts');submit.type='submit';const clear=node(doc,'button','Clear');clear.type='button';
 const privacy=node(doc,'p','Your description stays in this browser tab. It is not saved or sent to an AI service.');privacy.className='small';
 const status=node(doc,'p');status.setAttribute('role','status');const results=node(doc,'div');
 form.append(label,facultyLabel,submit,clear);box.append(title,intro,form,privacy,status,results);anchor.before(box);
 function reset(){results.replaceChildren();status.textContent='';}
 function render(){
  reset();const data=getData();if(!data?.currentAvailable){status.textContent='Current '+unitLabel+' accounts must load before suggestions are available.';return;}
  const matches=suggestAccounts(data,getReference(),input.value,{unit,includeFaculty:faculty.checked});
  status.textContent=matches.length?`${matches.length} potential ${matches.length===1?'match':'matches'} · open accounts only · figures as of ${data.source?.asOf||'the latest account refresh'}. These are text matches, not funding approval.`:'No supported account match found. Try a more specific purpose, program or faculty name, or review the account list below.';
  if(!getReference())status.textContent+=' '+referenceLabel+' is unavailable.';
  if(data.notesAvailable===false)status.textContent+=' Shared notes are unavailable.';
  for(const match of matches){
   const article=node(doc,'article'),a=match.account,heading=node(doc,'h3'),button=node(doc,'button',a.account+' · '+a.name);button.type='button';button.addEventListener('click',()=>openAccount(a.account));heading.append(button);article.append(heading);
   const balance=moneyNumber(a.currentBalance);article.append(node(doc,'p',(a.control==='DP'?controllerLabel+' controlled':'Faculty controlled')+' · Current posted balance: '+(balance===null?'unavailable':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(balance))+(balance!==null&&balance<=0?' · No positive posted balance.':'')));
   article.append(node(doc,'p','Matched: '+match.matched.join(', ')));
   const details=node(doc,'details'),summary=node(doc,'summary','Why this account?');details.append(summary);
   for(const e of match.evidence)details.append(node(doc,'h4',e.label),node(doc,'p',e.text));article.append(details);
   if(match.conditions.length){const conditions=node(doc,'details');conditions.append(node(doc,'summary','Conditions to check'));
    for(const e of match.conditions)conditions.append(node(doc,'h4',e.label),node(doc,'p',e.text));article.append(conditions);}
   results.append(article);
  }
 }
 form.addEventListener('submit',e=>{e.preventDefault();if(input.value.trim())render();});input.addEventListener('input',reset);faculty.addEventListener('change',reset);
 clear.addEventListener('click',()=>{input.value='';faculty.checked=false;reset();});
 return {invalidate:reset};
}
