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
