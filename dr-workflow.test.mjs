import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {cleanRequest,applyAction,visibleRecord,submissionErrors,money,soePercent} from './public/dr-model.mjs';
const now=()=> '2026-11-26T15:00:00.000Z',owner={kerberos:'studentx',canWrite:false},first={kerberos:'reviewera',canWrite:true},second={kerberos:'reviewerb',canWrite:true};
export function fixture(overrides={}){return {id:randomUUID(),revision:randomUUID(),owner:'studentx',createdBy:'studentx',organizationId:randomUUID(),departmentSource:'directory',status:'submitted',request:cleanRequest({requesterName:'Test Student',requesterEmail:'studentx@mit.edu',department:'Test department',organization:'Fictional Robotics Club',organizationType:'Student team',teamRole:'Treasurer',title:'Fictional workshop',purpose:'Run a fictional workshop.',beneficiaries:'Test students',soeConnection:'Engineering education',fundUse:'Materials',activityStart:'2027-06-01',activityEnd:'2027-06-02',deadline:'2027-05-01',members:8,soeMembers:4,requested:1000,goal:50000,secured:0,budget:[{description:'Materials',amount:1000}],correspondence:'Internal email text'}),validity:null,finance:null,files:[],history:[],createdAt:now(),updatedAt:now(),...overrides};}
const apply=(record,command,actor=first)=>applyAction(record,command,actor,{uuid:randomUUID,now});
test('validity approval needs no cost object, financial approval needs a different person',()=>{
 const valid=apply(fixture(),{action:'validity',validity:{by:'spoof'}});assert.equal(valid.status,'finance');assert.equal(valid.validity.by,'reviewera');assert.equal(valid.finance,null);
 assert.throws(()=>apply(valid,{action:'finance',amount:1000,costObject:'TEST-CO',message:'Approved'},first),e=>e.status===403&&/different person/.test(e.message));
 const approved=apply(valid,{action:'finance',amount:1000,costObject:'TEST-CO',message:'Approved'},second);assert.equal(approved.status,'approved');assert.equal(approved.finance.by,'reviewerb');assert.equal(approved.finance.costObject,'TEST-CO');
});
test('financial approval requires validity, positive amount, cost object and decision message',()=>{
 const record=fixture();assert.throws(()=>apply(record,{action:'finance',amount:1000,costObject:'TEST'},second),/Validity approval/);
 const valid=apply(record,{action:'validity'});
 for(const command of [{amount:0,costObject:'TEST',message:'Decision'},{amount:1001,costObject:'TEST',message:'Decision'},{amount:1000,costObject:'',message:'Decision'},{amount:1000,costObject:'TEST',message:''}])assert.throws(()=>apply(valid,{action:'finance',...command},second));
 const partial=apply(valid,{action:'finance',amount:500,costObject:'TEST',message:'Partial award'},second);assert.equal(partial.status,'partial');
});
test('readers and requesters cannot take staff approval actions',()=>{
 for(const action of ['validity','finance','review','information','decline','note','reopen','reopenFinance'])assert.throws(()=>apply(fixture(),{action},owner),e=>e.status===403);
 assert.throws(()=>apply(fixture(),{action:'withdraw'},{kerberos:'outsider',canWrite:false}),e=>e.status===404);
});
test('itemized attachment threshold is strictly greater than $1,000',()=>{
 const r=fixture();assert.deepEqual(submissionErrors(r),[]);r.request.requested=1000.01;r.request.budget[0].amount=1000.01;
 assert.match(submissionErrors(r).join(' '),/attached itemized budget/);r.files=[{kind:'supporting'}];assert(submissionErrors(r).length);r.files=[{kind:'budget'}];assert.deepEqual(submissionErrors(r),[]);
});
test('fundraising goal is never substituted for the SoE request',()=>{
 const r=fixture();r.request.requested=null;assert.equal(r.request.goal,50000);assert.match(submissionErrors(r).join(' '),/specifically requested/);
});
test('identity, directory department, approvals and audit attribution cannot be forged on save',()=>{
 const record=fixture({status:'draft'}),saved=apply(record,{action:'save',request:{...record.request,requesterName:'Spoof',requesterEmail:'spoof@example.com',department:'Spoof',correspondence:'Overwrite'},finance:{by:'spoof'},history:[]},owner);
 assert.equal(saved.request.requesterName,'Test Student');assert.equal(saved.request.requesterEmail,'studentx@mit.edu');assert.equal(saved.request.department,'Test department');assert.equal(saved.request.correspondence,'Internal email text');assert.equal(saved.finance,null);assert.equal(saved.history[0].by,'studentx');
});
test('an authenticated requester can complete an incomplete staff-entered inquiry',()=>{
 const record=fixture({status:'inquiry',departmentSource:'self-reported'});record.request.requesterName='';record.request.department='';
 const saved=apply(record,{action:'save',request:{...record.request,requesterName:'Spoof',department:'Spoof'}},{...owner,identity:{name:'Verified Student',email:'studentx@mit.edu',department:'Verified department'}});
 assert.equal(saved.request.requesterName,'Verified Student');assert.equal(saved.request.department,'Verified department');assert.equal(saved.departmentSource,'directory');assert.deepEqual(submissionErrors(saved),[]);assert.equal(apply(saved,{action:'submit'},owner).status,'submitted');
});
test('requester response and reopening invalidate approvals; history keeps prior approvals',()=>{
 const valid=apply(fixture(),{action:'validity'}),info=apply(valid,{action:'information',message:'Please revise the budget.'},second);assert.equal(info.validity,null);assert.equal(info.finance,null);assert.equal(info.status,'information');assert.equal(info.history[0].snapshot.validity.by,'reviewera');
 const response=apply(info,{action:'save',request:{...info.request,title:'Revised workshop'}},owner),submitted=apply(response,{action:'submit'},owner);assert.equal(submitted.status,'submitted');assert.equal(submitted.validity,null);
 const approved=apply(valid,{action:'finance',amount:1000,costObject:'TEST',message:'Approved'},second);assert.throws(()=>apply(approved,{action:'save',request:approved.request}),/Reopen/);
 const reopened=apply(approved,{action:'reopen',message:'Scope changed'});assert.equal(reopened.status,'information');assert.equal(reopened.validity,null);assert.equal(reopened.history[1].snapshot.finance.costObject,'TEST');
});
test('financial amendments preserve validity but require a new independent financial approval',()=>{
 const valid=apply(fixture(),{action:'validity'}),approved=apply(valid,{action:'finance',amount:900,costObject:'OLD',message:'Partial'},second),amended=apply(approved,{action:'reopenFinance',message:'Change funding source'});
 assert.equal(amended.status,'finance');assert.equal(amended.validity.by,'reviewera');assert.equal(amended.finance,null);assert.throws(()=>apply(amended,{action:'finance',amount:900,costObject:'NEW',message:'Amended'},first),/different person/);
 assert.equal(apply(amended,{action:'finance',amount:900,costObject:'NEW',message:'Amended'},second).finance.costObject,'NEW');
});
test('requester responses and downloads never receive internal correspondence, cost objects or snapshots',()=>{
 let record=apply(fixture(),{action:'validity'});record=apply(record,{action:'finance',amount:1000,costObject:'SECRETCO',message:'Approved'},second);record=apply(record,{action:'note',message:'SECRETNOTE'});record.files=[{id:randomUUID(),kind:'correspondence',filename:'SECRETFILE.eml'},{id:randomUUID(),kind:'budget',filename:'budget.pdf'}];
 const publicData=JSON.stringify(visibleRecord(record,false));for(const secret of ['SECRETCO','SECRETNOTE','SECRETFILE','snapshot','Internal email text'])assert(!publicData.includes(secret),secret);assert.equal(visibleRecord(record,false).files.length,1);assert(visibleRecord(record,true).history.some(h=>h.message==='SECRETNOTE'));
});
test('zero and unknown amounts remain distinct and membership counts cannot conflict',()=>{
 assert.equal(money(0),0);assert.equal(money(null),null);for(const value of [-1,NaN,Infinity,1.001,'10'])assert.throws(()=>money(value));assert.throws(()=>cleanRequest({members:2,soeMembers:3}));assert.throws(()=>cleanRequest({members:1.5}));assert.equal(soePercent({members:8,soeMembers:4}),50);assert.equal(soePercent({members:0,soeMembers:0}),null);
});
test('withdrawal closes a request and preserves earlier submitted snapshots',()=>{
 const r=apply(fixture({status:'draft'}),{action:'submit'},owner),withdrawn=apply(r,{action:'withdraw'},owner);assert.equal(withdrawn.status,'withdrawn');assert.equal(withdrawn.history[0].snapshot.request.title,'Fictional workshop');assert.throws(()=>apply(withdrawn,{action:'submit'},owner));
});
test('legacy requests retain funding deadlines and notes without inventing new answers',()=>{
 const legacy=fixture().request;for(const key of ['decisionDeadline','collateralDeadline','activityType','previousFunded','requesterPhone','recognitionApplicable','recognitionDetails','recognitionMaterials','otherMITFunding','mitFundingRequests','otherDeadlines'])delete legacy[key];legacy.otherFunding='Earlier non-MIT and MIT funding notes';legacy.previousDetails='Earlier self-reported history';
 const normalized=cleanRequest(legacy);assert.equal(normalized.deadline,'2027-05-01');assert.equal(normalized.decisionDeadline,'');assert.equal(normalized.activityType,'unknown');assert.equal(normalized.previousFunded,'unknown');assert.equal(normalized.recognitionApplicable,'unknown');assert.equal(normalized.otherFunding,legacy.otherFunding);assert.equal(normalized.previousDetails,legacy.previousDetails);assert.deepEqual(submissionErrors({...fixture(),request:legacy}),[]);
});
test('new timing, contact, activity, history, MIT funding and recognition answers survive saves and snapshots',()=>{
 const record=fixture({status:'draft'}),request={...record.request,requesterPhone:'+1 (555) 010-0100',activityType:'annual',decisionDeadline:'2027-03-01',deadline:'2027-05-01',collateralDeadline:'2027-04-01',otherDeadlines:'Printed program due April 15',previous:'yes',previousFunded:'no',otherMITFunding:'yes',mitFundingRequests:[{unit:'Fictional MIT unit',requested:600,received:0,status:'pending'}],recognitionApplicable:'yes',recognitionDetails:'SoE acknowledgment on the event website and signage.',recognitionMaterials:'SoE logo'};
 const saved=apply(record,{action:'save',request},owner);for(const key of ['requesterPhone','activityType','decisionDeadline','deadline','collateralDeadline','otherDeadlines','previous','previousFunded','otherMITFunding','mitFundingRequests','recognitionApplicable','recognitionDetails','recognitionMaterials'])assert.deepEqual(saved.request[key],request[key],key);
 assert.equal(saved.request.requested,1000);assert.equal(saved.request.mitFundingRequests[0].requested,600);assert.equal(saved.request.mitFundingRequests[0].received,0);assert.equal(saved.history[0].snapshot.request.recognitionDetails,request.recognitionDetails);assert.deepEqual(submissionErrors(saved),[]);
 const submitted=apply(saved,{action:'submit'},owner),valid=apply(submitted,{action:'validity'});assert.equal(valid.request.decisionDeadline,'2027-03-01');assert.equal(visibleRecord(valid,false).request.requesterPhone,request.requesterPhone);
});
test('new answers are retained when an older client sends only the original intake fields',()=>{
 const record=fixture({status:'draft'});Object.assign(record.request,{activityType:'annual',decisionDeadline:'2027-03-01',previousFunded:'yes',requesterPhone:'555-0100',recognitionApplicable:'yes',recognitionDetails:'Website acknowledgment',otherMITFunding:'yes',mitFundingRequests:[{unit:'Test unit',requested:500,received:null,status:'pending'}]});
 const saved=apply(record,{action:'save',request:{title:'Updated by an older client'}},owner);assert.equal(saved.request.title,'Updated by an older client');assert.equal(saved.request.decisionDeadline,'2027-03-01');assert.equal(saved.request.recognitionDetails,'Website acknowledgment');assert.equal(saved.request.mitFundingRequests[0].unit,'Test unit');assert.equal(saved.request.deadline,record.request.deadline);
});
test('recognition and MIT funding details are required only for affirmative answers',()=>{
 const record=fixture();record.request.otherMITFunding='yes';record.request.recognitionApplicable='yes';assert.match(submissionErrors(record).join(' '),/Name each MIT/);assert.match(submissionErrors(record).join(' '),/Describe the proposed recognition/);
 record.request.mitFundingRequests=[{unit:'Test unit',requested:null,received:null,status:'unknown'}];record.request.recognitionDetails='Program acknowledgment';assert.deepEqual(submissionErrors(record),[]);
 const notApplicable=cleanRequest({...record.request,otherMITFunding:'no',recognitionApplicable:'no',recognitionMaterials:'Old logo',collateralDeadline:'2027-04-01'});assert.deepEqual(notApplicable.mitFundingRequests,[]);assert.equal(notApplicable.recognitionDetails,'');assert.equal(notApplicable.collateralDeadline,'');assert.deepEqual(submissionErrors({...record,request:notApplicable}),[]);
});
test('new fields reject invalid dates, amounts, choices and overlarge collections',()=>{
 for(const input of [{decisionDeadline:'2027-02-30'},{collateralDeadline:'2027-13-01'},{activityType:'invalid'},{previousFunded:'maybe'},{recognitionApplicable:'maybe'},{requesterPhone:'1'.repeat(81)},{mitFundingRequests:[{unit:'Test',requested:-1}]},{mitFundingRequests:[{unit:'Test',received:1.001}]},{mitFundingRequests:[{unit:'Test',status:'invented'}]},{mitFundingRequests:Array(31).fill({unit:'Test'})},{mitFundingRequests:'not an array'}])assert.throws(()=>cleanRequest(input));
 assert.equal(cleanRequest({mitFundingRequests:[{unit:'Test',requested:0,received:null}]}).mitFundingRequests[0].requested,0);
});
test('SOLE recognition is self-reported, validates choices and remains unknown on legacy requests',()=>{
 assert.equal(cleanRequest({}).soleRecognition,'unknown');
 for(const soleRecognition of ['yes','no','unknown','not_applicable'])assert.equal(cleanRequest({soleRecognition}).soleRecognition,soleRecognition);
 for(const soleRecognition of ['verified',true,'__proto__'])assert.throws(()=>cleanRequest({soleRecognition}),/SOLE recognition/);
 const record=fixture({status:'draft'}),saved=apply(record,{action:'save',request:{soleRecognition:'yes'}},owner);assert.equal(saved.request.soleRecognition,'yes');assert.equal(saved.history.at(-1).snapshot.request.soleRecognition,'yes');assert.equal(visibleRecord(saved,false).request.soleRecognition,'yes');
 const olderClient=apply(saved,{action:'save',request:{title:'New title from an older client'}},owner);assert.equal(olderClient.request.soleRecognition,'yes');
});
test('new requests no longer need a separate SoE connection answer; old answers are retained',()=>{
 const record=fixture({status:'draft'});record.request.soeConnection='';assert.deepEqual(submissionErrors(record),[]);assert.equal(apply(record,{action:'submit'},owner).status,'submitted');
 record.request.soeConnection='Earlier connection narrative';const saved=apply(record,{action:'save',request:{beneficiaries:'MIT / SoE students will mentor community participants.'}},owner);assert.equal(saved.request.soeConnection,'Earlier connection narrative');assert.equal(saved.history.at(-1).snapshot.request.soeConnection,'Earlier connection narrative');
});
test('collecting SOLE recognition does not silently implement the draft student-only eligibility or award cap',()=>{
 for(const soleRecognition of ['no','unknown','not_applicable']){const record=fixture();record.request.soleRecognition=soleRecognition;record.request.organizationType='Other organization';assert.deepEqual(submissionErrors(record),[]);}
 const record=fixture();record.request.requested=2500;record.request.budget[0].amount=2500;record.files=[{kind:'budget'}];const valid=apply(record,{action:'validity'});assert.equal(apply(valid,{action:'finance',amount:2500,costObject:'TEST',message:'Fictional approval'},second).finance.amount,2500);
});
