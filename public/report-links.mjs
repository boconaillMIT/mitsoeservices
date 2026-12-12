import {applyExpectedIncome} from './report-expected-income.mjs';
const tables={account:'br2xvsvpw',payment:'bs2mgyyvx'};
export async function loadReportAccountLinks(result,fetcher=fetch){
 const response=await fetcher('/.netlify/functions/report-account-links',{cache:'no-store',credentials:'same-origin'});if(!response.ok)throw Error('Account links unavailable');const data=await response.json();
 if(data.fy&&data.fy!=='FY'+result.period.slice(0,4))throw Error('The report fiscal year changed. Reload the page.');
 const values=new Map((data.accounts||[]).map(r=>[r.key,r]));for(const row of result.rows){const value=values.get(row.key);row.account_record_id=value?.recordId||null;row.account_guidance=value?.guidance||null;row.funding=value?.funding||null;applyExpectedIncome(row,value?.expected_income);}result.can_write_account_notes=data.can_write_account_notes===true;result.funding_as_of=data.funding_as_of;result.can_edit_expected_income=data.can_edit_expected_income===true;result.expected_income_fy=data.fy||'FY'+result.period.slice(0,4);
}
export async function publishReportFunding(result,fetcher=fetch){
 if(result.funding_method!=='net-new-funding-v1'||!result.funding_as_of)return false;
 const payload={period:result.period,as_of:result.funding_as_of,method:result.funding_method,accounts:result.rows.filter(r=>r.funding).map(r=>({key:r.key,funding:r.funding}))};
 const r=await fetcher('/.netlify/functions/report-account-links',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});if(!r.ok)throw Error('The account report was published, but income could not be updated. Refresh again.');return true;
}
export function reportFundingCell(doc,row,money){const td=doc.createElement('td');td.append(doc.createTextNode(row.funding?money(row.funding.total):'Unavailable'));if(row.funding){const details=doc.createElement('details'),summary=doc.createElement('summary');summary.textContent='Breakdown';details.append(summary);for(const [name,key]of [['Revenue','revenue'],['Net transfers','transfers'],['Budget allocations, excluding carryforward','budget']]){const line=doc.createElement('p');line.textContent=name+': '+money(row.funding[key]);details.append(line);}td.append(details);}return td;}
export function quickbaseRecordUrl(kind,id){
 const rid=String(id??'');return tables[kind]&&/^[1-9]\d*$/.test(rid)?`https://mit.quickbase.com/db/${tables[kind]}?a=dr&rid=${rid}`:null;
}
export function reportRecordLink(doc,kind,id,label){
 const url=quickbaseRecordUrl(kind,id),node=doc.createElement(url?'a':'span');node.textContent=label;
 if(url){node.href=url;node.target='_blank';node.rel='noopener noreferrer';node.title='Open '+(kind==='account'?'cost object':'payment')+' record in QuickBase';}return node;
}
