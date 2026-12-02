import {unzipSync,zipSync,strFromU8,strToU8} from 'fflate';
import {meetingTemplate} from './budget-meeting-template.mjs';
import {meetingModel,MEETING_COLUMNS,MONEY_COLUMNS} from '../public/budget-meeting-model.mjs';
const xml=v=>String(v??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const col=i=>String.fromCharCode(65+i);
const wrapped=(text,width)=>String(text||'').split('\n').reduce((n,line)=>n+Math.max(1,Math.ceil(line.length/width)),0);
export function exportBudgetMeeting(data){
 const model=meetingModel(data);if(model.totals.lines>1000)throw Error('Too many requests for one meeting workbook.');
 const zip=unzipSync(Buffer.from(meetingTemplate,'base64')),key='xl/worksheets/sheet1.xml';
 let sheet=strFromU8(zip[key]).replace(/(<\/?)x:/g,'$1').replace('xmlns:x=','xmlns=');
 const templates=new Map([...sheet.matchAll(/<row\b[^>]*r="(\d+)"[^>]*>[\s\S]*?<\/row>/g)].map(m=>[Number(m[1]),m[0]]));
 const style=(row,c)=>new RegExp('<c\\b(?=[^>]*\\br="'+c+row+'")[^>]*\\bs="(\\d+)"').exec(templates.get(row)||'')?.[1];
 const cell=(c,r,value,base=7,formula=null)=>{const s=style(base,c),attrs=`r="${c}${r}"${s?` s="${s}"`:''}`;if(formula)return `<c ${attrs}${value===null?' t="str"':''}><f>${xml(formula)}</f><v>${value===null?'':value}</v></c>`;if(value===null||value===undefined)return `<c ${attrs}/>`;if(typeof value==='number'){if(!Number.isFinite(value))throw Error('Invalid Excel amount');return `<c ${attrs}><v>${value}</v></c>`;}return `<c ${attrs} t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;};
 let rows=[1,2,3,4,5,6].map(r=>{if(r===2)return `<row r="2" ht="24" customHeight="1">${cell('A',2,data.cycle.toUpperCase()+': Meetings Roll-up',2)}</row>`;if(r===4)return `<row r="4" ht="20" customHeight="1">${cell('A',4,'Saved decisions exported '+new Date(data.generated_at).toLocaleString('en-US',{timeZone:'America/New_York'})+' Eastern',4)}</row>`;return templates.get(r)||'';}).join('');
 const subtotals=[],retainedRows=[],detailStart=new Map();let r=7,grossRow=null;
 for(const row of model.rows){
  if(row.kind==='request'&&(row.declined===0||row.requested===null||row.declined<row.requested))retainedRows.push(r);
  if(row.kind==='grandtotal')grossRow=r;
  if(row.kind==='request'&&!detailStart.has(row.unit_key))detailStart.set(row.unit_key,r);
  const base=row.kind==='nettotal'?9:row.kind==='subtotal'||row.kind==='grandtotal'?8:7;
  const height=row.kind==='request'?Math.max(38,13*Math.max(wrapped(row.description,48),wrapped(row.note_display,58))+10):30;
  rows+=`<row r="${r}" ht="${height}" customHeight="1">`+MEETING_COLUMNS.map(([field],i)=>{let formula=null;
   if(MONEY_COLUMNS.has(field)&&row.kind==='subtotal'){const range=`${col(i)}${detailStart.get(row.unit_key)}:${col(i)}${r-1}`;formula=`IF(COUNT(${range})=0,"",SUM(${range}))`;}
   if(MONEY_COLUMNS.has(field)&&row.kind==='grandtotal'&&subtotals.length){const refs=subtotals.map(n=>col(i)+n).join(',');formula=`IF(COUNT(${refs})=0,"",SUM(${refs}))`;}
   if(row.kind==='nettotal'&&MONEY_COLUMNS.has(field)&&Number.isFinite(row[field])){if(field==='requested')formula=`C${grossRow}-D${grossRow}`;else if(field!=='declined'&&retainedRows.length){const refs=retainedRows.map(n=>col(i)+n).join(',');formula=`IF(COUNT(${refs})=0,"",SUM(${refs}))`;}}
   return cell(col(i),r,row[field]??null,base,formula);
  }).join('')+'</row>';
  if(row.kind==='subtotal')subtotals.push(r);r++;
 }
 sheet=sheet.replace(/<sheetData>[\s\S]*?<\/sheetData>/,`<sheetData>${rows}</sheetData>`).replace(/<dimension\b[^>]*\/>/,'').replace('</sheetPr>','<pageSetUpPr fitToPage="1"/></sheetPr>');
 sheet=sheet.replace(/<mergeCells\b[^>]*>[\s\S]*?<\/mergeCells>/,'').replace('</sheetData>','</sheetData><mergeCells count="5">'+[1,2,3,4,5].map(r=>`<mergeCell ref="A${r}:J${r}"/>`).join('')+'</mergeCells>');
 sheet=sheet.replace(/<pageMargins\b[^>]*\/>/,'').replace(/<pageSetup\b[^>]*\/>/,'').replace('</worksheet>','<printOptions horizontalCentered="0"/><pageMargins left="0.25" right="0.25" top="0.35" bottom="0.35" header="0.15" footer="0.15"/><pageSetup paperSize="8" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>');
 zip[key]=strToU8(sheet);
 let workbook=strFromU8(zip['xl/workbook.xml']);const prefix=workbook.includes('<x:workbook')?'x:':'';
 workbook=workbook.replace(new RegExp('<'+prefix+'calcPr\\b[^>]*\\/>'),'');
 workbook=workbook.replace('</'+prefix+'workbook>',`<${prefix}calcPr calcId="191029" fullCalcOnLoad="1" forceFullCalc="1"/></${prefix}workbook>`);
 zip['xl/workbook.xml']=strToU8(workbook);return Buffer.from(zipSync(zip));
}
