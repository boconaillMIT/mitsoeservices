import test from 'node:test';
import assert from 'node:assert/strict';
import {currentMitFiscalYear,filterCommitments} from './public/commitments-processor-model.mjs';
test('MIT fiscal year changes at midnight July 1 in Cambridge, including users in other time zones',()=>{
 for(const [instant,expected] of [['2026-12-15T12:00:00Z',2027],['2027-06-30T23:59:59-04:00',2027],['2027-07-01T00:00:00-04:00',2028],['2027-07-01T02:00:00Z',2027],['2027-01-01T00:00:00Z',2027]])assert.equal(currentMitFiscalYear(new Date(instant)),expected,instant);
});
test('current payment year retains older multi-year commitments with current payments; all years remains available',()=>{
 const base={title:'Fictional support',recipient:'Fictional recipient',department:'Fictional unit',category:'',status:'Active',direction:'Outgoing',start_year:2024,total:100,paid:0,remaining:100};
 const rows=[{...base,id:'1',payments:[{year:2027,status:'Projected',amount:100,from:[],to:[]}]},{...base,id:'2',payments:[{year:2026,status:'Actual',amount:100,from:[],to:[]}]}];
 assert.deepEqual(filterCommitments(rows,{payment_year:currentMitFiscalYear(new Date('2026-12-15T12:00:00Z'))}).map(r=>r.id),['1']);
 assert.equal(filterCommitments(rows,{payment_year:''}).length,2);
});


test('paid selected-year payments are hidden without hiding unpaid later years or changing the commitment',()=>{
 const row={id:'1',title:'Fictional shared infrastructure',recipient:'Fictional person',department:'Fictional unit',category:'',status:'Active',direction:'Outgoing',start_year:2026,total:1000,paid:250,remaining:750,payments:[{year:2027,status:'Actual',amount:250,from:[],to:[]},{year:2027,status:'Cancelled',amount:0,from:[],to:[]},{year:2028,status:'Projected',amount:750,from:[],to:[]}]};const original=structuredClone(row);
 assert.equal(filterCommitments([row],{payment_year:2027,hide_paid_years:true}).length,0);
 assert.equal(filterCommitments([row],{payment_year:2028,hide_paid_years:true}).length,1);
 assert.equal(filterCommitments([row],{payment_year:2027,hide_paid_years:false}).length,1);
 assert.equal(filterCommitments([row],{payment_year:'',hide_paid_years:true}).length,1);
 assert.deepEqual(row,original);
});
test('partly paid years, unclear statuses and zero-dollar scheduled payments stay visible for review',()=>{
 const base={id:'1',title:'Fictional support',recipient:'Fictional person',department:'Fictional unit',category:'',status:'Active',direction:'Outgoing',total:100,paid:50,remaining:50};
 for(const [status,amount]of [['Projected',50],['Projected',0],['Needs review',50]]){const row={...base,payments:[{year:2027,status:'Actual',amount:50,from:[],to:[]},{year:2027,status,amount,from:[],to:[]}]};assert.equal(filterCommitments([row],{payment_year:2027,hide_paid_years:true}).length,1,status);}
});
