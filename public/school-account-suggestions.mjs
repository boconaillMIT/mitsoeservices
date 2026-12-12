import {schoolSuggestionFeedback} from './account-suggestion-notes.mjs';
import {setupAccountSuggestions} from './account-suggestions.mjs';

const plain=v=>String(v||'').replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|amp|lt|gt|quot|#39);/g,s=>({'&nbsp;':' ','&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&#39;':"'"}[s]));
export function schoolSuggestionSource(result,view='all'){
 const rows=(result?.rows||[]).filter(r=>view!=='deans'||r.deans_discretionary);
 return {
  data:{unit:'school',kind:'accounts',canNote:result?.can_write_account_notes===true,currentAvailable:Boolean(result),source:{asOf:result?'balance period '+result.period:''},notes:[],rows:rows.map(r=>({account:r.key,name:r.name,control:r.account_guidance?.control||'',status:r.account_guidance&&!r.account_guidance.closedMoved&&r.balance!==null?'Open':'Closed',currentBalance:r.balance}))},
  reference:rows.some(r=>r.account_guidance)?{sourceLabel:'QuickBase',accounts:rows.filter(r=>r.account_guidance).map(r=>({account:r.key,entries:[['Fund description',r.account_guidance.description],['Fund restrictions',r.account_guidance.restriction],['Explanatory notes',r.account_guidance.notes]].filter(([,text])=>text).map(([section,text])=>({section,text:plain(text),fields:[]}))}))}:null
 };
}

export function setupSchoolSuggestions({getResult,getView,onAccount,doc=document}){
 return setupAccountSuggestions({doc,unit:'school',unitLabel:'SoE',controllerLabel:'School',anchorId:'published-status',referenceLabel:'QuickBase account guidance',
  introText:'Describe the purpose, who benefits and any relevant program. Potential matches use QuickBase fund descriptions, restrictions, explanatory notes and account names. Suggestions follow the selected account view; check fund terms before charging.',
  onFeedback:schoolSuggestionFeedback({getResult}),
  getData:()=>schoolSuggestionSource(getResult(),getView()).data,
  getReference:()=>schoolSuggestionSource(getResult(),getView()).reference,
  openAccount:key=>{if(onAccount)return onAccount(key);const row=getResult()?.rows.find(r=>r.key===key);if(/^[1-9]\d*$/.test(String(row?.account_record_id||'')))location.assign('/soe-hq/account-review/'+row.account_record_id);}
 });
}
