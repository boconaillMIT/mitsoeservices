import test from 'node:test';import assert from 'node:assert/strict';import {openPaymentAutofill} from './public/payment-autofill.mjs';
test('old BTR helper is stopped with update instructions before an MIT tab opens',async()=>{const old=globalThis.chrome;let preparations=0;globalThis.chrome={runtime:{sendMessage(id,message,done){if(message.action==='prepare')preparations++;done({});}}};try{await assert.rejects(openPaymentAutofill({method:'BTR'}),/version 0.1.1/);assert.equal(preparations,0);}finally{globalThis.chrome=old;}});

test('legacy JV helpers cannot silently open an unfilled Atlas page',async()=>{const old=globalThis.chrome;let preparations=0;globalThis.chrome={runtime:{sendMessage(id,message,done){if(message.action==='prepare')preparations++;done({});}}};try{await assert.rejects(openPaymentAutofill({method:'JV'}),/version 0.1.8/);assert.equal(preparations,0);}finally{globalThis.chrome=old;}});


test('automatic JV upload obtains its reviewed workbook before opening Atlas',async()=>{
 const oldChrome=globalThis.chrome,oldFetch=globalThis.fetch,oldReader=globalThis.FileReader;let payload,requests=0;
 globalThis.chrome={runtime:{sendMessage(id,message,done){if(message.action==='capabilities')done({jvUploadGuided:true});else{payload=message.payload;done({opened:true});}}}};
 globalThis.fetch=async(url,options)=>{requests++;assert.equal(url,'/.netlify/functions/commitments-processor');assert.equal(JSON.parse(options.body).action,'jv-upload');return {ok:true,blob:async()=>new Blob(['fictional workbook'])};};
 globalThis.FileReader=class{readAsDataURL(){this.result='data:application/octet-stream;base64,ZmljdGlvbmFs';this.onload();}};
 try{await openPaymentAutofill({method:'JV',year:2027,date:'2026-12-16',purpose:'funding',base:'non-base',explanation:'Fictional funding',from:[{account:'9900001',gl:'800326',amount:100}],to:[{account:'9900002',gl:'800325',amount:100}]});assert.equal(payload.purpose,'funding');assert.equal(payload.workbook,'ZmljdGlvbmFs');assert.equal(requests,1);}finally{globalThis.chrome=oldChrome;globalThis.fetch=oldFetch;globalThis.FileReader=oldReader;}
});
test('native-only helper is rejected before generating a workbook or opening Atlas',async()=>{const old=globalThis.chrome;let opened=false;globalThis.chrome={runtime:{sendMessage(id,m,done){if(m.action==='prepare')opened=true;done({jvNative:true,jvDraft:true});}}};try{await assert.rejects(openPaymentAutofill({method:'JV'}),/0.1.8/);assert.equal(opened,false);}finally{globalThis.chrome=old;}});
