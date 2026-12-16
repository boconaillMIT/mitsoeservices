import test from 'node:test';
import assert from 'node:assert/strict';
import {currentMitFiscalYear,filterCommitments,remainingForYear,commitmentSummary,processorCsv} from './public/commitments-processor-model.mjs';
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


test('remaining, sorting, amount filters, summary and CSV use unpaid selected-year payments while source lifetime balances stay intact',()=>{
 const base={title:'Fictional staged commitment',recipient:'Example',department:'Fictional unit',category:'',status:'Active',direction:'Outgoing',start_year:2026,total:1000,paid:100,remaining:900};
 const row={...base,id:'1',payments:[{year:2027,status:'Actual',amount:100,from:[],to:[]},{year:2027,status:'Projected',amount:200,from:[],to:[]},{year:2028,status:'Projected',amount:700,from:[],to:[]}]};
 const other={...base,id:'2',remaining:300,payments:[{year:2027,status:'Projected',amount:300,from:[],to:[]}]};
 assert.equal(remainingForYear(row,2027),200);assert.equal(remainingForYear(row,2028),700);assert.equal(remainingForYear(row,''),900);assert.equal(row.remaining,900);
 const sorted=filterCommitments([row,other],{payment_year:2027},{key:'remaining',direction:'asc'});assert.deepEqual(sorted.map(r=>r.id),['1','2']);assert.equal(sorted[0].remaining_for_view,200);assert.equal(sorted[0].remaining,900);
 assert.deepEqual(filterCommitments([row,other],{payment_year:2027,amount_basis:'remaining',max:250}).map(r=>r.id),['1']);assert.equal(commitmentSummary(sorted,2027).remaining,500);assert.match(processorCsv([row],2027),/Remaining unpaid \(FY2027\)/);assert.match(processorCsv([row],2027),/"1000","100","200"/);
 for(const status of ['Actual','Cancelled','closed during cleanup'])assert.equal(remainingForYear({...row,payments:[{year:2027,status,amount:100}]},2027),0);
 assert.equal(remainingForYear({...row,payments:[{year:2027,status:'Projected',amount:null}]},2027),null);assert.equal(remainingForYear({...row,payments:[{year:2027,status:'Unclear',amount:100}]},2027),null);
});
