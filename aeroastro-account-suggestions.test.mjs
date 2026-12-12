import test from 'node:test';import assert from 'node:assert/strict';
import {suggestAccounts} from './public/aeroastro-account-suggestions.mjs';
const account=(id,props={})=>({account:String(id),name:'Example account',status:'Open',control:'DP',currentBalance:1000,...props});
const data=rows=>({unit:'aeroastro',kind:'accounts',currentAvailable:true,rows,notes:[]});
const reference=(id,text)=>({accounts:[{account:String(id),entries:[{section:'Fund purpose',text,fields:[]}]}]});
test('ranks documented purpose matches and quotes evidence rather than treating balances as permission',()=>{
 const rows=[account(9900001,{name:'Graduate student conference travel',currentBalance:0}),account(9900002,{name:'Graduate support',currentBalance:999999})];
 const r=suggestAccounts(data(rows),null,'graduate student conference airfare');assert.equal(r[0].account.account,'9900001');assert.equal(r[0].account.currentBalance,0);assert.equal(r[0].evidence[0].label,'Account name');
});
test('uses scoped handover text, purpose fields and shared notes but never foreign references or private notebooks',()=>{
 const d=data([account(9900001)]),ref=reference(9900001,'Conference travel for students only.');
 assert.equal(suggestAccounts(d,ref,'student travel').length,1);
 assert.equal(suggestAccounts(d,reference(9900002,'student travel'),'student travel').length,0);
 d.notes=[{account:'9900002',text:'robotics',source:'Foreign note'}];d.privateNotes={text:'robotics'};assert.equal(suggestAccounts(d,null,'robotics').length,0);
 d.notes.push({account:'9900001',text:'Robotics outreach',source:'Fictional meeting'});assert.match(suggestAccounts(d,null,'robotics')[0].evidence[0].label,/Shared note/);
});
test('excludes closed, expired and unknown-control accounts, and requires faculty opt-in',()=>{
 const d=data([account(9900001,{name:'Travel',status:'Closed'}),account(9900002,{name:'Travel',endDate:'2020-01-01'}),account(9900003,{name:'Travel',control:'FC'}),account(9900004,{name:'Travel',control:''})]);
 assert.deepEqual(suggestAccounts(d,null,'travel'),[]);assert.deepEqual(suggestAccounts(d,null,'travel',{includeFaculty:true}).map(r=>r.account.account),['9900003']);
});
test('explicit negative-use terms exclude an account; other restrictions remain visible',()=>{
 const d=data([account(9900001,{name:'Student travel'})]);
 for(const text of ['Not for travel.','Cannot be used for conference expenses.','May not be used for student travel.'])assert.equal(suggestAccounts(d,reference(9900001,text),'student travel').length,0);
 const r=suggestAccounts(d,reference(9900001,'Only for graduate student travel with approval.'),'graduate travel');assert.equal(r[0].conditions.length,1);
});
test('abstains on unrelated or generic requests, wrong scope, wallet-only data, and returns at most five',()=>{
 const d=data([account(9900001,{name:'Travel'})]);for(const query of ['','please help me pay','equipment'])assert.equal(suggestAccounts(d,null,query).length,0);
 assert.equal(suggestAccounts({...d,unit:'other'},null,'travel').length,0);assert.equal(suggestAccounts({...d,currentAvailable:false},null,'travel').length,0);
 assert.equal(suggestAccounts(data(Array.from({length:10},(_,i)=>account(9900000+i,{name:'Travel'}))),null,'travel').length,5);
});
