import test from 'node:test';import assert from 'node:assert/strict';import {reviewBudgetImport,budgetImportReviewHtml,readBudgetImportSnapshot} from './src/budget-import-review.mjs';
const fields=[{id:2,label:'Date Modified'},{id:3,label:'Record ID#'},{id:5,label:'Last Modified By'},{id:6,label:'Department'},{id:10,label:'Request Amount'},{id:16,label:'Budget Fiscal Year'},{id:30,label:'Total',fieldType:'formula-currency'},{id:33,label:'SoE'},{id:42,label:'Provost Recurring (base) - Approved'},{id:64,label:'Workbook Source Key'},{id:65,label:'Workbook Source JSON'},{id:41,label:'Revised Request Description'}];
const row=(id,key,actor='colleague@example.test')=>Object.fromEntries(Object.entries({2:'2026-11-30T15:00:00Z',3:id,5:{email:actor},6:'Example Unit',10:1000,16:'2028',30:1000,33:null,42:null,64:key,65:'{}',41:'Original <description>'}).map(([fid,value])=>[fid,{value}]));
const snapshot=()=>({at:'2026-11-30T16:00:00Z',fields:structuredClone(fields),rows:[row(1,'key-one'),row(2,'key-two','service@example.test')]});
test('reconciliation preserves every existing field and flags differences regardless of last editor or blank values',()=>{
 const input=snapshot(),before=structuredClone(input),plan=reviewBudgetImport(input,[{record_id:'1',values:{'Request Amount':900,SoE:0}},{record_id:'2',values:{'Request Amount':800}}]);assert.deepEqual(input,before);assert.equal(plan.can_apply,false);assert.deepEqual(plan.automatic_updates,[]);assert.equal(plan.counts['differences-review'],2);assert.deepEqual(plan.items[0].changes.map(c=>[c.current,c.proposed]),[[1000,900],[null,0]]);assert.equal(plan.items[0].record_last_modified_by.email,'colleague@example.test');assert.match(plan.policy,/not field authorship/);
});
test('unchanged rows, new rows and conflicting identities remain distinct review outcomes',()=>{
 const input=snapshot();assert.equal(reviewBudgetImport(input,[{source_key:'key-one',values:{'Request Amount':1000}}]).items[0].status,'unchanged');assert.equal(reviewBudgetImport(input,[{source_key:'new-key',values:{'Request Amount':1000}}]).items[0].status,'new-row-review');
 for(const p of [{record_id:'99',values:{'Request Amount':900}},{record_id:'1',source_key:'key-two',values:{'Request Amount':900}},{record_id:'1',source_key:'unknown',values:{'Request Amount':900}}])assert.equal(reviewBudgetImport(input,[p]).items[0].status,'blocked');
});
test('protected funding and system fields cannot be silently accepted',()=>{
 const plan=reviewBudgetImport(snapshot(),[{record_id:'1',values:{'Provost Recurring (base) - Approved':100,Total:900}}]);assert.equal(plan.items[0].status,'blocked');assert.equal(plan.items[0].changes[0].protected,true);assert.equal(plan.items[0].changes[1].read_only,true);assert.deepEqual(plan.automatic_updates,[]);
});
test('missing data, ambiguous matches, unsupported fields and repeated targets fail closed',()=>{
 for(const proposals of [[{values:{SoE:1}}],[{record_id:'1',values:{Unknown:1}}],[{record_id:'1',values:{SoE:Infinity}}],[{record_id:'1',values:{SoE:{amount:1}}}],[{record_id:'1',values:{SoE:1}},{source_key:'key-one',values:{SoE:2}}]])assert.throws(()=>reviewBudgetImport(snapshot(),proposals));
 const missing=snapshot();delete missing.rows[0][10];assert.throws(()=>reviewBudgetImport(missing,[{record_id:'1',values:{'Request Amount':900}}]),/missing a proposed field/);const duplicate=snapshot();duplicate.rows[1][64].value='key-one';assert.throws(()=>reviewBudgetImport(duplicate,[]),/Duplicate workbook/);
});
test('review markup is closed by default, literal and has no save control or external data transmission',()=>{
 const plan=reviewBudgetImport(snapshot(),[{record_id:'1',values:{'Revised Request Description':'<script>alert(1)</script>'}}]),html=budgetImportReviewHtml(plan);assert.match(html,/<details><summary>/);assert.doesNotMatch(html,/<details open|<script|<form|<button|<img|<iframe/);assert.match(html,/&lt;script&gt;/);assert.match(html,/cannot save changes/);assert.match(html,/Current QuickBase value/);
});
test('snapshot revision changes for a colleague edit but not for a later read timestamp',()=>{
 const a=snapshot(),p=[{record_id:'1',values:{SoE:1}}],revision=reviewBudgetImport(a,p).snapshot_revision;a.at='2026-12-01';assert.equal(reviewBudgetImport(a,p).snapshot_revision,revision);a.rows[0][10].value=1200;assert.notEqual(reviewBudgetImport(a,p).snapshot_revision,revision);
});
test('snapshot loader reads all pages without invoking any mutation and rejects partial or changing results',async()=>{
 const calls=[],data=snapshot(),transport={rest:async(path,options)=>{calls.push({path,options});return path.startsWith('fields?')?fields:{data:options.body.options.skip?[]:data.rows,metadata:{totalRecords:2}};},native:()=>{throw Error('No writes permitted');}};const loaded=await readBudgetImportSnapshot(transport);assert.equal(loaded.rows.length,2);assert(calls.every(c=>c.path.startsWith('fields?')&&c.options.method==='GET'||c.path==='records/query'));assert.equal(calls[1].options.body.from,'br8dehttq');
 await assert.rejects(readBudgetImportSnapshot({rest:async p=>p.startsWith('fields?')?fields:{data:[],metadata:{totalRecords:2}}}),/Incomplete/);
});
