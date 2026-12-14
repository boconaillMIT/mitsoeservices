import {closePaidCommitment} from './commitment-payment-close.mjs';
import {createHash} from 'node:crypto';
import {createQbTransport} from './budget-hq-qb.mjs';
import {processorPayment,processorCommitment,processorQueryAll} from './commitments-processor.mjs';
import {paymentSourceSignature} from '../public/commitments-processor-model.mjs';
import {COMMITMENTS_TABLE,PAYMENTS_TABLE} from './unit-commitments.mjs';
import policy from './policy.cjs';
const xml=s=>String(s).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
const fields=[3,2,42,25,24,11,12,35,34,10,30,31,26,32,33,36,37,38,13,14,15,44];
const id=v=>/^[1-9]\d{0,11}$/.test(String(v||''));
const cents=n=>Math.round(n*100);
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const fault=(status,message)=>Object.assign(Error(message),{status});
async function operationStore(){const {getStore}=await import('@netlify/blobs');return getStore({name:'mitsoeservices-payment-confirmations-'+policy.deploymentName(),consistency:'strong'});}
export function normalizeSubmission(input){
 if(input?.action!=='confirm-submitted'||input.confirmed!==true||!id(input.commitmentId)||input.paymentId&&!id(input.paymentId)||!/^[-a-f0-9]{36}$/i.test(input.operationId||''))throw fault(400,'Invalid submission confirmation.');
 if(!['JV','BTR'].includes(input.method)||typeof input.reference!=='string'||!input.reference.trim()||input.reference.length>100||/[\r\n<>]/.test(input.reference))throw fault(400,'Enter the submitted JV/BTR document number.');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(input.date||'')||!Number.isFinite(Date.parse(input.date))||new Date(input.date).toISOString().slice(0,10)!==input.date)throw fault(400,'Enter a valid submission date.');
 if(!Number.isInteger(input.year)||input.year<2000||input.year>2100)throw fault(400,'Enter the payment fiscal year.');
 const normalize=rows=>{if(!Array.isArray(rows)||!rows.length||rows.length>3)throw fault(400,'Enter one to three allocations on each side.');return rows.map(r=>{if(!/^\d{7}$/.test(r.account||'')||typeof r.amount!=='number'||!Number.isFinite(r.amount)||r.amount<=0||cents(r.amount)>1e14||Math.abs(r.amount-cents(r.amount)/100)>1e-8)throw fault(400,'Each allocation needs a seven-digit cost object and a positive amount with at most two decimal places.');if(r.gl!==undefined&&r.gl!==''&&!/^\d{6}$/.test(r.gl))throw fault(400,'G/L accounts must contain six digits.');return {account:r.account,amount:r.amount,...(r.gl?{gl:r.gl}:{})};});};
 const from=normalize(input.from),to=normalize(input.to),amount=from.reduce((n,r)=>n+cents(r.amount),0);if(amount!==to.reduce((n,r)=>n+cents(r.amount),0))throw fault(400,'Source and destination allocations must balance.');
 return {action:input.action,confirmed:true,commitmentId:String(input.commitmentId),paymentId:String(input.paymentId||''),operationId:input.operationId.toLowerCase(),method:input.method,reference:input.reference.trim(),date:input.date,year:input.year,from,to,amount:amount/100,expected:typeof input.expected==='string'?input.expected:''};
}
export function createSubmissionConfirmation({transport=createQbTransport(),operations=operationStore,now=()=>new Date()}={}){return async(input,actor)=>{
 const value=normalizeSubmission(input);if(!/^[a-z0-9._-]{1,80}$/i.test(actor||''))throw fault(403,'An authenticated Kerberos identity is required.');
 const marker='MITSOE-SUBMITTED:'+value.operationId,hash=digest({actor,value}),store=await operations(),key=value.operationId;
 const prior=await store.get(key,{type:'json'});if(prior&&prior.hash!==hash)throw fault(409,'This confirmation ID belongs to a different preparation. Reload and review.');
 const query=(path,body)=>transport.rest(path,{body});
 let version='';if(value.paymentId){const info=await transport.native(PAYMENTS_TABLE,'API_GetRecordInfo',`<rid>${value.paymentId}</rid>`);version=/<update_id>\s*([^<\s]+)\s*<\/update_id>/.exec(info)?.[1];if(!version)throw fault(503,'Payment edit protection is unavailable.');}
 const list=await processorQueryAll((p,b)=>query(p,{...b,where:`{42.EX.'${value.commitmentId}'}`}),PAYMENTS_TABLE,fields);
 const duplicate=list.filter(r=>String(r[44]?.value||'').includes(marker));if(duplicate.length>1)throw fault(409,'Multiple confirmation records exist. Review in QuickBase.');
 const matches=r=>{const p=processorPayment(r);return p.status==='Actual'&&p.reference===value.reference&&p.type===(value.method==='JV'?'Journal Voucher':'Budget Transfer')&&p.date===value.date&&p.year===value.year&&JSON.stringify(p.from)===JSON.stringify(value.from.map(({account,amount})=>({account,amount})))&&JSON.stringify(p.to_splits)===JSON.stringify(value.to.map(({account,amount})=>({account,amount})));};
 if(duplicate.length){if(!prior||!matches(duplicate[0])||value.paymentId&&String(duplicate[0][3]?.value)!==value.paymentId)throw fault(409,'A saved confirmation differs. Review in QuickBase.');return {saved:true,paymentId:String(duplicate[0][3].value),idempotent:true,...await closePaidCommitment({transport,commitmentId:value.commitmentId})};}
 const parentResult=await query('records/query',{from:COMMITMENTS_TABLE,select:[3,2,6,11,12,14,16,26,28,30,31,42,13],where:`{3.EX.'${value.commitmentId}'}`,options:{top:2}});if(parentResult.data?.length!==1)throw fault(409,'The commitment is no longer available.');
 const commitment=processorCommitment(parentResult.data[0],list.map(processorPayment));if(commitment.direction!=='Outgoing'||!['Active','Pending'].includes(commitment.status))throw fault(409,'The commitment is no longer Active/Pending outgoing.');
 if(commitment.remaining===null||cents(value.amount)>cents(commitment.remaining))throw fault(409,'Payment exceeds the verified remaining commitment, or its remaining amount is incomplete. Review QuickBase.');
 const current=value.paymentId?list.find(r=>String(r[3]?.value)===value.paymentId):null;
 if(value.paymentId&&(!current||current[24]?.value!=='Projected'||paymentSourceSignature(processorPayment(current))!==value.expected))throw fault(409,'The payment changed. Refresh and review before confirming.');
 if(value.paymentId){const info=await transport.native(PAYMENTS_TABLE,'API_GetRecordInfo',`<rid>${value.paymentId}</rid>`);if(/<update_id>\s*([^<\s]+)\s*<\/update_id>/.exec(info)?.[1]!==version)throw fault(409,'Someone changed the payment. Their edit was preserved.');}
 if(prior&&!value.paymentId)throw fault(409,'An earlier creation attempt is unresolved. Check QuickBase before retrying with a new preparation.');
 if(!prior){const claim=await store.setJSON(key,{hash,actor,at:now().toISOString()},{onlyIfNew:true});if(!claim.modified)throw fault(409,'This confirmation is already being processed. Retry the same preparation.');}
 if(!current){const documentKey='document:'+digest([value.commitmentId,value.method,value.reference]),recorded=await store.get(documentKey,{type:'json'});if(recorded&&recorded.operationId!==value.operationId)throw fault(409,'This document already has a confirmation for this commitment. Review the existing payment.');if(!recorded){const claim=await store.setJSON(documentKey,{operationId:value.operationId},{onlyIfNew:true});if(!claim.modified)throw fault(409,'This document is already being recorded. Review the existing payment.');}if(list.some(r=>r[24]?.value==='Actual'&&String(r[14]?.value||'').trim()===value.reference))throw fault(409,'This document is already recorded on this commitment. Review the existing payment.');}
 const schema=await transport.native(PAYMENTS_TABLE,'API_GetSchema',''),format=/<date_format>\s*([^<]+)\s*<\/date_format>/.exec(schema)?.[1],parts=value.date.split('-'),dateFormats={'MM-DD-YYYY':parts[1]+'-'+parts[2]+'-'+parts[0],'DD-MM-YYYY':parts[2]+'-'+parts[1]+'-'+parts[0],'YYYY-MM-DD':value.date};if(!dateFormats[format])throw fault(503,'The QuickBase date format could not be verified.');
 const previous=String(current?.[44]?.value||'');if(previous.length>100000)throw fault(409,'The payment note is too long to append safely.');
 const audit=`${now().toISOString()} · ${actor}@mit.edu\nUser confirmed submission in MIT (${value.method}), document ${value.reference}. This records the user’s confirmation, not independent verification of posting.\nFrom G/Ls: ${value.from.map(r=>r.account+': '+(r.gl||'not supplied')).join('; ')}. To G/Ls: ${value.to.map(r=>r.account+': '+(r.gl||'not supplied')).join('; ')}.\n${marker}`;
 const values={24:'Actual',25:'FY'+String(value.year).slice(-2),11:dateFormats[format],13:value.method==='JV'?'Journal Voucher':'Budget Transfer',14:value.reference,44:[previous,audit].filter(Boolean).join('\n\n')};
 for(const [rows,accountIds,amountIds]of[[value.from,[10,30,31],[12,35,34]],[value.to,[26,32,33],[36,37,38]]])for(let i=0;i<3;i++){values[accountIds[i]]=rows[i]?.account||'';values[amountIds[i]]=rows[i]?.amount??'';}
 if(!current){values[42]=value.commitmentId;values[15]='Submitted commitment payment '+marker;}
 try{await transport.native(PAYMENTS_TABLE,current?'API_EditRecord':'API_AddRecord',(current?`<rid>${value.paymentId}</rid><update_id>${xml(version)}</update_id>`:'')+Object.entries(values).map(([k,v])=>`<field fid="${k}">${xml(v)}</field>`).join(''));}catch(e){if(e.qbCode==='31')throw fault(409,'Someone changed the payment. Their edit was preserved.');throw fault(503,'The save could not be confirmed. Retry this same confirmation; do not submit another MIT payment.');}
 const verified=await processorQueryAll((p,b)=>query(p,{...b,where:`{42.EX.'${value.commitmentId}'}`}),PAYMENTS_TABLE,fields),saved=verified.filter(r=>String(r[44]?.value||'').includes(marker));if(saved.length!==1||!matches(saved[0]))throw fault(503,'The QuickBase save could not be verified. Retry this same confirmation; do not submit another MIT payment.');
 return {saved:true,paymentId:String(saved[0][3].value),idempotent:false,...await closePaidCommitment({transport,commitmentId:value.commitmentId})};
};}
