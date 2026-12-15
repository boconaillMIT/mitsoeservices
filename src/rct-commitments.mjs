// Reviewed, insert-only SoE registration. Other contributors and payments are untouched.
import {randomUUID} from 'node:crypto';
import {createQbTransport} from './budget-hq-qb.mjs';
import tables from './rct-tables.json' with {type:'json'};
import duplicates from './commitment-duplicates.cjs';
import {fundingReview,fundingTotal,decisionState} from './rct-model.mjs';
export const CENTRAL_TABLE='bs2metn5i';
const JOURNAL_ROUND='RCT-SOE-COMMITMENTS',ROOT='https://mitsoeservices.netlify.app/soe-hq/rct-review';
export const COMMITMENT_FIELDS={fy:6,date:10,amount:11,department:12,detailedCategory:13,name:14,type:16,notes:18,status:26,person:28,years:30,direction:31,generalCategory:42};
const LABELS={6:'FY Commitment Start',10:'Date Committed',11:'Total Amount Committed',12:'Department',13:'Detailed Category',14:'Commitment name',16:'Type',18:'Notes',26:'Status',28:'Commitment Person (Last, First)',30:'# of Commitment Years',31:'In/Out',42:'General Category'};
const cell=(r,id)=>r[String(id)]?.value;
const esc=v=>String(v).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
const eq=(f,v)=>`{${f}.EX.'${String(v).replace(/\\/g,'\\\\').replace(/'/g,"\\'")}'}`;
const fail=(message,status=400)=>Object.assign(Error(message),{status});
const cents=v=>{if(typeof v!=='number'||!Number.isFinite(v)||v<=0||v>1e8||Math.abs(v*100-Math.round(v*100))>.00001)throw fail('A positive saved SoE amount with at most two decimal places is required.');return Math.round(v*100);};
const clean=(v,max=200)=>{if(typeof v!=='string'||!v.trim()||v.length>max||/[\u0000-\u001f]/.test(v))throw fail('Complete the commitment details.');return v.trim();};
const journalKey=id=>'RCT-SOE|'+id;
const marker=id=>'RCT-SOE-SOURCE:'+id;
const hasMarker=(row,id)=>String(cell(row,18)||'').split(/\r?\n/).includes(marker(id));
export function commitmentDraft(record){
 const r=fundingReview(record.review,record.source),dept=record.source.department||'';
 const rules=[[/Civil|\bCEE\b/i,'CEE'],[/Mechanical|MechE/i,'MechE'],[/Materials|DMSE/i,'DMSE'],[/Electrical|EECS/i,'EECS'],[/Chemical|ChemE/i,'ChemE'],[/Aeronaut|AeroAstro/i,'AeroAstro'],[/Nuclear|NSE/i,'NSE'],[/Biological|\bBE\b/i,'BE'],[/\bIMES\b/i,'IMES']];
 const units=rules.filter(([re])=>re.test(dept)).map(([,u])=>u);
 const total=fundingTotal(r,record.source);
 return {id:record.id,revision:record.revision,pi:record.source.pi,name:'FY27 RCT Round 2 — '+record.source.pi+' — SoE contribution',department:units.length===1?units[0]:units.length>1?'Multiple':'',amount:r.school,eligible:decisionState(r.decision)!=='declined'&&Number.isFinite(r.school)&&r.school>0&&Number.isFinite(total)&&total>0&&r.school<=total};
}
export function validateRegistration(input){
 if(!input||typeof input!=='object'||!['preview','create'].includes(input.mode)||!Array.isArray(input.selections)||!input.selections.length||input.selections.length>50)throw fail('Select at least one award.');
 if(Object.keys(input).some(k=>!['mode','selections','fy','date','years','status','type','generalCategory','detailedCategory','evidence','reviewToken','confirmed','duplicatesReviewed'].includes(k)))throw fail('Unexpected registration details.');
 const selections=input.selections.map(s=>{if(!s||Object.keys(s).some(k=>!['id','revision','name','department'].includes(k))||!/^FY27-RCT2\|[a-z-]{1,40}$/.test(s.id||''))throw fail('Invalid proposal selection.');return {id:s.id,revision:clean(s.revision,100),name:clean(s.name),department:clean(s.department)};}).sort((a,b)=>a.id.localeCompare(b.id));
 if(new Set(selections.map(s=>s.id)).size!==selections.length)throw fail('Select each proposal once.');
 const fy=clean(input.fy,4);if(!/^FY\d{2}$/.test(fy))throw fail('Choose the commitment fiscal year.');
 const date=clean(input.date,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw fail('Enter the documented commitment date.');
 const years=Number(input.years);if(!Number.isInteger(years)||years<1||years>20)throw fail('Enter the number of commitment years.');
 if(!['Pending','Active'].includes(input.status))throw fail('Choose Pending or Active for the SoE commitment.');
 const evidence=typeof input.evidence==='string'?input.evidence.trim():'';if(!evidence||evidence.length>6000)throw fail('Add the School decision or supporting evidence.');
 return {selections,fy,date,years,status:input.status,type:clean(input.type,80),generalCategory:clean(input.generalCategory,100),detailedCategory:clean(input.detailedCategory,100),evidence};
}
export function createRctCommitments({transport=createQbTransport(),table=tables.reviews,secret=()=>process.env.SESSION_SECRET,now=()=>new Date(),uuid=randomUUID}={}){
 async function query(from,select,where){const rows=[],seen=new Set();let total;
  for(let page=0;page<100;page++){const r=await transport.rest('records/query',{body:{from,select,...(where?{where}:{}),sortBy:[{fieldId:3,order:'ASC'}],options:{top:500,skip:rows.length}}});if(!Array.isArray(r.data)||!Number.isSafeInteger(r.metadata?.totalRecords)||total!==undefined&&total!==r.metadata.totalRecords)throw fail('The existing commitment check is incomplete. Nothing was created.',503);total=r.metadata.totalRecords;for(const row of r.data){const id=cell(row,3);if(!Number.isSafeInteger(id)||seen.has(id))throw fail('The existing commitment check changed. Check again.',503);seen.add(id);rows.push(row);}if(rows.length===total)return rows;if(rows.length>total||!r.data.length)break;}
  throw fail('The existing commitment check is incomplete. Nothing was created.',503);
 }
 async function schema(){const [fields,journal]=await Promise.all([transport.rest('fields?tableId='+CENTRAL_TABLE,{method:'GET'}),transport.rest('fields?tableId='+table,{method:'GET'})]);
  const mapped={};for(const [id,label]of Object.entries(LABELS)){const f=fields.find(f=>f.id===Number(id));if(!f||f.label!==label||f.properties?.formula)throw fail('Quickbase commitment fields have changed. Registration needs an administrator review.',503);mapped[id]=f;}
  const jf={};for(const label of ['Key','Round','Source JSON','Review JSON','Revision','Updated By','Updated At']){const f=journal.find(f=>f.label===label);if(!f||label==='Key'&&!f.unique)throw fail('Registration duplicate protection is unavailable.',503);jf[label]=f.id;}
  return {mapped,jf};
 }
 const centralRows=()=>query(CENTRAL_TABLE,[3,2,...Object.values(COMMITMENT_FIELDS)]);
 async function journals(f){return (await query(table,[3,...Object.values(f)],eq(f.Round,JOURNAL_ROUND))).map(r=>({rid:cell(r,3),key:cell(r,f.Key),revision:cell(r,f.Revision),source:JSON.parse(cell(r,f['Source JSON'])),state:JSON.parse(cell(r,f['Review JSON']))}));}
 function verify(row,entry){const values=entry.source.values;if(!row||!hasMarker(row,entry.source.id))return false;return Object.entries(values).every(([key,value])=>key==='notes'?String(cell(row,18)||'').includes(value):['amount','years'].includes(key)?Number(cell(row,COMMITMENT_FIELDS[key]))===value:String(cell(row,COMMITMENT_FIELDS[key])??'')===String(value));}
 function stateFor(entry,central){if(!entry)return null;const matches=central.filter(r=>hasMarker(r,entry.source.id)),match=matches.length===1?matches[0]:null;return {state:verify(match,entry)?'registered':'review-required',recordId:match?cell(match,3):entry.state.recordId||null,amount:entry.source.values.amount,name:entry.source.values.name,message:verify(match,entry)?'Registered and verified in Quickbase.':'A registration attempt exists. Review its outcome before creating anything else.'};}
 async function configuration(records){const {mapped,jf}=await schema(),[central,entries]=await Promise.all([centralRows(),journals(jf)]);return {choices:Object.fromEntries(['fy','department','status','type','generalCategory','detailedCategory'].map(k=>[k,mapped[COMMITMENT_FIELDS[k]].properties?.choices||[]])),awards:records.map(r=>{const draft=commitmentDraft(r),entry=entries.find(j=>j.key===journalKey(r.id));let registration=stateFor(entry,central);if(registration&&draft.amount!==registration.amount)registration={...registration,state:'review-required',message:'The saved SoE amount changed after registration. Review the existing commitment; it has not been overwritten.'};if(!registration){const existing=central.filter(c=>hasMarker(c,r.id));if(existing.length)registration={state:'review-required',recordId:cell(existing[0],3),message:'An existing commitment already references this proposal. Review its source link before creating another.'};}return {...draft,registration};})};}
 async function build(records,input,actor){const options=validateRegistration(input),{mapped,jf}=await schema(),[central,entries]=await Promise.all([centralRows(),journals(jf)]);
  for(const k of ['fy','type','generalCategory','detailedCategory'])if(!mapped[COMMITMENT_FIELDS[k]].properties?.choices?.includes(options[k]))throw fail('Choose a current Quickbase '+k+'.');
  const plans=options.selections.map(s=>{const record=records.find(r=>r.id===s.id);if(!record||record.revision!==s.revision)throw fail('A selected review changed. Reload saved reviews and prepare a new commitment preview.',409);const draft=commitmentDraft(record);if(!draft.eligible)throw fail('Selected proposals need a positive saved SoE amount within the award or request total, and must not be declined.');if(!mapped[12].properties?.choices?.includes(s.department))throw fail('Choose an existing Quickbase department.');
   const amount=cents(draft.amount)/100;
   const notes=[marker(s.id),'Source: '+ROOT+'?proposal='+encodeURIComponent(s.id)+'&view=summary','Proposal: '+record.source.title,'Proposal affiliation: '+record.source.department,'School share only: $'+amount.toFixed(2)+'. No other contributor or payment is recorded by this entry.','School commitment status: '+options.status+'. Provost/EVPT approval is separate and is not required by this registration.','Decision / evidence: '+options.evidence,'Registered by '+actor+' from saved review '+record.revision].join('\n');
   const values={fy:options.fy,date:options.date,years:options.years,status:options.status,type:options.type,generalCategory:options.generalCategory,detailedCategory:options.detailedCategory,direction:'Outgoing',person:draft.pi,name:s.name,department:s.department,amount,notes};
   const existing=entries.find(j=>j.key===journalKey(s.id)),registration=stateFor(existing,central);
   const sourceMatches=central.filter(r=>hasMarker(r,s.id));
   const matches=duplicates.findMatches(values,central,record.source.pi+' '+record.source.title);
   return {id:s.id,pi:draft.pi,values,registration,blocked:Boolean(existing||sourceMatches.length),matches};
  });
  const snapshot={options,actor,plans};return {options,jf,plans,snapshot};
 }
 function reviewKey(){const key=secret();if(!key||key.length<32)throw fail('Registration review is unavailable.',503);return key;}
 async function preview(records,input,actor){const b=await build(records,input,actor);return {plans:b.plans,total:b.plans.reduce((n,p)=>n+Math.round(p.values.amount*100),0)/100,reviewToken:duplicates.issueReview(b.snapshot,[],'rct-soe-registration',reviewKey(),now().getTime())};}
 async function create(records,input,actor){if(input.confirmed!==true||input.duplicatesReviewed!==true)throw fail('Confirm the School commitment details and complete the duplicate review.');const b=await build(records,input,actor);
  if(!duplicates.validReview(input.reviewToken,b.snapshot,[],'rct-soe-registration',reviewKey(),now().getTime()))throw fail('The preview expired or the saved reviews / existing commitments changed. Prepare and review a fresh preview.',409);
  const results=[];for(const plan of b.plans){if(plan.blocked){results.push({id:plan.id,...(plan.registration||{state:'review-required',message:'A source reference already exists in Quickbase. Review that commitment; nothing new was created.'})});continue;}
   // Unique source reservation precedes the central insert. Lost responses and concurrent
   // attempts cannot replay it; later checks reconcile by the permanent source marker.
   const attempt=uuid(),key=journalKey(plan.id),source={id:plan.id,values:plan.values,at:now().toISOString()},initial={state:'attempted',attempt};let rid;
   try{const values={Key:key,Round:JOURNAL_ROUND,'Source JSON':JSON.stringify(source),'Review JSON':JSON.stringify(initial),Revision:attempt,'Updated By':actor,'Updated At':now().getTime()};const response=await transport.native(table,'API_AddRecord',Object.entries(values).map(([k,v])=>`<field fid="${b.jf[k]}">${esc(v)}</field>`).join(''));rid=Number(/<rid>\s*(\d+)\s*<\/rid>/.exec(response)?.[1]);if(!Number.isSafeInteger(rid)||rid<=0)throw Error('Reservation unverified');}catch{results.push({id:plan.id,state:'review-required',message:'The registration reservation could not be confirmed. Check registration status before any retry.'});continue;}
   let recordId=null;try{const fields=Object.entries(plan.values).map(([k,v])=>`<field fid="${COMMITMENT_FIELDS[k]}">${esc(v)}</field>`).join(''),response=await transport.native(CENTRAL_TABLE,'API_AddRecord',fields);recordId=Number(/<rid>\s*(\d+)\s*<\/rid>/.exec(response)?.[1]);}catch{/* An unknown write outcome is reconciled by reads; never replay an insert. */}
   let result={id:plan.id,state:'review-required',recordId:Number.isSafeInteger(recordId)?recordId:null,message:'Creation could not be verified. Check registration status; do not create a second commitment.'};
   try{const central=await centralRows(),entry={source,state:initial};result={id:plan.id,...stateFor(entry,central)};if(result.state==='registered'){const info=await transport.native(table,'API_GetRecordInfo',`<rid>${rid}</rid>`),updateId=/<update_id>\s*([^<]+)\s*<\/update_id>/.exec(info)?.[1];if(updateId)await transport.native(table,'API_EditRecord',`<rid>${rid}</rid><update_id>${esc(updateId)}</update_id><field fid="${b.jf['Review JSON']}">${esc(JSON.stringify(result))}</field>`);}}catch{/* The reservation and central source marker permit read-only recovery. */}
   results.push(result);
  }return {results};
 }
 return {configuration,preview,create};
}
