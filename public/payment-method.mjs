export const transferGuidance='https://ras.mit.edu/grant-and-contract-administration/managing-projects/cost-transfers-on-sponsored-accounts';
export function recommendPaymentMethod({purpose='funding',destinationType='',recordedMethod='',postingDate='',today=new Date().toISOString().slice(0,10)}={}){
 if(purpose==='salary')return {method:'eSDS',reason:'Salary corrections normally use eSDS within 90 days; later corrections use the late salary distribution change process.',warning:'JV and BTR are not the recommended route for this salary correction.'};
 if(purpose==='cost-transfer'){
  if(destinationType==='cost-center')return {method:'BTR',reason:'MIT RAS specifies BTR when moving costs to a cost center.'};
  if(['internal-order','wbs'].includes(destinationType))return {method:'JV',reason:'MIT RAS specifies JV for other cost transfers. Sponsored transfers require justification, approvals and review.'};
  return {method:'JV',provisional:true,reason:'Provisional JV choice: establish the receiving cost-object type. MIT specifies BTR for a cost center and JV for other cost transfers.'};
 }
 const method=/budget transfer|^btr$/i.test(recordedMethod)?'BTR':'JV';
 return {method,provisional:true,reason:recordedMethod?`Starts from the recorded payment type (${recordedMethod}). This is commitment funding, so the cost-transfer rule alone does not establish the method. Confirm the receiving account and funding mechanism.`:'Provisional JV choice for commitment funding. Confirm the receiving account and funding mechanism; the RAS cost-transfer rule applies to corrections of costs already charged.'};
}
export function paymentMethodWarning(recommendation,chosen){return chosen===recommendation.method?'':`This is not the recommended payment method. Recommended: ${recommendation.method}. ${recommendation.reason} You may continue with ${chosen}.`;}

// BTR defaults are Brian's operational instructions (Dec 12, 2026).
// JV funding pair: Recommended Revenue GLs, page 3. These are suggestions, not fund-use permission.
export function suggestedTransferGls({method,purpose='funding',sourceType='',destinationType='',from=[],to=[]}={}){
 if(method==='BTR')return {from:sourceType==='internal-order'?'800706':'420226',to:destinationType==='internal-order'?'800705':'420226',reason:'BTR: general-account expense default 420226; internal orders use 800706 out / 800705 in. Confirm the account types and any expense-specific G/L.'};
 if(purpose==='funding'){
  if([...from,...to].some(r=>/^1\d{6}$/.test(r.account)))return {from:'',to:'',reason:'Atlas prohibits revenue transfer G/Ls 800325/800326 on 1xxxxxx balance-sheet internal orders. Select a permitted G/L or review whether BTR is appropriate.'};
  return {from:'800326',to:'800325',reason:'Ordinary JV funding transfer: 800326 Transfers Out / 800325 Transfers In; debit and credit totals must match.'};
 }
 return {from:'',to:'',reason:'For corrections of posted costs, use the original expense G/L where known. Revenue/funding G/Ls are not a substitute for an expense correction.'};
}
