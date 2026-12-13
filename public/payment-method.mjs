export const transferGuidance='https://ras.mit.edu/grant-and-contract-administration/managing-projects/cost-transfers-on-sponsored-accounts';
// Brian's MIT cost-object prefix guidance, Dec 13, 2026. Inferences remain editable.
export function inferAccountType(account){
 const id=String(account||'').trim();if(!/^\d{7}$/.test(id))return {type:'',inferred:false,possibleWbs:false};
 const type={'1':'cost-center','2':'internal-order','3':'internal-order','6':'wbs'}[id[0]]||'';
 return {type,inferred:Boolean(type),possibleWbs:id[0]==='2'};
}
export function inferAllocationType(rows){
 const types=rows.map(r=>inferAccountType(r.account)),known=new Set(types.map(r=>r.type).filter(Boolean));
 return {type:rows.length&&types.every(r=>r.type)&&known.size===1?[...known][0]:'',possibleWbs:types.some(r=>r.possibleWbs),mixed:known.size>1,unknown:types.some(r=>!r.type)};
}
export function recommendPaymentMethod({purpose='funding',sourceType='',destinationType='',destinationUnresolved=false,recordedMethod=''}={}){
 if(purpose==='salary')return {method:'eSDS',reason:'Salary corrections normally use eSDS within 90 days; later corrections use the late salary distribution change process.'};
 if(destinationType==='cost-center')return {method:'BTR',reason:'The receiving account is a cost center. Use BTR; cost center to cost center is BTR.'};
 if(sourceType==='cost-center'&&!destinationType&&!destinationUnresolved)return {method:'BTR',provisional:true,reason:'The known source is a cost center. Default to BTR while the receiving account is entered and its type confirmed.'};
 if(['internal-order','wbs'].includes(destinationType))return {method:'JV',reason:'MIT RAS specifies JV for cost transfers to an internal order or WBS. Sponsored transfers require justification and review.'};
 if(destinationUnresolved)return {method:null,provisional:true,reason:'The receiving account types are unknown or mixed. Review the account-type selection before choosing the payment method.'};
 if(/budget transfer|^btr$/i.test(recordedMethod))return {method:'BTR',provisional:true,reason:'Starts from the recorded Budget Transfer type. Confirm the receiving account and its type.'};
 if(/journal voucher|^jv$/i.test(recordedMethod))return {method:'JV',provisional:true,reason:'Starts from the recorded Journal Voucher type. Confirm the receiving account and its type.'};
 return {method:null,provisional:true,reason:'Payment method not yet determined. Identify the source and receiving account types; a receiving cost center uses BTR, while other cost transfers use JV.'};
}
export function paymentMethodWarning(recommendation,chosen){
 if(!chosen||chosen===recommendation.method)return '';
 if(!recommendation.method)return 'No payment method has been recommended yet. '+recommendation.reason;
 return `${recommendation.provisional?'This differs from the provisional payment method.':'This is not the recommended payment method.'} Recommended: ${recommendation.method}. ${recommendation.reason} You may continue with ${chosen}.`;
}

// BTR defaults are Brian's operational instructions (Dec 12, 2026).
// JV funding pair: Recommended Revenue GLs, page 3. These are suggestions, not fund-use permission.
export function suggestedTransferGls({method,purpose='funding',sourceType='',destinationType='',from=[],to=[]}={}){
 if(!['BTR','JV'].includes(method))return {from:'',to:'',reason:'Select a payment method after confirming the account types.'};
 if(method==='BTR')return {from:sourceType==='internal-order'?'800706':'420226',to:destinationType==='internal-order'?'800705':'420226',reason:'BTR: general-account expense default 420226; internal orders use 800706 out / 800705 in. Confirm the account types and any expense-specific G/L.'};
 if(purpose==='funding'){
  if([...from,...to].some(r=>/^1\d{6}$/.test(r.account)))return {from:'',to:'',reason:'A 1-prefix account is a cost center. Review BTR before using JV revenue-transfer G/Ls; select a permitted G/L if overriding the recommendation.'};
  return {from:'800326',to:'800325',reason:'Ordinary JV funding transfer: 800326 Transfers Out / 800325 Transfers In; debit and credit totals must match.'};
 }
 return {from:'',to:'',reason:'For corrections of posted costs, use the original expense G/L where known. Revenue/funding G/Ls are not a substitute for an expense correction.'};
}
