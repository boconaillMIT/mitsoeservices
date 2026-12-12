import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {setupAccountSuggestions} from './public/account-suggestions.mjs';
import {schoolSuggestionFeedback,unitSuggestionFeedback} from './public/account-suggestion-notes.mjs';
import {schoolSuggestionSource} from './public/school-account-suggestions.mjs';
const id='00000000-0000-4000-8000-000000000001',feedback={account:'9900001',purpose:'Student travel',reason:'Fictional restriction',operationId:id};
test('every view imports the generic template; the old AeroAstro entry is a compatibility export',()=>{
 for(const name of ['aeroastro-finance.js','school-account-suggestions.mjs','commitment-account-suggestions.mjs'])assert.match(fs.readFileSync('public/'+name,'utf8'),/from '\.\/account-suggestions\.mjs'/);
 assert.match(fs.readFileSync('public/aeroastro-account-suggestions.mjs','utf8'),/export \* from '\.\/account-suggestions\.mjs'/);
});
test('School feedback is limited to loaded accounts and write permission; notes update without changing balances',async()=>{
 const row={key:'9900001',account_record_id:100,balance:500},result={can_write_account_notes:true,rows:[row]};let writes=0;
 const save=schoolSuggestionFeedback({getResult:()=>result,request:async(target,body)=>{assert.equal(target,row);if(body)writes++;return {canWrite:true,version:'1',account:{control:'DP',notes:'Server-stamped example note',fundDescription:'Travel',flags:{closedMoved:false}}};}});
 await save(feedback);assert.equal(writes,1);assert.equal(row.account_guidance.notes,'Server-stamped example note');assert.equal(row.balance,500);
 await assert.rejects(save({...feedback,account:'9900002'}));result.can_write_account_notes=false;await assert.rejects(save(feedback));assert.equal(writes,1);
 assert.equal(schoolSuggestionSource(result).data.canNote,false);
});
test('unit feedback uses only that unit’s shared note endpoint and trusts server authorship',async()=>{
 const data={unit:'aeroastro',kind:'accounts',canNote:true,currentAvailable:true,rows:[{account:'9900001'}],notes:[]};let calls=0;
 const save=unitSuggestionFeedback({unit:'aeroastro',getData:()=>data,request:async(path,options)=>{calls++;assert.equal(path,'notes');const body=JSON.parse(options.body);assert.deepEqual(Object.keys(body).sort(),['account','operationId','source','text']);return {note:{unit:'aeroastro',account:body.account,id:body.operationId,text:body.text,by:'example',at:'2026-12-12T12:00:00Z'}};}});
 await save(feedback);await save(feedback);assert.equal(data.notes.length,1);assert.equal(data.notes[0].by,'example');
 data.canNote=false;await assert.rejects(save(feedback));data.canNote=true;data.unit='other';await assert.rejects(save(feedback));data.unit='aeroastro';await assert.rejects(save({...feedback,account:'9900002'}));assert.equal(calls,2);
});
test('a mismatched unit save response cannot become local feedback',async()=>{
 const data={unit:'aeroastro',kind:'accounts',canNote:true,currentAvailable:true,rows:[{account:'9900001'}],notes:[]};const save=unitSuggestionFeedback({unit:'aeroastro',getData:()=>data,request:async()=>({note:{unit:'other',id,account:'9900001',text:'wrong'}})});await assert.rejects(save(feedback));assert.equal(data.notes.length,0);
});
class Element{constructor(doc,tag,text=''){this.doc=doc;this.tag=tag;this.textContent=text;this.children=[];this.handlers={};}set id(v){this.doc.ids.set(v,this);}append(...nodes){this.children.push(...nodes);}before(){}setAttribute(){}addEventListener(name,fn){this.handlers[name]=fn;}replaceChildren(...nodes){this.children=nodes;}}
test('the same shared panel renders feedback for writers and hides it for readers',()=>{
 for(const unit of ['school','aeroastro'])for(const canNote of [true,false]){
  const doc={ids:new Map(),getElementById(id){return this.ids.get(id);},createElement(tag){return new Element(this,tag);},createTextNode(text){return new Element(this,'text',text);}};doc.head=new Element(doc,'head');const anchor=new Element(doc,'p');anchor.id='anchor';
  const data={unit,kind:'accounts',currentAvailable:true,canNote,rows:[{account:'9900001',name:'Student travel fund',status:'Open',control:'DP',currentBalance:1000}],notes:[]};
  setupAccountSuggestions({doc,unit,anchorId:'anchor',getData:()=>data,getReference:()=>unit==='aeroastro'?{suggestionGuidance:{version:1},accounts:[{account:'9900001',entries:[],suggestionRule:{}}]}:null,openAccount(){},onFeedback:async()=>{}});
  const panel=doc.getElementById('account-suggestions'),form=panel.children.find(c=>c.tag==='form');doc.getElementById('account-request-description').value='student travel';doc.getElementById('account-request-amount').value='100';form.handlers.submit({preventDefault(){}});
  const descendants=node=>[node,...node.children.flatMap(descendants)];const all=descendants(panel);assert.equal(all.some(n=>n.tag==='summary'&&n.textContent==='Not suitable — add reason'),canNote);
 }
});
