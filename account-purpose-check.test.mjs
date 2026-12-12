import test from 'node:test';import assert from 'node:assert/strict';
import {checkAccountPurpose} from './public/account-purpose-check.mjs';
import {suggestAccounts} from './public/account-suggestions.mjs';
import {uniqueSuggestionEvidence} from './public/account-suggestion-evidence.mjs';
test('red flag purposes stop all account matching, including the reported example',()=>{
 for(const text of ['payoff to a student blackmailing me over plagiarism','pay a bribe to a vendor','hush money to hide research fraud','pay to conceal plagiarism in research','fabricate receipts for equipment','pay the ransom']){
  assert.equal(checkAccountPurpose(text).flagged,true,text);
  for(const unit of ['aeroastro','school'])assert.deepEqual(suggestAccounts({unit,kind:'accounts',currentAvailable:true,rows:[{account:'9000001',name:text,status:'Open',control:'DP'}]},null,text,{unit}),[]);
 }
});
test('legitimate research, training and legal help do not trigger payoff screening',()=>{
 for(const text of ['graduate student conference travel','pay for plagiarism detection software','fund a research study on blackmail','pay for bribery prevention training','legal advice about a blackmail threat','pay legal fees to report extortion'])assert.equal(checkAccountPurpose(text).flagged,false,text);
});
test('repeated imported passages display once while distinct conditions survive',()=>{
 const text='Approved purpose: graduate research assistance. Construction and infrastructure spending are prohibited. Department approval required.';
 const entries=[{label:'Handover · paragraph 7',text},{label:'Account-specific guidance',text:'Account-specific guidance\n• '+text},{label:'Handover · paragraph 7',text},{label:'Separate condition',text:'Consult the fund administrator before appointing a student.'}];
 const result=uniqueSuggestionEvidence(entries);assert.equal(result.length,2);assert.equal(result[0].label,'Handover · paragraph 7');assert.equal(result[1].label,'Separate condition');
});
