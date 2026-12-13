import test from 'node:test';
import assert from 'node:assert/strict';
import {setupPaymentWorkflow} from './public/commitment-payment-ui.mjs';

// Small event-driven form fixture: no MIT forms, network requests or saved payments.
function form(){
 const elements=new Map();
 const element=id=>{if(!elements.has(id))elements.set(id,{id,value:'',textContent:'',hidden:false,checked:false,listeners:{},parentElement:{before(){}},addEventListener(name,fn){this.listeners[name]=fn;},emit(name){this.listeners[name]?.({target:this});}});return elements.get(id);};
 const doc={getElementById:element,createElement(){return {addEventListener(){},set innerHTML(html){for(const match of html.matchAll(/id="([^"]+)"/g))element(match[1]);}};}};
 const controller=setupPaymentWorkflow({doc,onConfirmed(){throw Error('No saves in this fixture');}});
 controller.prepare({commitment_id:1,payment_id:null,year:2027,amount:100,from:[{account:'1900001',amount:100}],to:[],to_splits:[]},{payments:[]});
 return {controller,element,edit(id,value){element(id).value=value;element(id).emit('change');}};
}

test('preparation infers a cost-center source, starts BTR and does not warn against BTR',()=>{
 const f=form();assert.equal(f.element('cp-source-type').value,'cost-center');assert.equal(f.element('cp-method').value,'BTR');assert.equal(f.element('cp-method-warning').textContent,'');assert.match(f.element('cp-payment-from').value,/420226/);
});

test('receiving account changes refresh method, while amount-only edits retain a WBS exception',()=>{
 const f=form();f.edit('cp-payment-to','2900001 | 100');assert.equal(f.element('cp-destination-type').value,'internal-order');assert.equal(f.element('cp-method').value,'JV');
 f.edit('cp-destination-type','wbs');f.edit('cp-payment-to','2900001 | 125');assert.equal(f.element('cp-destination-type').value,'wbs');assert.equal(f.element('cp-method').value,'JV');
 f.edit('cp-payment-to','1900002 | 125');assert.equal(f.element('cp-destination-type').value,'cost-center');assert.equal(f.element('cp-method').value,'BTR');
});

test('mixed or unknown receiving accounts do not inherit a source-only BTR default and method overrides remain allowed',()=>{
 const f=form();f.edit('cp-payment-to','1900002 | 50\n2900001 | 50');assert.equal(f.element('cp-method').value,'');assert.match(f.element('cp-method-recommendation').textContent,/unknown or mixed/);
 f.edit('cp-payment-to','1900002 | 100');f.edit('cp-method','JV');assert.equal(f.controller.value().method,'JV');assert.match(f.element('cp-method-warning').textContent,/You may continue with JV/);
});
