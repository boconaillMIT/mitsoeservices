import test from 'node:test';import assert from 'node:assert/strict';import {cycleDeclineSummary} from './src/budget-cycle-totals.mjs';import {rollUp,loadAskRows,createBudgetHqDataHandler} from './src/budget-hq.mjs';
const line=(requested,dean,provost,extra={})=>({requested,decision:'pending',request_funding:{dean,provost,scc:0,total:requested,assigned:dean+provost,unassigned:requested-dean-provost},...extra});
test('cycle counts source and HQ declines once and excludes fully declined lines without subtracting cleared funder amounts twice',()=>{
 const lines=[line(100,0,0,{qb_declined:100,decision:'decline'}),line(200,200,0,{qb_declined:200}),line(300,150,150)],d=cycleDeclineSummary(lines);assert.equal(d.amount,300);assert.equal(d.net_requested,300);assert.equal(d.net_request_funding.dean,150);assert.equal(d.net_request_funding.provost,150);assert.equal(d.net_request_funding.unassigned,0);assert.equal(d.net_lines,1);assert.equal(d.net_pending,1);assert.equal(rollUp(lines).declines.amount,300);
});
test('HQ-only declines work and partial source declines preserve net total without inventing funder allocations',()=>{
 const hq=cycleDeclineSummary([line(400,200,200,{decision:'decline'})]);assert.equal(hq.amount,400);assert.equal(hq.net_requested,0);assert.equal(hq.net_request_funding.dean,0);const partial=cycleDeclineSummary([line(400,200,200,{qb_declined:100})]);assert.equal(partial.net_requested,300);assert.equal(partial.net_request_funding.dean,null);assert.equal(partial.partial_or_unpriced,1);
});
test('decline summary preserves current entries and exposes excessive or unpriced declines for review',()=>{
 const lines=[line(100,100,0,{qb_declined:150})],before=structuredClone(lines),d=cycleDeclineSummary(lines);assert.deepEqual(lines,before);assert.equal(d.over_request,1);assert.equal(d.net_requested,-50);assert.equal(d.amount,150);assert.equal(cycleDeclineSummary([{requested:null,qb_declined:50,decision:'pending'}]).partial_or_unpriced,1);
});
test('cycle endpoint carries source declines from canonical requests even when the separate HQ decision is pending',async()=>{
 const fields={3:'Record ID#',6:'Department',7:'Original Request Description',10:'Request Amount',16:'Budget Fiscal Year',28:'Recurring (base) - DLC',29:'Non-recurring (non-base) - DLC',33:'SoE Non-recurring (non-base) - SoE',35:'Declined'},records={selected:Object.entries(fields).map(([id,label])=>({id:Number(id),label})),raw:[Object.fromEntries(Object.entries({3:1,6:'IDSS / TPP',7:'Fictional fellowship',10:200,16:'2028',28:0,29:200,33:200,35:200}).map(([id,value])=>[id,{value}]))]},asks=await loadAskRows(async()=>records),handler=createBudgetHqDataHandler({authorize:async()=>({user:{},role:'read',schoolAccess:true,features:{wallets:false}}),asks:async()=>asks,store:{configured:()=>true,cycleDecisions:async()=>({})}});const r=await handler({httpMethod:'GET',headers:{},queryStringParameters:{cycle:'fy28'}});assert.equal(r.statusCode,200);const d=JSON.parse(r.body);assert.equal(d.totals.declines.amount,200);assert.equal(d.totals.declines.net_requested,0);assert.equal(d.units.find(u=>u.key==='idss').declines.amount,200);
});

test('partial dollar and percentage support count as declines, pending gaps do not and source declines are deduplicated',()=>{
 const dollar=line(1500,1400,100,{decision:'support',supported:1400,qb_declined:100}),percent=line(1000,500,500,{decision:'support',support_pct:75}),pending=line(500,500,0,{supported:0});
 const result=cycleDeclineSummary([dollar,percent,pending]);assert.equal(result.amount,350);assert.equal(result.net_requested,2650);assert.equal(rollUp([dollar]).declines.amount,100);
});
