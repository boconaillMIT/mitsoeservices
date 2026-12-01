import test from 'node:test';import assert from 'node:assert/strict';import {unzipSync,strFromU8} from 'fflate';
import {REPORTS,documentReportModel,reportDisplayRows} from './public/budget-document-model.mjs';
import {REPORT_SHEET_NAMES,reportWorkbookModel,validateReportExportOptions} from './src/budget-document-workbook.mjs';
import {exportBudgetDocuments} from './src/budget-document-export.mjs';
import {budgetDocumentSnapshot,DOCUMENT_FIELDS} from './src/budget-document-reports.mjs';
import {createBudgetHqDataHandler,loadAskRows,applyDecision,unitInfo} from './src/budget-hq.mjs';
const raw=(id,unit,amount,more={})=>Object.fromEntries(Object.entries({3:id,6:unit,7:'Fictional request '+id,8:'TAs',10:amount,16:'2028',28:0,29:amount,30:amount,38:'Teaching Support',41:'Fictional revised '+id,31:0,32:30,33:20,34:50,42:1,43:2,44:3,55:5,...more}).map(([k,value])=>[k,{value}]));
const records={selected:DOCUMENT_FIELDS.map(id=>({id,label:({3:'Record ID#',6:'Department',7:'Original Request Description',8:'Request Nimbus category',10:'Request Amount',16:'Budget Fiscal Year',28:'Recurring (base) - DLC',29:'Non-recurring (non-base) - DLC',41:'Revised Request Description'})[id]||'Field '+id})),raw:[raw('1','MechE',1000),raw('2','MechE',500.25),raw('3','EECS',2000,{8:'Staff',38:'Staffing'}),raw('4','BE',600,{8:'Other Support',38:'Other Financial Support'})]};
const decisions={meche:{'1':{decision:'support',decision_mode:'amounts',supported_amount:800,soe_amount:300,provost_amount:500,scc_amount:0}},eecs:{'3':{decision:'support',decision_mode:'amounts',supported_amount:1000,soe_amount:400,provost_amount:400,scc_amount:200}},be:{'4':{decision:'decline'}}};
export async function syntheticReportSnapshot(overrides={}){const asks=await loadAskRows(async()=>records);return budgetDocumentSnapshot({cycle:'fy28',year:2028,records,asks,decisions,applyDecision,unitInfo,generated_at:'2026-11-30T17:00:00Z',...overrides});}
const unzip=b=>Object.fromEntries(Object.entries(unzipSync(b)).map(([key,value])=>[key,strFromU8(value)]));
test('all sixteen Excel tabs match the dashboard sequence, original columns, rows and totals in both modes',async()=>{
 const data=await syntheticReportSnapshot();assert.equal(new Set(REPORT_SHEET_NAMES.map(n=>n.toLowerCase())).size,16);assert(REPORT_SHEET_NAMES.every(n=>n.length<=31&&!/[\\/?*\[\]:]/.test(n)));
 for(const basis of ['latest','source'])for(const [index,sheet] of reportWorkbookModel(data,{basis}).entries()){const model=documentReportModel(data,REPORTS[index].id,{basis});assert.equal(sheet.name,REPORT_SHEET_NAMES[index]);assert.deepEqual(sheet.columns.map(({width,...c})=>c),model.columns);assert.deepEqual(sheet.rows,reportDisplayRows(model));assert.deepEqual(sheet.totals,model.totals);}
 const sheets=reportWorkbookModel(data);assert.deepEqual(sheets[1].rows,sheets[8].rows);assert.deepEqual(sheets[1].totals,sheets[8].totals);
});
test('Excel filters precede all report totals, selected sort is retained and invalid options are rejected',async()=>{
 const data=await syntheticReportSnapshot(),input={basis:'latest',filter_unit:'meche',decision:'support',search:'revised',sort_report:'34',sort_key:'30',sort_direction:'desc'},valid=validateReportExportOptions(data,input);assert(!valid.error);
 const reports=reportWorkbookModel(data,valid.value);assert.equal(reports[3].totals['30'],1000);assert.equal(reports[3].rows.filter(r=>r.kind==='data').length,1);
 for(const bad of [{basis:'bad'},{filter_unit:'other'},{search:'a'.repeat(201)},{decision:'bad'},{sort_report:'bad'},{sort_report:'34',sort_key:'bad'},{sort_key:'30'},{sort_direction:'bad'}])assert(validateReportExportOptions(data,bad).error);
});
test('Excel is a valid sixteen-sheet package with typed amounts, literal descriptions, cached reconciled subtotals and no doubled totals',async()=>{
 const data=await syntheticReportSnapshot();data.lines[0].description='=HYPERLINK("https://example.test") & <literal>';const archive=unzip(exportBudgetDocuments(data,{basis:'latest'}));
 assert.equal(Object.keys(archive).filter(k=>/^xl\/worksheets\/sheet\d+\.xml$/.test(k)).length,16);assert.equal([...archive['xl/workbook.xml'].matchAll(/<sheet name=/g)].length,16);
 assert.deepEqual([...archive['xl/workbook.xml'].matchAll(/<sheet name="([^"]+)"/g)].map(m=>m[1]),REPORT_SHEET_NAMES);
 const table=archive['xl/worksheets/sheet4.xml'];assert.match(table,/t="inlineStr"><is><t[^>]*>=HYPERLINK/);assert.match(table,/&amp; &lt;literal&gt;/);assert.match(table,/<v>500\.25<\/v>/);assert.match(table,/<f>IF\(COUNT\(E/);assert.match(table,/<v>4100\.25<\/v>/);assert.doesNotMatch(table,/<f>[^<]*HYPERLINK/);
 for(let i=1;i<=16;i++){const xml=archive['xl/worksheets/sheet'+i+'.xml'];assert.match(xml,/<sheetData>/);assert.match(xml,/fitToWidth="1"/);assert.doesNotMatch(xml,/Example label|NaN|Infinity|undefined/);}
 assert.match(archive['xl/_rels/workbook.xml.rels'],/Id="reportSheet16"/);assert.match(archive['[Content_Types].xml'],/sheet16.xml/);
});
test('unresolved funding remains blank in Excel and never acquires a fabricated split or zero',async()=>{
 const data=await syntheticReportSnapshot();data.lines[0].recurring=500;data.lines[0].onetime=500;const model=reportWorkbookModel(data,{basis:'latest'})[4];assert.equal(model.totals['32'],null);
 const xml=unzip(exportBudgetDocuments(data,{basis:'latest'}))['xl/worksheets/sheet5.xml'];assert.match(xml,/mixed requests need a Provost/);const final=[...xml.matchAll(/<row\b[^>]*>[\s\S]*?<\/row>/g)].find(m=>/>Total<\/t>/.test(m[0]))[0];assert.match(final,/<c r="D\d+" s="\d+"\/>/);
});
test('revision identifies figures rather than the export clock and changes when financial data changes',async()=>{
 const first=await syntheticReportSnapshot(),later=await syntheticReportSnapshot({generated_at:'2026-12-01T17:00:00Z'});assert.equal(first.revision,later.revision);assert.match(first.revision,/^[a-f0-9]{64}$/);
 const changed=structuredClone(records);changed.raw[0][29].value=1100;changed.raw[0][30].value=1100;const asks=await loadAskRows(async()=>changed);assert.notEqual(first.revision,(await syntheticReportSnapshot({records:changed,asks})).revision);
});
const auth={user:{},kerberos:'example',role:'read',schoolAccess:true,navigation:{}},event=(q={})=>({httpMethod:'GET',headers:{},queryStringParameters:{cycle:'fy28',view:'document-reports',...q}});
test('Excel endpoint requires a matching loaded snapshot, validates filters and returns a no-store binary workbook',async()=>{
 const handler=createBudgetHqDataHandler({authorize:async()=>auth,reportData:async()=>records,store:{configured:()=>true,cycleDecisions:async()=>decisions}}),snapshot=JSON.parse((await handler(event())).body);
 for(const revision of ['', 'a'.repeat(64)])assert.equal((await handler(event({format:'xlsx',revision}))).statusCode,409);
 assert.equal((await handler(event({format:'xlsx',revision:snapshot.revision,filter_unit:'bad'}))).statusCode,400);
 const reply=await handler(event({format:'xlsx',revision:snapshot.revision}));assert.equal(reply.statusCode,200);assert(Buffer.isBuffer(reply.body));assert.match(reply.headers['Content-Type'],/spreadsheetml/);assert.match(reply.headers['Cache-Control'],/no-store/);assert.match(reply.headers['Content-Disposition'],/fy28-budget-reports/i);assert.equal(Object.keys(unzip(reply.body)).filter(k=>/^xl\/worksheets\/sheet\d+\.xml$/.test(k)).length,16);
});
test('Excel download cannot bypass sign-in or department-only scope by guessing filters',async()=>{
 let reads=0;const common={reportData:async()=>{reads++;return records;},store:{configured:()=>true}};
 const signedOut=createBudgetHqDataHandler({...common,authorize:async()=>({statusCode:401})});assert.equal((await signedOut(event({format:'xlsx'}))).statusCode,401);
 const scoped=createBudgetHqDataHandler({...common,authorize:async(e,o)=>o.scope==='school'?{statusCode:403}:{user:{},kerberos:'limited',policy:{data:{grants:[{username:'limited',scope:'budget:meche',role:'read'}]}}}});
 assert.equal((await scoped(event({format:'xlsx',filter_unit:'meche'}))).statusCode,403);assert.equal(reads,0);
});
