import test from 'node:test';
import assert from 'node:assert/strict';
import {setupPaymentWorkflow} from './public/commitment-payment-ui.mjs';

// Small event-driven form fixture: no MIT forms, network requests or saved payments.
function form({onConfirmed=()=>{throw Error('No saves in this fixture');}}={}){
 const elements=new Map();
 const node=()=>({value:'',textContent:'',hidden:false,checked:false,children:[],querySelectorAll(){return [];},attrs:{},listeners:{},parentElement:{before(){}},append(...nodes){this.children.push(...nodes);},replaceChildren(...nodes){this.children=nodes;},setAttribute(k,v){this.attrs[k]=v;},addEventListener(name,fn){this.listeners[name]=fn;},emit(name){this.listeners[name]?.({target:this});},set innerHTML(html){for(const match of html.matchAll(/id="([^"]+)"/g))element(match[1]);}});
 const element=id=>{if(!elements.has(id))elements.set(id,{...node(),id});return elements.get(id);};
 const doc={getElementById:element,createElement:node};
 const controller=setupPaymentWorkflow({doc,onConfirmed});
 controller.prepare({commitment_id:1,payment_id:null,title:'Fictional funding',year:2027,amount:100,from:[{account:'1900001',amount:100}],to:[],to_splits:[]},{payments:[]});
 const walk=e=>[e,...e.children.flatMap(walk)];
 return {controller,element,edit(id,value){element(id).value=value;element(id).emit('change');},allocation(side,field,value,index=1){const input=walk(element('cp-payment-allocation-editors')).find(e=>e.attrs['aria-label']===`${side} ${field} ${index}`);assert(input);input.value=value;input.emit('input');},add(side){walk(element('cp-payment-allocation-editors')).find(e=>e.textContent===`Add ${side.toLowerCase()} allocation`).emit('click');}};
}

test('preparation infers a cost-center source, starts BTR and does not warn against BTR',()=>{
 const f=form();assert.equal(f.element('cp-source-type').value,'cost-center');assert.equal(f.element('cp-method').value,'BTR');assert.equal(f.element('cp-method-warning').textContent,'');assert.match(f.element('cp-gl-recommendation').textContent,/420226/);
});

test('receiving account changes refresh method, while amount-only edits retain a WBS exception',()=>{
 const f=form();f.allocation('To','Cost object','2900001');assert.equal(f.element('cp-destination-type').value,'internal-order');assert.equal(f.element('cp-method').value,'JV');
 f.edit('cp-destination-type','wbs');f.allocation('To','Amount $','125');assert.equal(f.element('cp-destination-type').value,'wbs');assert.equal(f.element('cp-method').value,'JV');
 f.allocation('To','Cost object','1900002');assert.equal(f.element('cp-destination-type').value,'cost-center');assert.equal(f.element('cp-method').value,'BTR');
});

test('mixed or unknown receiving accounts do not inherit a source-only BTR default and method overrides remain allowed',()=>{
 const f=form();f.allocation('To','Cost object','1900002');f.allocation('To','Amount $','50');f.add('To');f.allocation('To','Cost object','2900001',2);f.allocation('To','Amount $','50',2);assert.equal(f.element('cp-method').value,'');assert.match(f.element('cp-method-recommendation').textContent,/unknown or mixed/);
 f.allocation('To','Cost object','1900003',2);f.edit('cp-method','JV');assert.equal(f.controller.value().method,'JV');assert.match(f.element('cp-method-warning').textContent,/You may continue with JV/);
});

test('BTR review displays rounded amounts and invalidates attestation; JV retains cents',()=>{const f=form();f.allocation('From','Amount $','100.50');f.allocation('To','Cost object','1900002');f.allocation('To','Amount $','100.50');f.element('cp-submission-confirmed').checked=true;f.controller.selectMethod('BTR');assert.equal(f.controller.value().from[0].amount,101);assert.equal(f.controller.value().to[0].amount,101);assert.equal(f.element('cp-submission-confirmed').checked,false);f.controller.selectMethod('JV');f.allocation('From','Amount $','100.49');f.allocation('To','Amount $','100.49');assert.equal(f.controller.value().from[0].amount,100.49);});
test('rounding each BTR split never silently changes another allocation to force a balance',()=>{const f=form();f.allocation('From','Amount $','100.98');f.allocation('To','Cost object','1900002');f.allocation('To','Amount $','50.49');f.add('To');f.allocation('To','Cost object','1900003',2);f.allocation('To','Amount $','50.49',2);f.controller.selectMethod('BTR');assert.throws(()=>f.controller.value(),/totals must match/);assert.match(f.element('cp-allocation-checks').textContent,/totals must match/);});

test('expired sign-in preserves the submitted reference, allocations and retry identity, then accepts a confirmation after reauthentication',async()=>{let confirmed=0,calls=[];const previous=globalThis.fetch;globalThis.fetch=async(url,options)=>{calls.push(JSON.parse(options.body));return calls.length===1?new Response('MIT sign-in required.',{status:401}):Response.json({saved:true});};try{const f=form({onConfirmed(){confirmed++;}});f.allocation('To','Cost object','2900001');f.allocation('To','Amount $','100');f.allocation('From','G/L','800326');f.allocation('To','G/L','800325');f.element('cp-submission-reference').value='FICT-JV-123';f.element('cp-submission-date').value='2026-12-14';f.element('cp-submission-confirmed').checked=true;await f.element('cp-confirm-submission').onclick();assert.equal(confirmed,0);assert.equal(f.element('cp-auth-recovery').hidden,false);assert.match(f.element('cp-submission-message').textContent,/sign-in has expired/);assert.equal(f.element('cp-submission-reference').value,'FICT-JV-123');await f.element('cp-confirm-submission').onclick();assert.equal(confirmed,1);assert.equal(calls.length,2);assert.deepEqual(calls[1],calls[0]);}finally{globalThis.fetch=previous;}});

test('restoring a preparation retains its saved account types, allocations, explanation, reference and original source signature',()=>{const f=form();const saved={commitment_id:'1',payment_id:'11',title:'Fictional saved preparation',year:2027,method:'JV',purpose:'funding',base:'non-base',date:'2026-12-14',reference:'FICTIONAL-JV-44',explanation:'A saved fictional explanation',sourceType:'internal-order',destinationType:'internal-order',expected:'original-source-signature',from:[{account:'2900001',gl:'800326',amount:125}],to:[{account:'2900002',gl:'800325',amount:125}]};f.controller.restore(saved,{payments:[]});const restored=f.controller.snapshot();for(const key of ['reference','explanation','date','expected','sourceType','destinationType','method','year'])assert.equal(restored[key],saved[key]);assert.deepEqual(restored.from,saved.from);assert.deepEqual(restored.to,saved.to);});
