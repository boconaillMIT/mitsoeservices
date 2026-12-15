import test from 'node:test';import assert from 'node:assert/strict';
import {suggestAccounts} from './public/account-suggestions.mjs';
import {accountPurposeIntent,relatedGibPurpose} from './public/account-purpose-intent.mjs';
const request='av expenses to update zoom capability in a classroom';
const row=(account,name,extra={})=>({account,name,status:'Open',control:'DP',currentBalance:20000,...extra});
const rule=(account,text,extra={})=>({account,entries:[{section:'Account-specific guidance',text}],suggestionRule:{evidence:[{label:'Source guidance',text}],...extra}});
const ref=(...accounts)=>({suggestionGuidance:{version:1},accounts});
const data=rows=>({unit:'aeroastro',kind:'accounts',currentAvailable:true,rows});
const run=(rows,reference,description=request,options={})=>suggestAccounts(data(rows),reference,description,{amount:12500,...options});
test('classroom AV and Zoom infer teaching equipment without inventing construction',()=>{
 const intent=accountPurposeIntent(request);assert(intent.purposes.includes('teaching'));assert(intent.purposes.includes('equipment'));assert(!intent.purposes.includes('renovation'));
});
test('documented discretionary funds can match purpose without literal wording',()=>{
 const result=run([row('9000001','Example fund')],ref(rule('9000001','Income is used at the discretion of the Department.')));
 assert.equal(result.length,1);assert.equal(result[0].matchKind,'broad-discretionary');
});
test('GIB names identify related classroom and academic budgets without handover rules',()=>{
 const result=run([row('1000001','IT Class Purchases'),row('1000002','Service To Academic Programs'),row('1000003','Digital Education Expenses')],ref());
 assert.equal(result.length,3);assert(result.every(r=>r.matchKind==='related-gib'));
});
test('staff, faculty, personnel and holding budgets are not inferred as classroom AV budgets',()=>{
 for(const name of ['IT Staff Purchases','IT Faculty Purchases','Teaching-Personnel','Renovation Holding Fund','TA Extended Medical Insurance','Grad Student Contingency'])assert.equal(relatedGibPurpose(row('1000001',name),accountPurposeIntent(request)),null,name);
});
test('purpose expansion preserves explicit restrictions and shared note exclusions',()=>{
 const rows=[row('9000001','Example discretionary fund')];
 assert.equal(run(rows,ref(rule('9000001','Departmental discretionary fund',{block:['equipment']}))).length,0);
 assert.equal(run(rows,ref(rule('9000001','Renovation only',{only:['renovation']}))).length,0);
 const d={...data(rows),notes:[{account:'9000001',text:'Not for equipment.'}]};
 assert.equal(suggestAccounts(d,ref(rule('9000001','Departmental discretionary fund')),request,{amount:12500}).length,0);
});
test('amount, balance, access, account status and professorship safeguards remain enforced',()=>{
 const reference=ref(rule('9000001','Departmental discretionary fund'));
 for(const extra of [{currentBalance:100},{currentBalance:null},{status:'Closed'},{control:'FC'}])assert.equal(run([row('9000001','Example fund',extra)],reference).length,0);
 assert.equal(run([row('9000001','Example fund')],reference,request,{amount:null}).length,0);
 assert.equal(run([row('9000001','Endowed chair')],reference).length,0);
});
