import test from 'node:test';import assert from 'node:assert/strict';
import {suggestAccounts as matchAccounts,accountSuggestionTerms} from './public/aeroastro-account-suggestions.mjs';
const suggestAccounts=(data,reference,description,options={})=>matchAccounts(data,reference,description,{amount:100,...options});
import {suggestionFeedbackNote,excludedBySuggestionFeedback,stripSuggestionFeedback} from './public/account-suggestion-feedback.mjs';
import {saveCommitmentSuggestionFeedback} from './public/commitment-account-suggestions.mjs';
const exclude=()=>suggestionFeedbackNote({purpose:'graduate student conference travel',reason:'This source is unsuitable for these students.'});
const inventory=notes=>({unit:'school',kind:'accounts',currentAvailable:true,rows:[{account:'9900001',name:'Graduate student travel and teaching fund',status:'Open',control:'DP',currentBalance:1000}],notes:[{account:'9900001',text:notes}]});
test('saved feedback suppresses the matching purpose and common travel synonyms, not unrelated purposes',()=>{
 assert.equal(suggestAccounts(inventory(''),null,'graduate student travel',{unit:'school'}).length,1);
 assert.equal(suggestAccounts(inventory(exclude()),null,'conference trip for graduate students',{unit:'school'}).length,0);
 assert.equal(suggestAccounts(inventory(exclude()),null,'teaching',{unit:'school'}).length,1);
 assert.equal(suggestAccounts({...inventory(exclude()),rows:[...inventory('').rows,{account:'9900002',name:'Graduate student travel',status:'Open',control:'DP',currentBalance:1000}]},null,'graduate student travel',{unit:'school'})[0].account.account,'9900002');
});
test('feedback is not positive matching evidence and its free-text reason cannot create a broader exclusion',()=>{
 const note=suggestionFeedbackNote({purpose:'graduate student travel',reason:'Not for faculty teaching.'});
 assert.equal(suggestAccounts(inventory(note),null,'teaching',{unit:'school'}).length,1);
 assert.doesNotMatch(stripSuggestionFeedback('Original guidance\n'+note),/faculty/);
 assert.equal(suggestAccounts({...inventory(note),rows:[{...inventory('').rows[0],name:'Unrelated fund'}]},null,'faculty teaching',{unit:'school'}).length,0);
});
test('undo appends an Allow decision; it does not remove earlier notes',()=>{
 const allow=suggestionFeedbackNote({purpose:'graduate student conference travel',reason:'Undo prior feedback.',action:'Allow'}),notes=exclude()+'\n'+allow;
 assert.equal(excludedBySuggestionFeedback(notes,accountSuggestionTerms('graduate student trip'),accountSuggestionTerms),false);
 assert.equal(suggestAccounts(inventory(notes),null,'graduate student travel',{unit:'school'}).length,1);
 assert.match(notes,/Action: Exclude/);assert.match(notes,/Action: Allow/);
});
test('feedback validation keeps human-readable notes bounded and never makes generic text a global blacklist',()=>{
 assert.throws(()=>suggestionFeedbackNote({purpose:'',reason:'example'}));assert.throws(()=>suggestionFeedbackNote({purpose:'travel',reason:'x'.repeat(2501)}));
 assert.equal(excludedBySuggestionFeedback(suggestionFeedbackNote({purpose:'support',reason:'example'}),['travel'],accountSuggestionTerms),false);
 assert.equal(excludedBySuggestionFeedback('2026-12-12 · example@mit.edu\n'+exclude(),accountSuggestionTerms('graduate student travel'),accountSuggestionTerms),true);
});
test('saving feedback appends through existing versioned notes without client authorship or financial writes',async()=>{
 const row={key:'9900001',account_record_id:10},calls=[],feedback={purpose:'Graduate student travel',reason:'Fictional restriction.',operationId:'00000000-0000-4000-8000-000000000001'};
 const result=await saveCommitmentSuggestionFeedback(row,feedback,async(target,body)=>{calls.push({target,body});return body?{saved:true}:{canWrite:true,version:'17',account:{notes:'Original note'}};});
 assert.equal(calls.length,3);assert.equal(calls[1].body.version,'17');assert.equal(calls[1].body.operationId,feedback.operationId);assert.match(calls[1].body.text,/Reason: Fictional restriction/);assert.deepEqual(Object.keys(calls[1].body).sort(),['operationId','text','version']);assert.equal(result.account.notes,'Original note');
});
test('conflicts and read-only notes remain failures; no rule is assumed saved',async()=>{
 await assert.rejects(saveCommitmentSuggestionFeedback({key:'9900001'},{purpose:'Travel',reason:'Test'},async()=>({canWrite:false})),/permission/);
 await assert.rejects(saveCommitmentSuggestionFeedback({key:'9900001'},{purpose:'Travel',reason:'Test'},async(row,body)=>{if(body)throw Object.assign(Error('Source changed'),{status:409});return {canWrite:true,version:'17'};}),e=>e.status===409);
});

test('newest server-stamped feedback wins for both QuickBase newest-first and oldest-first logs',()=>{const first='[JAN-01-26 Example User] 2026-01-01T12:00:00.000Z · example@mit.edu\n'+exclude(),undo='[JAN-02-26 Example User] 2026-01-02T12:00:00.000Z · example@mit.edu\n'+suggestionFeedbackNote({purpose:'graduate student conference travel',reason:'Undo fictional test exclusion.',action:'Allow'});for(const notes of [first+'\n\n'+undo,undo+'\n\n'+first]){assert.equal(excludedBySuggestionFeedback(notes,accountSuggestionTerms('graduate student conference travel'),accountSuggestionTerms),false);assert.equal(suggestAccounts(inventory(notes),null,'graduate student travel',{unit:'school'}).length,1);}const later='2026-01-03T12:00:00.000Z · example@mit.edu\n'+exclude();assert.equal(excludedBySuggestionFeedback(later+'\n'+undo+'\n'+first,accountSuggestionTerms('graduate student conference travel'),accountSuggestionTerms),true);});
