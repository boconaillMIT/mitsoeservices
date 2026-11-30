import {budgetReportReview} from '../public/budget-report-review.mjs';
import {REPORTS,documentReportModel,reportDisplayRows,sortedReportRows} from '../public/budget-document-model.mjs';
export const REPORT_SHEET_NAMES=['Prep Review Decisions','Prep Provost Rank','Requests Endorsed Summary','Table 1 DLC Requests','Table 2 Funding Proposal','Table 3-I Teaching','Table 3-II Staffing','Table 3-III Other','Table 4 Rank Order','Table 5-I Provost by Unit','Table 5-II Provost Totals','Table 5-III SoE by Unit','Table 5-IV SoE Totals','D2 Master List','D2 Requests Decisions','Budget Office Nimbus'];
export function validateReportExportOptions(data,input={}){
 const {basis='source',filter_unit='',search='',decision='',sort_report='',sort_key='',sort_direction='asc'}=input;
 if(!['latest','source'].includes(basis))return {error:'Choose current decisions or the original QuickBase comparison.'};
 if(typeof search!=='string'||search.length>200)return {error:'Search must be 200 characters or fewer.'};
 if(typeof filter_unit!=='string'||filter_unit&&!data.lines.some(l=>l.unit_key===filter_unit))return {error:'Choose a unit listed on the report page.'};
 if(!['','pending','support','decline'].includes(decision))return {error:'Choose a valid decision filter.'};
 if(!['asc','desc'].includes(sort_direction))return {error:'Choose ascending or descending sorting.'};
 if(sort_report&&!REPORTS.some(r=>r.id===sort_report)||sort_key&&!sort_report)return {error:'Choose a valid report to sort.'};
 const options={basis,unit:filter_unit,search,decision};
 if(sort_key&&!documentReportModel(data,sort_report,options).columns.some(c=>c.key===sort_key))return {error:'Choose a column in the selected report.'};
 return {value:{...options,sort_report,sort_key,sort_direction}};
}
const width=c=>['7','41','staff','other'].includes(c.key)?52:c.key==='6'?24:c.key==='8'?25:['16','49','50'].includes(c.key)?14:22;
export function reportWorkbookModel(data,options={}){
 options={basis:'source',...options};
 if(data.lines.length>1000)throw Error('Too many requests for one report workbook.');
 const section={preparation:'Budget Preparation',document:'For the SoE Budget Document',nimbus:'Nimbus submission - Budget Office'};
 return REPORTS.map((report,index)=>{
  const model=documentReportModel(data,report.id,options),rows=options.sort_report===report.id&&options.sort_key?sortedReportRows(model,options.sort_key,options.sort_direction):model.rows;
  const display=reportDisplayRows(model,rows),unit=options.unit?data.lines.find(l=>l.unit_key===options.unit)?.unit_label: 'All units';
  const notes=[],review=budgetReportReview(model.matching);
  if(options.basis!=='source')notes.push('HQ recommendation cells are current meeting recommendations, including legacy Approved columns.');
  if(model.unallocated.length)notes.push(model.unallocated.length+' mixed requests need a Provost base/non-base split; affected cells and totals are blank.');
  if(model.omittedScc>0&&report.id!=='34')notes.push('SCC funding is outside the original column set of this report.');
  if(model.uncategorized.length)notes.push(model.uncategorized.length+' uncategorized requests are outside this category-specific report.');
  if(model.unranked.length)notes.push(model.unranked.length+' Provost recommendations have no School rank.');
  const inherited=options.basis!=='source'&&report.category?model.matching.filter(l=>l.category_inherited).length:0;
  if(inherited)notes.push(inherited+' request categories follow the FY'+String(data.classification_year).slice(-2)+' grouping.');
  if(report.office)notes.push('Dean TBA SWEB is a separate QuickBase reference.');
  return {name:REPORT_SHEET_NAMES[index],reportId:report.id,title:data.cycle.toUpperCase()+': '+report.label,section:section[report.section||'document'],basis:options.basis==='source'?'Current QuickBase report fields':'Latest HQ recommendations, not final funding approvals',filters:'Unit: '+unit+'. Decisions: '+(options.decision||'All')+'.'+(options.search?' Search: '+options.search+'.':''),asOf:data.generated_at,sourceUrl:'https://mit.quickbase.com/db/br8dehttq?a=q&qid='+(report.sourceId||report.id),notes:notes.join(' '),review,columns:model.columns.map(c=>({...c,width:width(c)})),rows:display,totals:model.totals};
 });
}
