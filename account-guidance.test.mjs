import test from 'node:test';
import assert from 'node:assert/strict';
import {suggestAccounts as suggest} from './public/account-suggestions.mjs';
const suggestAccounts=(data,reference,description,options={})=>suggest(data,reference,description,{amount:25,...options});
const row=(account,name)=>({account,name,status:'Open',control:'DP',currentBalance:100});
const data={unit:'aeroastro',kind:'accounts',currentAvailable:true,rows:[row('9000001','Student teaching research fellowship'),row('9000002','Student teaching research fellowship')]};
const rule=(account,extra={})=>({account,entries:[],suggestionRule:{account,evidence:[{label:'Documented purpose',text:'Student teaching research fellowship'}],conditions:[{label:'General rule',text:'Approval required for the specified use.'}],...extra}});
const ref=(...accounts)=>({suggestionGuidance:{version:1},accounts});
test('missing guidance and unreviewed accounts do not imply unrestricted use',()=>{
 assert.deepEqual(suggestAccounts(data,null,'teaching'),[]);
 assert.deepEqual(suggestAccounts(data,ref(),'teaching'),[]);
});
test('fellowship-only rules exclude RA and TA requests despite keyword overlap',()=>{
 const reference=ref(rule('9000001',{block:['ta','ra'],only:['fellowship']}));
 assert.equal(suggestAccounts(data,reference,'graduate fellowship').length,1);
 assert.equal(suggestAccounts(data,reference,'fellowship for a TA').length,0);
 assert.equal(suggestAccounts(data,reference,'research assistant').length,0);
});
test('documented account exception overrides general research prohibition only for that account',()=>{
 const reference=ref(rule('9000001',{block:['research']}),rule('9000002',{only:['research']}));
 const result=suggestAccounts(data,reference,'research');assert.deepEqual(result.map(r=>r.account.account),['9000002']);assert.equal(result[0].conditions[0].label,'General rule');
});
test('clean matching accounts rank ahead of conditional approval accounts; tracking accounts excluded',()=>{
 const reference=ref(rule('9000001',{conditional:true}),rule('9000002'));
 assert.equal(suggestAccounts(data,reference,'teaching')[0].account.account,'9000002');
 assert.equal(suggestAccounts(data,ref(rule('9000001',{exclude:true})),'teaching').length,0);
});
test('shared note prohibitions still apply and no outside-unit candidates escape scope',()=>{
 assert.equal(suggestAccounts({...data,notes:[{account:'9000001',text:'Not for teaching.'}]},ref(rule('9000001')),'teaching').length,0);
 assert.deepEqual(suggestAccounts({...data,unit:'another'},ref(rule('9000001')),'teaching'),[]);
});
test('school matching retains existing behavior without AeroAstro guidance',()=>{
 assert.equal(suggestAccounts({...data,unit:'school'},null,'teaching',{unit:'school'}).length,2);
});
