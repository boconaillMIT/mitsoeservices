import test from 'node:test';import assert from 'node:assert/strict';
import {loadCommitmentSuggestionAccounts,proposedSource} from './public/commitment-account-suggestions.mjs';
import {schoolSuggestionSource} from './public/school-account-suggestions.mjs';
import {suggestAccounts as matchAccounts} from './public/aeroastro-account-suggestions.mjs';
const suggestAccounts=(data,reference,description,options={})=>matchAccounts(data,reference,description,{amount:100,...options});
const row=(key,extra={})=>({key,name:'Fictional student travel fund',balance:'5000',...extra});
const guidance=(key,extra={})=>({key,recordId:100,guidance:{control:'DP',description:'Graduate student conference travel',restriction:'Only with approval',notes:'Fictional guidance',closedMoved:false,...extra}});
const fetcher=(report,links)=>async(url,options)=>({ok:true,json:async()=>url.includes('published-report')?{result:report}:links});
test('commitment suggestions use only authorized report accounts and the shared account matching rules',async()=>{
 const r=await loadCommitmentSuggestionAccounts(fetcher({period:'202706',rows:[row('9900001'),row('9900002'),row('9900003'),row('9900004')]},{fy:'FY2027',accounts:[guidance('9900001'),guidance('9900002',{control:'FC'}),guidance('9900003',{closedMoved:true}),guidance('9900004',{restriction:'Not for student travel'}),guidance('9900099')]}));
 const source=schoolSuggestionSource(r),matches=suggestAccounts(source.data,source.reference,'graduate student conference travel',{unit:'school'});assert.deepEqual(matches.map(m=>m.account.account),['9900001']);assert.match(matches[0].conditions[0].text,/approval/);
 const withFaculty=suggestAccounts(source.data,source.reference,'travel',{unit:'school',includeFaculty:true});assert.equal(withFaculty.length,2);assert(!withFaculty.some(m=>m.account.account==='9900099'));
});
test('suggestion reads never transmit the request description or alter published forecasts',async()=>{
 const report={period:'202706',rows:[row('9900001',{after:'123',projected:'45'})]},before=JSON.stringify(report);let calls=0;
 await loadCommitmentSuggestionAccounts(async(url,options)=>{calls++;assert.equal(options.body,undefined);assert.equal(options.method,undefined);assert.equal(options.credentials,'same-origin');assert.equal(options.cache,'no-store');return {ok:true,json:async()=>url.includes('published-report')?{result:report}:{fy:'FY2027',accounts:[guidance('9900001')]}};});
 assert.equal(calls,2);assert.equal(JSON.stringify(report),before);
});
test('missing guidance, mismatched fiscal years and unavailable sources cannot become account suggestions',async()=>{
 const r=await loadCommitmentSuggestionAccounts(fetcher({period:'202706',rows:[row('9900001')]},{fy:'FY2027',accounts:[]}));const s=schoolSuggestionSource(r);assert.equal(suggestAccounts(s.data,s.reference,'travel',{unit:'school'}).length,0);
 await assert.rejects(loadCommitmentSuggestionAccounts(fetcher({period:'202706',rows:[]},{fy:'FY2026',accounts:[]})),/period changed/);
 await assert.rejects(loadCommitmentSuggestionAccounts(async()=>({ok:false})),/unavailable/);
});
test('choosing an account changes only the preparation copy, preserving payment amounts and original splits',()=>{
 const payment={amount:200,from:[{account:'9900002',amount:50},{account:'9900003',amount:150}],to:['9900004']},before=JSON.stringify(payment),account={...row('9900001'),account_guidance:guidance('9900001').guidance};
 const result=proposedSource(payment,account);assert.deepEqual(result.from,[{account:'9900001',amount:200}]);assert.equal(JSON.stringify(payment),before);assert.deepEqual(result.to,payment.to);
 for(const invalid of [{...account,balance:null},{...account,key:'not-an-account'},{...account,account_guidance:{control:'DP',closedMoved:true}},{...account,account_guidance:{control:'Unknown'}}])assert.throws(()=>proposedSource(payment,invalid));
});
