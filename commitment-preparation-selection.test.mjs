import test from 'node:test';import assert from 'node:assert/strict';
import {preparationPayment} from './public/commitment-preparation-selection.mjs';
const commitment={payments:[{id:'one',year:2027,status:'Projected'},{id:'two',year:2028,status:'Projected'},{id:'paid',year:2027,status:'Actual'}]};
test('preselects only an unambiguous scheduled payment within the selected year',()=>{
 assert.equal(preparationPayment(commitment,{year:'2027'}),'one');assert.equal(preparationPayment(commitment),'');assert.equal(preparationPayment(commitment,{year:'2029'}),'');
 assert.equal(preparationPayment({payments:commitment.payments.slice(0,1)}),'one');
});
test('an explicit schedule wins over the filter and paid or removed records are rejected',()=>{
 assert.equal(preparationPayment(commitment,{paymentId:'two',year:'2027'}),'two');
 assert.throws(()=>preparationPayment(commitment,{paymentId:'paid'}),/no longer scheduled/);assert.throws(()=>preparationPayment(commitment,{paymentId:'removed'}),/no longer scheduled/);
});
