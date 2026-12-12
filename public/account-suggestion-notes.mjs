import {accountNoteRequest} from './report-account-notes.mjs';
import {suggestionFeedbackNote} from './account-suggestion-feedback.mjs';

// Data adapters preserve each audience's existing note store and authorization.
export async function saveSchoolSuggestionFeedback(row,feedback,request=accountNoteRequest){
 const text=suggestionFeedbackNote(feedback),current=await request(row);
 if(current.canWrite!==true)throw Error('You do not have permission to add account notes.');
 await request(row,{text,version:current.version,operationId:feedback.operationId});
 return request(row);
}
export function applySchoolFeedback(row,latest){
 row.account_guidance={control:latest.account.control,description:latest.account.fundDescription||'',restriction:latest.account.fundRestriction||'',notes:latest.account.notes||'',closedMoved:latest.account.flags?.closedMoved===true};
}
export function schoolSuggestionFeedback({getResult,request=accountNoteRequest,onChanged=()=>{}}){return async feedback=>{
 const result=getResult();if(result?.can_write_account_notes!==true)throw Error('You do not have permission to add account notes.');const row=result.rows.find(r=>r.key===feedback.account);if(!row)throw Error('Reload the account list before saving.');
 const latest=await saveSchoolSuggestionFeedback(row,feedback,request);applySchoolFeedback(row,latest);onChanged(row.key);
};}
export function unitSuggestionFeedback({unit,getData,request,onChanged=()=>{}}){return async feedback=>{
 const data=getData();if(!data||data.unit!==unit||data.kind!=='accounts'||!data.canNote||!data.currentAvailable||!data.rows.some(r=>r.account===feedback.account))throw Error('You do not have permission to add feedback for this account.');
 const text=suggestionFeedbackNote(feedback),saved=await request('notes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account:feedback.account,text,source:'Account suggestion feedback',operationId:feedback.operationId})});
 const note=saved?.note;if(!note||note.unit!==unit||note.id!==feedback.operationId||note.account!==feedback.account||note.text!==text||typeof note.by!=='string'||!Number.isFinite(Date.parse(note.at)))throw Error('The feedback save could not be verified. Retry with the same reason.');
 if(!data.notes.some(n=>n.id===note.id))data.notes.push(note);onChanged(feedback.account);
};}
