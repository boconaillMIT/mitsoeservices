import {test} from 'node:test';import assert from 'node:assert/strict';
import {saveExpectedIncome} from './src/report-expected-income.mjs';
import {applyExpectedIncome,reportForPublication} from './public/report-expected-income.mjs';
function memory(){const data=new Map();let version=0;return {data,async getWithMetadata(k){return data.has(k)?structuredClone(data.get(k)):null;},async setJSON(k,value,options){const old=data.get(k);if(options.onlyIfNew&&old||options.onlyIfMatch&&old?.etag!==options.onlyIfMatch)return {modified:false};data.set(k,{data:structuredClone(value),etag:String(++version)});return {modified:true};}};}
test('expected income is added once in full, preserves unavailable projections, and is removed before snapshot publication',()=>{
 const row={after:'-400.00'},entry={amount:'1250.00'};applyExpectedIncome(row,entry);assert.equal(row.after,'850.00');applyExpectedIncome(row,entry);assert.equal(row.after,'850.00');applyExpectedIncome(row,{amount:'500.00'});assert.equal(row.after,'100.00');const report={rows:[row]};assert.equal(reportForPublication(report).rows[0].after,'-400.00');assert.equal(row.after,'100.00');const missing={after:null};applyExpectedIncome(missing,entry);assert.equal(missing.after,null);
});
test('shared projection saves stamp actor/time, retain history, and reject stale or invalid edits',async()=>{
 const store=memory(),keys=new Set(['9900001']),opts={now:()=> '2026-12-02T15:00:00Z',revision:()=> 'version-one'};
 const first=await saveExpectedIncome(store,{account:'9900001',amount:'1250.00',note:'Fictional future funding'},'example',keys,'FY2027',opts);assert.equal(first.status,200);assert.equal(first.entry.by,'example');assert.equal(first.entry.history[0].to,'1250.00');
 const stale=await saveExpectedIncome(store,{account:'9900001',amount:'1'},'another',keys,'FY2027');assert.equal(stale.status,409);
 const next=await saveExpectedIncome(store,{account:'9900001',amount:'0',revision:first.entry.revision},'another',keys,'FY2027');assert.equal(next.status,200);assert.equal(next.entry.history.length,2);assert.equal(next.entry.history[1].from,'1250.00');assert.equal(next.entry.amount,'0.00');
 for(const amount of ['-1','NaN','','1.123','1e9'])assert.equal((await saveExpectedIncome(store,{account:'9900001',amount},'example',keys,'FY2027')).status,400);
 assert.equal((await saveExpectedIncome(store,{account:'9900002',amount:'1'},'example',keys,'FY2027')).status,400);
});
