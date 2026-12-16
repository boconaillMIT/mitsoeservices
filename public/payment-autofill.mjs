import {paymentHelperId} from './payment-helper-config.mjs';
export async function readPaymentJson(response){
 if(response.status===401)throw Object.assign(Error('Your SoE Services sign-in has expired. Use Sign in again below in a separate tab, then return here and retry the same confirmation. Your entered details are still on this page. Do not submit another JV or BTR.'),{code:'AUTH_REQUIRED'});
 if(response.status===403)throw Error('Your account is not authorized for this operation. School-wide Write or Administrator access is required. Your entered details are retained.');
 try{return await response.json();}catch{throw Error('The payment service did not return a valid confirmation. Your entered details are retained. Retry the same confirmation; do not submit another JV or BTR.');}
}
export async function downloadJvPreparation(preparation){const response=await fetch('/.netlify/functions/commitments-processor',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'jv-upload',preparation}),signal:AbortSignal.timeout(60000)});if(!response.ok){const error=await readPaymentJson(response);throw Error(error.error||'JV preparation unavailable.');}return response.blob();}
export async function openPaymentAutofill(p){
 if(!globalThis.chrome?.runtime?.sendMessage)throw Error('Automatic filling needs the MIT SoE form helper in Chrome or Edge. Use the helper setup link below, or download the JV upload and use the MIT form directly.');
 if(p.method==='BTR')await new Promise((resolve,reject)=>chrome.runtime.sendMessage(paymentHelperId,{action:'capabilities'},result=>{const error=chrome.runtime.lastError;if(error||!result?.wholeDollarBtr)return reject(Error('Update the MIT SoE form helper to version 0.1.1 or later before BTR autofill: download the current helper, replace its files and click Reload on the browser Extensions page.'));resolve();}));
 if(p.method==='JV')await new Promise((resolve,reject)=>chrome.runtime.sendMessage(paymentHelperId,{action:'capabilities'},result=>{const error=chrome.runtime.lastError;if(error||!result?.jvNative)return reject(Error('Update and reload the MIT SoE payment form helper to version 0.1.5 or later for native Atlas JV entry (No upload). Your preparation is retained.'));resolve();}));
 const explanation=String(p.explanation||`Commitment #${p.commitment_id}: ${p.title}`).slice(0,2000),payload={method:p.method,year:p.year,date:p.date,purpose:p.purpose,base:p.base,explanation,from:p.from,to:p.to};
 for(const r of [...p.from,...p.to])if(!/^\d{6}$/.test(r.gl||''))throw Error('Enter a six-digit G/L for each allocation before automatic filling.');

 return new Promise((resolve,reject)=>chrome.runtime.sendMessage(paymentHelperId,{action:'prepare',payload},result=>{const err=chrome.runtime.lastError;if(err||!result?.opened)return reject(Error(result?.error||'Install or enable the MIT SoE form helper in this browser first.'));resolve(result);}));
}
