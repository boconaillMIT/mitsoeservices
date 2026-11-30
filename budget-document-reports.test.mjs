import test from 'node:test';import fs from 'node:fs';import assert from 'node:assert/strict';
import {REPORTS,REPORT_SECTIONS,documentReportModel,sortedReportRows,documentReportCsv,reportDisplayRows,provostClassification} from './public/budget-document-model.mjs';
import {loadBudgetDocumentRecords,budgetDocumentSnapshot,historicalReportPatterns,DOCUMENT_FIELDS} from './src/budget-document-reports.mjs';
import {createBudgetHqDataHandler,loadAskRows,applyDecision,unitInfo} from './src/budget-hq.mjs';
import {createBudgetHqPageHandler} from './src/budget-hq-pages.mjs';
const metadata=DOCUMENT_FIELDS.map(id=>({id,label:({3:'Record ID#',6:'Department',7:'Original Request Description',8:'Request Nimbus category',10:'Request Amount',16:'Budget Fiscal Year',28:'Recurring (base) - DLC',29:'Non-recurring (non-base) - DLC',31:'Provost Recurring (base) - SoE',32:'Provost Non-recurring (non-base) - SoE',33:'SoE Non-recurring (non-base) - SoE',41:'Revised Request Description',46:'SCC Non-recurring (non-base) - SoE request',65:'Workbook Source JSON'})[id]||'Field '+id}));
const raw=(id,unit,amount,category,type,source={})=>Object.fromEntries(Object.entries({3:id,6:unit,7:'Fictional request '+id,8:type,10:amount,16:'2028',28:0,29:amount,30:amount,38:category,...source}).map(([k,value])=>[k,{value}]));
const records={selected:metadata,raw:[raw('1','MechE',1000,'Teaching Support','TAs',{31:50,32:150,33:100,34:300,35:20,41:'Revised fictional TA',42:1,43:2,44:3,65:JSON.stringify({schema:1,sources:[],secret:'DO NOT EXPOSE'})}),raw('2','EECS',2000,'Staffing','Staff',{31:0,32:400,33:0,49:'A',50:2,39:'Administrator'}),raw('3','BE',500,'','Other Support'),raw('4','BE',600,'Other Financial Support','Other Support',{31:null,32:null,33:0,40:'Example other purpose'})]};
const decisions={meche:{'1':{decision:'support',decision_mode:'amounts',supported_amount:800,soe_amount:300,provost_amount:500,scc_amount:0,support_pct:80,soe_pct:37.5}},eecs:{'2':{decision:'support',support_pct:50,soe_pct:40,scc_pct:20}},be:{'4':{decision:'decline'}}};
async function fixture(){const asks=await loadAskRows(async()=>records);return budgetDocumentSnapshot({cycle:'fy28',year:2028,records,asks,decisions,applyDecision,unitInfo,generated_at:'2026-11-30T17:00:00Z'});}
test('QuickBase dashboard sections, report shortcuts and ordering match the source',()=>{assert.deepEqual(REPORT_SECTIONS.map(s=>s.label),['Budget Preparation','For the SoE Budget Document','Nimbus submission - Budget Office']);assert.deepEqual(REPORTS.map(r=>r.id),['14','prep-54','31','34','35','27','28','29','54','22','23','56','55','26','58','61']);});
test('latest report funding matches HQ decision mathematics, not source endorsements or historical approvals',async()=>{
 const data=await fixture(),m=documentReportModel(data);assert.equal(m.summary.requested,4100);assert.equal(m.summary.soe,700);assert.equal(m.summary.provost,900);assert.equal(m.summary.scc,200);assert.equal(m.summary.supported,1800);assert.equal(m.summary.pending,1);assert.equal(m.rows[0]['35'],600);assert.equal(m.totals['33'],700);assert.equal(m.totals['31'],0);assert.equal(m.totals['32'],900);
 const source=documentReportModel(data,'31',{basis:'source'});assert.equal(source.rows[0]['-100'],700);assert.equal(source.rows[0]['-1'],4100);assert.equal(source.rows[0]['35'],20);assert.doesNotMatch(JSON.stringify(data),/DO NOT EXPOSE/);
 const approved=documentReportModel(data,'58',{basis:'source'});assert.equal(approved.totals['44'],3);assert.equal(documentReportModel(data,'58').totals['44'],700);
});
test('category, funder and source nonblank filters match saved report definitions; uncategorized asks remain visible',async()=>{
 const data=await fixture();assert.equal(documentReportModel(data,'27').rows[0]['-1'],800);assert.equal(documentReportModel(data,'28').totals['-1'],800);assert.equal(documentReportModel(data,'28').omittedScc,200);assert.equal(documentReportModel(data,'29').rows.length,0);assert.equal(documentReportModel(data,'29',{basis:'source'}).rows.length,0);
 assert.equal(documentReportModel(data,'55',{basis:'source'}).rows[0]['33'],100);assert.equal(documentReportModel(data,'23').rows[0]['32'],500);assert.equal(documentReportModel(data,'23').columns.some(c=>c.key==='soe'),false);
 assert.equal(documentReportModel(data,'27').uncategorized[0].record_id,'3');assert.equal(documentReportModel(data,'26').totals['29'],4100);assert.equal(documentReportModel(data,'34').rows.length,4);
});
test('ranked Provost requests sort by School priority with unranked requests retained, not assigned fabricated ranks',async()=>{
 const data=await fixture(),m=documentReportModel(data,'54');assert.equal(m.rows.length,2);assert.equal(m.rows[0].record_id,'2');assert.equal(m.rows[1]['50'],null);assert.equal(m.unranked.length,1);const sorted=sortedReportRows(m,'32','desc');assert.equal(sorted[0]['32'],500);
});
test('unit, search and decision filters apply before grouping and totals; CSV escapes formulas and includes the selected basis',async()=>{
 const data=await fixture();for(const options of [{unit:'meche'},{search:'Revised fictional'},{decision:'support',unit:'meche'}])assert.equal(documentReportModel(data,'26',options).totals['29'],1000);
 const m=documentReportModel(data,'35');m.rows[0]['41']='=HYPERLINK("https://example.test")';const csv=documentReportCsv(m);assert.match(csv,/Latest HQ meeting recommendations/);assert.match(csv,/'=HYPERLINK/);assert.match(documentReportCsv(documentReportModel(data,'35',{basis:'source'})),/Original QuickBase report fields/);assert.equal(data.lines.length,4);assert.throws(()=>documentReportModel(data,'999'));
});
test('metadata loader validates every page and refuses partial, duplicated or changing results',async()=>{
 const calls=[];const transport={rest:async(path,opt)=>{calls.push({path,opt});return path.startsWith('fields')?metadata:{data:records.raw,metadata:{totalRecords:4}};}};assert.equal((await loadBudgetDocumentRecords(2028,{transport})).raw.length,4);assert.equal(calls[1].opt.body.where,"{16.EX.'2028'}");assert.equal(calls[1].opt.body.options.top,500);
 for(const data of [{data:[records.raw[0],records.raw[0]],metadata:{totalRecords:2}},{data:[],metadata:{totalRecords:4}}])await assert.rejects(loadBudgetDocumentRecords(2028,{transport:{rest:async(path)=>path.startsWith('fields')?metadata:data}}));
 await assert.rejects(loadBudgetDocumentRecords(2028,{transport:{rest:async()=>metadata.slice(1)}}));
});
const auth={user:{},kerberos:'example',role:'read',schoolAccess:true,navigation:{}},event=(extra={})=>({httpMethod:'GET',headers:{},queryStringParameters:{cycle:'fy28',view:'document-reports',...extra}});
test('read-only school-wide report endpoint uses one request snapshot and shared decisions; it fails closed',async()=>{
 let reads=0;const handler=createBudgetHqDataHandler({authorize:async()=>auth,reportData:async()=>{reads++;return records;},asks:async()=>{throw Error('Should not load a second request snapshot');},store:{configured:()=>true,cycleDecisions:async()=>decisions}});
 const r=await handler(event());assert.equal(r.statusCode,200);assert.equal(reads,1);assert.equal(JSON.parse(r.body).lines.length,4);assert.match(r.headers['Cache-Control'],/no-store/);assert.equal((await handler(event({unit:'meche'}))).statusCode,400);
 const failure=createBudgetHqDataHandler({authorize:async()=>auth,reportData:async()=>records,store:{configured:()=>true,cycleDecisions:async()=>{throw Error('Unavailable');}}});assert.equal((await failure(event())).statusCode,503);
});
test('department grants cannot open or fetch all-school reports, including guessed filtered links',async()=>{
 let reads=0;const authorize=async(e,o)=>o.scope==='school'?{statusCode:403}:{user:{},kerberos:'limited',policy:{data:{grants:[{username:'limited',scope:'budget:meche',role:'read'}]}}};
 const handler=createBudgetHqDataHandler({authorize,reportData:async()=>{reads++;return records;},store:{configured:()=>true}});
 assert.equal((await handler(event())).statusCode,403);assert.equal((await handler(event({unit:'meche'}))).statusCode,403);assert.equal(reads,0);
 const pages=createBudgetHqPageHandler(authorize);assert.equal((await pages({httpMethod:'GET',path:'/soe-hq/budget/fy28/documents'})).statusCode,403);
 const page=await createBudgetHqPageHandler(async()=>auth)({httpMethod:'GET',path:'/soe-hq/budget/fy28/documents'});assert.equal(page.statusCode,200);assert.match(page.body,/budget-document-reports.js/);assert.doesNotMatch(page.body,/src="\/budget-hq.js"/);
});

test('prior-year patterns fill only blank current categories, preserve explicit overrides and keep source comparison exact',async()=>{
 const history=[raw('11','MechE',100,'Teaching Support','TAs',{53:'Other units'}),raw('12','EECS',100,'Staffing','Staff',{53:'EECS'}),raw('13','BE',100,'Teaching Support','M&S/Equipment'),raw('14','BE',100,'Other Financial Support','M&S/Equipment')];
 const patterns=historicalReportPatterns(history);assert.equal(patterns.categories.TAs,'Teaching Support');assert.equal(patterns.categories['M&S/Equipment'],undefined);assert.equal(patterns.groups.EECS,'EECS');
 const r={...records,history,raw:[raw('1','MechE',100,'','TAs'),raw('2','EECS',100,'Other Financial Support','Staff')]},asks=await loadAskRows(async()=>r),d=budgetDocumentSnapshot({cycle:'fy28',year:2028,records:r,asks,decisions:{},applyDecision,unitInfo,unitKeyFor:u=>u.toLowerCase()});
 assert.equal(d.lines[0].document_category,'Teaching Support');assert.equal(d.lines[0].category_inherited,true);assert.equal(d.lines[1].document_category,'Other Financial Support');assert.equal(d.lines[1].category_inherited,false);assert.equal(d.lines[1].rank_group,'EECS');assert.equal(d.lines[1].rank,null);
 assert.equal(documentReportModel(d,'27').rows.length,1);assert.equal(documentReportModel(d,'27',{basis:'source'}).rows.length,0);assert.equal(documentReportModel(d,'27',{basis:'source'}).uncategorized.length,1);
});

test('preparation review exposes every ask, requested base/non-base and current decisions; source mode retains the original request and source ordering',async()=>{
 const d=await fixture(),m=documentReportModel(d,'14');assert.equal(m.rows.length,4);assert(m.columns.some(c=>c.key==='28'));assert(m.columns.some(c=>c.key==='29'));assert(m.columns.some(c=>c.key==='8'));assert.equal(m.totals['33'],700);assert.equal(m.totals['32'],900);assert.equal(m.summary.scc,200);assert.equal(m.totals['35'],600);
 d.lines.find(l=>l.record_id==='3').source[9]='Z';d.lines.find(l=>l.record_id==='4').source[9]='A';
 const source=documentReportModel(d,'14',{basis:'source'});assert.equal(source.rows[0].record_id,'4');assert(source.columns.some(c=>c.key==='7'));assert.equal(source.rows.find(l=>l.record_id==='1')[7],'Fictional request 1');assert.equal(source.totals['33'],100);
});
test('both rank report shortcuts use the same filters, ranking and latest funding values',async()=>{
 const d=await fixture(),prep=documentReportModel(d,'prep-54'),table=documentReportModel(d,'54');assert.deepEqual(prep.rows,table.rows);assert.deepEqual(prep.columns,table.columns);assert.deepEqual(prep.totals,table.totals);assert.equal(prep.report.sourceId,'54');assert.deepEqual(documentReportModel(d,'prep-54',{basis:'source'}).rows,documentReportModel(d,'54',{basis:'source'}).rows);
});
test('Budget Office view keeps current recommendations separate from recorded approvals and Dean TBA SWEB',async()=>{
 const d=await fixture();d.lines[0].source[55]=99;const source=documentReportModel(d,'61',{basis:'source'});assert.deepEqual(source.columns.map(c=>c.key),['6','55','42','43','44']);assert.equal(source.totals['55'],99);assert.equal(source.totals['42'],1);assert.equal(source.totals['43'],2);assert.equal(source.totals['44'],3);
 const latest=documentReportModel(d,'61');assert.equal(latest.totals['44'],700);assert.equal(latest.totals['43'],900);assert.equal(latest.summary.scc,200);assert.equal(latest.columns.some(c=>c.key==='55'),true);assert.equal(latest.summary.pending,1);assert.equal(documentReportModel(d,'61',{unit:'meche'}).totals['44'],300);
});

test('all report column IDs, full labels and order match the independent QuickBase contract in both figure modes',async()=>{
 const contracts=JSON.parse(fs.readFileSync(new URL('./fixtures/budget-report-columns.json',import.meta.url))),data=await fixture();
 for(const report of REPORTS){const contract=contracts.find(c=>c.id===(report.sourceId||report.id));assert(contract);for(const basis of ['latest','source']){const m=documentReportModel(data,report.id,{basis});assert.deepEqual(m.columns.map(c=>['staff','other'].includes(c.key)?-100:Number(c.key)),contract.fields,report.id+' '+basis+' fields');assert.deepEqual(m.columns.map(c=>c.label),contract.labels,report.id+' '+basis+' labels');}}
});
test('Table 1 restores the exact five headings and Department grouping, with reconciled subtotals and CSV',async()=>{
 const m=documentReportModel(await fixture(),'34');assert.deepEqual(m.columns.map(c=>c.label),['Department','Revised Request Description','Recurring (base) - DLC','Non-recurring (non-base) - DLC','Total GIB $ Request - DLC formula']);
 const rows=reportDisplayRows(m),subtotals=rows.filter(r=>r.kind==='subtotal');assert.equal(subtotals.length,3);assert.equal(subtotals.reduce((n,r)=>n+r['30'],0),4100);assert.equal(m.totals['30'],4100);assert.equal(rows.filter(r=>r.kind==='data').length,4);assert.match(documentReportCsv(m),/Department: MechE subtotal/);
});
test('rank report grouping stays out of its column set; source and current tables retain all fourteen original fields',async()=>{
 const d=await fixture();for(const basis of ['source','latest']){const m=documentReportModel(d,'54',{basis});assert.equal(m.columns.length,14);assert.deepEqual(m.groupColumns.map(c=>c.key),['21','53']);assert.equal(m.columns.some(c=>['21','53'].includes(c.key)),false);assert.equal(m.columns[0].label,'Budget Fiscal Year');assert.equal(m.columns[1].label,'SoE Priority Rank');}
});
test('base-only and non-base-only Provost support populate the matching legacy columns without inventing a mixed split',async()=>{
 const d=await fixture(),l=d.lines.find(l=>l.record_id==='1');assert.deepEqual(provostClassification(l),{base:0,nonbase:500,unallocated:0});l.recurring=1000;l.onetime=0;assert.deepEqual(provostClassification(l),{base:500,nonbase:0,unallocated:0});
 l.recurring=500;l.onetime=500;const mixed=documentReportModel(d,'31');assert.equal(mixed.unallocated.length,1);assert.equal(mixed.totals['31'],null);assert.equal(mixed.totals['32'],null);assert.equal(mixed.totals['-100'],1800);assert.equal(mixed.summary.provost,900);
});
test('pending decisions stay blank and current approvals-labelled columns have explicit HQ qualifiers; partial support is not a final rejection',async()=>{
 const d=await fixture(),m=documentReportModel(d,'61'),pending=m.rows.find(r=>r['6']==='BE');assert.equal(pending['55'],null);assert(m.columns.filter(c=>['42','43','44'].includes(c.key)).every(c=>c.qualifier==='HQ recommendation'));assert.equal(m.columns.find(c=>c.key==='55').qualifier,'QuickBase reference');
 const review=documentReportModel(d,'14');assert.equal(review.rows.find(r=>r.record_id==='1')['35'],0);assert.equal(review.rows.find(r=>r.record_id==='3')['33'],null);assert.equal(review.rows.find(r=>r.record_id==='4')['35'],600);
});
