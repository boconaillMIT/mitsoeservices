import test from 'node:test';import assert from 'node:assert/strict';
import {schoolSuggestionSource} from './public/school-account-suggestions.mjs';
import {suggestAccounts as matchAccounts} from './public/aeroastro-account-suggestions.mjs';
const suggestAccounts=(data,reference,description,options={})=>matchAccounts(data,reference,description,{amount:100,...options});
import {addReportAccountLinks} from './src/report-account-links.mjs';
const row=(key,extra={})=>({key,name:'Example student travel',balance:'1000',deans_discretionary:true,account_guidance:{control:'DP',description:'Graduate student conference travel',restriction:'Only with approval',notes:'Example guidance',closedMoved:false},...extra});
test('SoE suggestions use the selected report inventory and exclude closed/moved, missing and ambiguous guidance',()=>{
 const result={period:'202706',rows:[row('9900001'),row('9900002',{deans_discretionary:false}),row('9900003',{account_guidance:null}),row('9900004',{balance:null}),row('9900005',{account_guidance:{control:'DP',closedMoved:true}})]};
 const deans=schoolSuggestionSource(result,'deans');assert.equal(deans.data.unit,'school');assert.equal(deans.data.rows.length,4);
 assert.deepEqual(suggestAccounts(deans.data,deans.reference,'student travel',{unit:'school'}).map(r=>r.account.account),['9900001']);
 const all=schoolSuggestionSource(result);assert.equal(suggestAccounts(all.data,all.reference,'travel',{unit:'school'}).length,2);
 assert.equal(suggestAccounts(all.data,all.reference,'travel').length,0);
});
test('SoE guidance preserves conditions, treats rich text as text and abstains when guidance fails',()=>{
 const {data,reference}=schoolSuggestionSource({period:'202706',rows:[row('9900001',{account_guidance:{control:'DP',description:'<p>Student travel &amp; conferences</p>',restriction:'Not for equipment.',notes:'<b>Approval required</b>'}})]});
 assert.equal(reference.accounts[0].entries[0].text,' Student travel & conferences ');
 assert.equal(suggestAccounts(data,reference,'equipment',{unit:'school'}).length,0);
 assert.match(suggestAccounts(data,reference,'travel',{unit:'school'})[0].conditions[0].text,/Not for/);
 assert.equal(schoolSuggestionSource(null).data.currentAvailable,false);
});
test('QuickBase guidance is restricted to known report accounts and ambiguous catalog entries are withheld',async()=>{
 const fields={'11':{value:'DP'},'20':{value:'Example purpose'},'21':{value:'Restricted to student travel'},'22':{value:'Example note'},'28':{value:false}};
 const rows=[{'3':{value:1},'7':{value:'9900001'},...fields},{'3':{value:2},'7':{value:'9900002'},...fields},{'3':{value:3},'7':{value:'9900002'},...fields},{'3':{value:4},'7':{value:'9900003'},...fields}];
 const result=await addReportAccountLinks({rows:[{key:'9900001',balance:'100'},{key:'9900002',balance:'200'}]},async(path,body)=>{assert.deepEqual(body.select,[3,7,11,20,21,22,28]);return {data:rows,metadata:{totalRecords:rows.length}};});
 assert.equal(result.rows.length,2);assert.equal(result.rows[0].account_guidance.restriction,'Restricted to student travel');assert.equal(result.rows[1].account_guidance,null);assert.equal(result.rows[0].balance,'100');
});
