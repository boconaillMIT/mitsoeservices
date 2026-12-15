import {accountPurposeIntent,broadDepartmentEvidence,relatedGibPurpose} from './account-purpose-intent.mjs';
// Rules and their evidence arrive only with the authorized, encrypted reference.
// No account identifiers or private donor terms belong in this public module.
const patterns={ta:/\b(?:tas?|teaching assistants?)\b/i,ra:/\b(?:ras?|research assistants?)\b/i,research:/\bresearch\b/i,renovation:/\b(?:renovat\w*|construction|infrastructure)\b/i,salary:/\b(?:salary|salaries|sweb|payroll)\b/i,fellowship:/\bfellowships?\b/i,teaching:/\b(?:teach\w*|instruction\w*|course\w*)\b/i,travel:/\b(?:travel|conference|airfare|flights?)\b/i,equipment:/\b(?:equipment|instruments?|supplies|software)\b/i,lecture:/\blectur\w*\b/i,award:/\b(?:awards?|prizes?|medals?)\b/i,student:/\b(?:students?|graduates?|undergrads?|undergraduates?)\b/i,admin:/\b(?:admin\w*|financial officer|finance officer)\b/i};
export function evaluateAccountGuidance(reference,account,description,{inventoryAccount}={}){
 const rules=reference?.suggestionGuidance;
 if(rules?.version!==1||!Array.isArray(reference.accounts))return {allowed:false,conditions:[],evidence:[]};
 const rule=reference.accounts.find(r=>r.account===account)?.suggestionRule;
 // An unreviewed purpose is not inferred to be unrestricted.
 if(rule?.exclude)return {allowed:false,conditions:[],evidence:[]};
 const intent=accountPurposeIntent(description),gib=relatedGibPurpose(inventoryAccount,intent);
 if(!rule){
  if(!gib||inventoryAccount.account!==account)return {allowed:false,conditions:[],evidence:[]};
  return {allowed:true,conditional:true,purposes:intent.purposes,matchKind:'related-gib',matchReason:gib,conditions:[{label:'GIB budget scope',text:'Confirm that this classroom or equipment expense belongs on this GIB budget and allow for existing planned charges.'}],evidence:[{label:'Verified GIB account purpose',text:inventoryAccount.name},{label:'Purpose interpretation',text:intent.reasons.join(' ')||gib}]};
 }

 const purposes=[...new Set([...Object.keys(patterns).filter(k=>patterns[k].test(description)),...intent.purposes])];
 if((rule.block||[]).some(k=>purposes.includes(k)))return {allowed:false,conditions:[],evidence:[]};
 if(rule.only?.length&&!rule.only.some(k=>purposes.includes(k)))return {allowed:false,conditions:[],evidence:[]};
 const conditions=(rule.conditions||[]).map(e=>({label:e.label,text:e.text}));
 const broad=!rule.only?.length&&broadDepartmentEvidence(rule);
 return {allowed:true,purposes,matchKind:broad&&purposes.length?'broad-discretionary':null,matchReason:broad&&purposes.length?'The account-specific handover permits broad departmental discretion. This is a broader funding option for the described Institute purpose.':null,conditions,evidence:(rule.evidence||[]).map(e=>({label:e.label,text:e.text})),conditional:!!rule.conditional};
}
