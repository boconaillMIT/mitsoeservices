import test from 'node:test';
import assert from 'node:assert/strict';
import {paymentGroups,appendPaymentGroups} from './public/report-payments.mjs';

const row={projected:'30',actual:'70',details:[
 {payment:'1',commitment:'Fictional outstanding award',status:'Projected',amount:'30'},
 {payment:'2',commitment:'Fictional paid award',status:'Actual',amount:'70'}
]};
test('Actual payments appear only in Paid; Projected payments appear only in Outstanding',()=>{
 const [outstanding,paid]=paymentGroups(row);
 assert.equal(outstanding.amount,'30');assert.equal(paid.amount,'70');
 assert.deepEqual(outstanding.details.map(d=>d.payment),['1']);
 assert.deepEqual(paid.details.map(d=>d.payment),['2']);
 assert.match(paid.description,/Excluded from outstanding commitments and not deducted again/);
 assert.equal(paymentGroups({...row,projected:'0',actual:'100',details:row.details.map(d=>({...d,status:'Actual'}))})[0].details.length,0);
});
class Node{
 constructor(tag){this.tag=tag;this.children=[];this.textContent='';}
 append(...children){this.children.push(...children);}
 setAttribute(){}
 get text(){return this.textContent+this.children.map(c=>c.text??c.textContent).join('');}
}
const doc={createElement:tag=>new Node(tag),createTextNode:text=>({text})};
test('collapsed sections identify paid versus outstanding and retain QuickBase links safely',()=>{
 const parent=new Node('td');appendPaymentGroups(doc,parent,row,v=>'$'+v);
 assert.equal(parent.children.length,2);
 assert.match(parent.children[0].text,/Outstanding: \$30/);
 assert.doesNotMatch(parent.children[0].text,/Fictional paid award/);
 assert.match(parent.children[1].text,/Paid: \$70/);
 assert.match(parent.children[1].text,/not deducted again/);
 assert.equal(parent.children[1].children[2].children[0].children[0].href,'https://mit.quickbase.com/db/bs2mgyyvx?a=dr&rid=2');
 assert.equal(parent.children[1].open,undefined);
});
