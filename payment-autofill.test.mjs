import test from 'node:test';import assert from 'node:assert/strict';import {openPaymentAutofill} from './public/payment-autofill.mjs';
test('old BTR helper is stopped with update instructions before an MIT tab opens',async()=>{const old=globalThis.chrome;let preparations=0;globalThis.chrome={runtime:{sendMessage(id,message,done){if(message.action==='prepare')preparations++;done({});}}};try{await assert.rejects(openPaymentAutofill({method:'BTR'}),/version 0.1.1/);assert.equal(preparations,0);}finally{globalThis.chrome=old;}});

test('legacy JV helpers cannot silently open an unfilled Atlas page',async()=>{const old=globalThis.chrome;let preparations=0;globalThis.chrome={runtime:{sendMessage(id,message,done){if(message.action==='prepare')preparations++;done({});}}};try{await assert.rejects(openPaymentAutofill({method:'JV'}),/version 0.1.5/);assert.equal(preparations,0);}finally{globalThis.chrome=old;}});


test('native JV preparation opens without requesting or uploading a workbook',async()=>{
 const old=globalThis.chrome;let payload;globalThis.chrome={runtime:{sendMessage(id,message,done){if(message.action==='capabilities')done({jvNative:true});else{payload=message.payload;done({opened:true});}}}};
 try{await openPaymentAutofill({method:'JV',year:2027,date:'2026-12-16',purpose:'funding',base:'non-base',explanation:'Fictional funding',from:[{account:'9900001',gl:'800326',amount:100}],to:[{account:'9900002',gl:'800325',amount:100}]});assert.equal(payload.purpose,'funding');assert(!Object.hasOwn(payload,'workbook'));}finally{globalThis.chrome=old;}
});
