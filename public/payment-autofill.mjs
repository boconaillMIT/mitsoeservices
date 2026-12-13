import {paymentHelperId} from './payment-helper-config.mjs';
export async function downloadJvPreparation(preparation){const response=await fetch('/.netlify/functions/commitments-processor',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'jv-upload',preparation}),signal:AbortSignal.timeout(60000)});if(!response.ok){const error=await response.json();throw Error(error.error||'JV preparation unavailable.');}return response.blob();}
export async function openPaymentAutofill(p){
 if(!globalThis.chrome?.runtime?.sendMessage)throw Error('Automatic filling needs the MIT SoE form helper in Chrome or Edge. Use the helper setup link below, or download the JV upload and use the MIT form directly.');
 const explanation=String(p.explanation||`Commitment #${p.commitment_id}: ${p.title}`).slice(0,2000),payload={method:p.method,year:p.year,purpose:p.purpose,base:p.base,explanation,from:p.from,to:p.to};
 for(const r of [...p.from,...p.to])if(!/^\d{6}$/.test(r.gl||''))throw Error('Enter a six-digit G/L for each allocation before automatic filling.');
 if(p.method==='JV'){const blob=await downloadJvPreparation({...p,explanation});payload.workbook=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(blob);});}
 return new Promise((resolve,reject)=>chrome.runtime.sendMessage(paymentHelperId,{action:'prepare',payload},result=>{const err=chrome.runtime.lastError;if(err||!result?.opened)return reject(Error(result?.error||'Install or enable the MIT SoE form helper in this browser first.'));resolve(result);}));
}
