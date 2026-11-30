import {unzipSync,zipSync,strFromU8,strToU8} from 'fflate';
import {reportTemplate} from './budget-report-template.mjs';
import {reportWorkbookModel} from './budget-document-workbook.mjs';
const xml=v=>String(v??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const col=i=>String.fromCharCode(65+i);
const wrap=(s,w)=>String(s||'').split('\n').reduce((n,line)=>n+Math.max(1,Math.ceil(line.length/Math.max(w,1))),0);
export function exportBudgetDocuments(data,options={}){
 const reports=reportWorkbookModel(data,options),zip=unzipSync(Buffer.from(reportTemplate,'base64')),template=strFromU8(zip['xl/worksheets/sheet1.xml']).replace(/(<\/?)x:/g,'$1').replace('xmlns:x=','xmlns=');
 const templates=new Map([...template.matchAll(/<row\b[^>]*r="(\d+)"[^>]*>[\s\S]*?<\/row>/g)].map(m=>[Number(m[1]),m[0]]));
 const style=(r,c)=>new RegExp('<c\\b(?=[^>]*\\br="'+c+r+'")[^>]*\\bs="(\\d+)"').exec(templates.get(r)||'')?.[1];
 const styles={brand:style(1,'A'),title:style(2,'A'),meta:style(3,'A'),header:style(8,'A'),text:style(9,'A'),money:style(9,'B'),decimal:style(13,'B'),integer:style(14,'B'),group:style(10,'A'),subtotalText:style(11,'A'),subtotalMoney:style(11,'B'),subtotalDecimal:style(15,'B'),totalText:style(12,'A'),totalMoney:style(12,'B'),totalDecimal:style(16,'B')};
 if(Object.values(styles).some(s=>s===undefined))throw Error('Workbook styles are unavailable.');
 const cell=(i,r,value,kind,formula=null)=>{const attr=`r="${col(i)}${r}" s="${styles[kind]}"`;if(formula)return `<c ${attr}><f>${xml(formula)}</f><v>${value}</v></c>`;if(value===null||value===undefined)return `<c ${attr}/>`;if(typeof value==='number'){if(!Number.isFinite(value))throw Error('Invalid workbook amount.');return `<c ${attr}><v>${value}</v></c>`;}return `<c ${attr} t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;};
 const sheets=[],printNames=[];
 for(let index=0;index<reports.length;index++){
  const report=reports[index],n=report.columns.length,last=col(n-1),merges=[],width=report.columns.reduce((sum,c)=>sum+c.width,0),prefix='reportSheet'+(index+1);let body='';
  const row=(r,height,cells)=>`<row r="${r}" ht="${Math.min(409.5,height)}" customHeight="1">${cells}</row>`;
  const metadata=[['MIT School of Engineering',18,'brand'],[report.title,28,'title'],[report.basis,22,'meta'],[report.filters,22,'meta'],['Exported '+new Date(report.asOf).toLocaleString('en-US',{timeZone:'America/New_York'})+' Eastern',20,'meta'],['Source: '+report.sourceUrl,22,'meta'],[report.notes,report.notes?24:8,'meta']];
  for(let i=0;i<metadata.length;i++){const [text,min,kind]=metadata[i];body+=row(i+1,Math.max(min,wrap(text,width*.85)*12+4),cell(0,i+1,text,kind));if(n>1)merges.push(`A${i+1}:${last}${i+1}`);}
  const headers=report.columns.map(c=>c.label+(c.qualifier?'\n'+c.qualifier:'')),headerHeight=Math.max(68,...headers.map((s,i)=>wrap(s,report.columns[i].width*.9)*12+16));
  body+=row(8,headerHeight,headers.map((s,i)=>cell(i,8,s,'header')).join(''));
  let r=9,start=null;const detailRows=[],subtotalRows=[];
  const firstAmount=report.columns.findIndex(c=>c.totalable),mergeLabel=(r,group=false)=>{const end=group?n-1:firstAmount>0?firstAmount-1:0;if(end>0)merges.push(`A${r}:${col(end)}${r}`);return end;};
  for(const entry of report.rows){
   if(entry.kind==='group'){mergeLabel(r,true);body+=row(r,Math.max(26,wrap(entry.label,width*.85)*12+8),Array.from({length:n},(_,i)=>cell(i,r,i===0?entry.label:null,'group')).join(''));start=null;r++;continue;}
   const subtotal=entry.kind==='subtotal';if(!subtotal){if(start===null)start=r;detailRows.push(r);}else mergeLabel(r);
   let height=subtotal?28:30;
   const cells=report.columns.map((c,i)=>{const value=subtotal?(i===0?entry.label:c.totalable?entry[c.key]:null):entry[c.key]??null;let formula=null;
    if(subtotal&&c.totalable&&Number.isFinite(value)&&start!==null){const range=col(i)+start+':'+col(i)+(r-1);formula=`IF(COUNT(${range})=0,"",SUM(${range}))`;}
    const money=c.totalable,decimal=Number.isFinite(value)&&!Number.isInteger(value),kind=subtotal?(money?(decimal?'subtotalDecimal':'subtotalMoney'):'subtotalText'):money?(decimal?'decimal':'money'):c.numeric?'integer':'text';
    if(!subtotal&&!c.numeric)height=Math.max(height,wrap(value,c.width*.9)*12+10);return cell(i,r,value,kind,formula);
   }).join('');
   if(subtotal){const span=report.columns.slice(0,Math.max(firstAmount,1)).reduce((s,c)=>s+c.width,0);height=Math.max(height,wrap(entry.label,span*.85)*12+8);subtotalRows.push(r);start=null;}
   body+=row(r,height,cells);r++;
  }
  if(!report.rows.length){mergeLabel(r,true);body+=row(r,28,cell(0,r,'No matching requests for this report.','text'));r++;}
  mergeLabel(r);const references=subtotalRows.length?subtotalRows:detailRows;
  body+=row(r,30,report.columns.map((c,i)=>{const value=i===0?'Total':c.totalable?report.totals[c.key]:null;const refs=references.map(row=>col(i)+row).join(',');const formula=i>0&&c.totalable&&Number.isFinite(value)&&refs?`IF(COUNT(${refs})=0,"",SUM(${refs}))`:null;return cell(i,r,value,i===0||!c.totalable?'totalText':Number.isFinite(value)&&!Number.isInteger(value)?'totalDecimal':'totalMoney',formula);}).join(''));
  if(report.review.length){r++;mergeLabel(r,true);body+=row(r,28,cell(0,r,'Review flags — current entries preserved','group'));r++;for(const issue of report.review){const text=issue.unit+': '+issue.description+' — '+issue.message;mergeLabel(r,true);body+=row(r,Math.max(36,wrap(text,width*.85)*12+8),cell(0,r,text,'meta'));r++;}r--;}
  let sheet=template.replace(/<sheetData>[\s\S]*?<\/sheetData>/,`<sheetData>${body}</sheetData>`).replace(/<dimension\b[^>]*\/>/,'').replace(/<cols>[\s\S]*?<\/cols>/,`<cols>${report.columns.map((c,i)=>`<col min="${i+1}" max="${i+1}" width="${c.width}" customWidth="1"/>`).join('')}</cols>`).replace(/<mergeCells\b[^>]*>[\s\S]*?<\/mergeCells>/,'');
  sheet=sheet.replace('</sheetData>',`</sheetData><mergeCells count="${merges.length}">${merges.map(ref=>`<mergeCell ref="${ref}"/>`).join('')}</mergeCells>`).replace('</sheetPr>','<pageSetUpPr fitToPage="1"/></sheetPr>');
  sheet=sheet.replace(/<pageMargins\b[^>]*\/>/,'').replace(/<pageSetup\b[^>]*\/>/,'').replace('</worksheet>','<printOptions horizontalCentered="0"/><pageMargins left="0.25" right="0.25" top="0.35" bottom="0.35" header="0.15" footer="0.15"/><pageSetup paperSize="8" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>');
  zip[`xl/worksheets/sheet${index+1}.xml`]=strToU8(sheet);
  sheets.push(`<sheet name="${xml(report.name)}" sheetId="${index+1}" r:id="${prefix}"/>`);
  printNames.push(`<definedName name="_xlnm.Print_Titles" localSheetId="${index}">${xml("'"+report.name+"'!$1:$8")}</definedName>`,`<definedName name="_xlnm.Print_Area" localSheetId="${index}">${xml("'"+report.name+"'!$A$1:$"+last+'$'+r)}</definedName>`);
 }
 zip['xl/workbook.xml']=strToU8(`<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${sheets.join('')}</sheets><definedNames>${printNames.join('')}</definedNames><calcPr calcId="191029" fullCalcOnLoad="1" forceFullCalc="1"/></workbook>`);
 const rels=strFromU8(zip['xl/_rels/workbook.xml.rels']).replace(/<Relationship\b(?=[^>]*Type="[^"]*\/worksheet")[^>]*\/>/g,'').replace('</Relationships>',reports.map((_,i)=>`<Relationship Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="/xl/worksheets/sheet${i+1}.xml" Id="reportSheet${i+1}"/>`).join('')+'</Relationships>');
 zip['xl/_rels/workbook.xml.rels']=strToU8(rels);
 zip['[Content_Types].xml']=strToU8(strFromU8(zip['[Content_Types].xml']).replace(/<Override\b(?=[^>]*PartName="\/xl\/worksheets\/sheet\d+\.xml")[^>]*\/>/g,'').replace('</Types>',reports.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')+'</Types>'));
 return Buffer.from(zipSync(zip));
}
