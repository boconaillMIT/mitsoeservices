import {comparisonAmount,balanceDelta} from './report-comparison.mjs';
export const reportColumns=[
 {label:'Cost object',value:r=>r.key},
 {label:'Account name / Category',value:r=>[r.name,r.category].filter(Boolean).join(' · ')},
 {label:'Balance at refresh',numeric:true,value:r=>r.balance},
 {label:'Prior-year balance',numeric:true,value:comparisonAmount},
 {label:'Balance delta',numeric:true,value:balanceDelta},
 {label:'FY27 commitments',numeric:true,value:r=>r.projected},
 {label:'FY27 estimate',numeric:true,value:r=>r.estimate},
 {label:'After projections',numeric:true,value:r=>r.after},
 {label:'Details / Review',value:r=>[...(r.issues||[]),...(r.details||[]).map(d=>`Payment ${d.payment} · ${d.commitment} · ${d.status} · ${d.amount}`)].join('; ')}
];
const present=v=>v!==null&&v!==undefined&&v!=='';
export function filterSortReport(rows,{filters={},sort=null}={}){
 const found=rows.filter(r=>reportColumns.every((c,i)=>{
  const f=filters[i];if(!f)return true;const v=c.value(r);
  if(!c.numeric)return String(v??'').toLocaleLowerCase().includes(String(f.text||'').trim().toLocaleLowerCase());
  const hasMin=present(f.min),hasMax=present(f.max);if(!hasMin&&!hasMax)return true;
  return present(v)&&Number.isFinite(Number(v))&&(!hasMin||Number(v)>=Number(f.min))&&(!hasMax||Number(v)<=Number(f.max));
 }));
 if(!sort||!reportColumns[sort.index])return found;
 const c=reportColumns[sort.index],direction=sort.direction==='desc'?-1:1;
 return found.sort((a,b)=>{const x=c.value(a),y=c.value(b);if(!present(x)||!present(y))return Number(!present(x))-Number(!present(y));return direction*(c.numeric?Number(x)-Number(y):String(x).localeCompare(String(y),undefined,{numeric:true,sensitivity:'base'}));});
}
export function installReportTable(table,onChange){
 const doc=table.ownerDocument,state={filters:{},sort:null},wrap=table.parentElement;
 wrap.classList.add('report-table-scroll');wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','Account results. Scroll for more accounts and columns.');
 const tools=doc.createElement('p'),clear=doc.createElement('button');tools.className='report-table-tools';
 tools.append('Click a heading to sort. Filter text or enter a minimum / maximum dollar amount. ');clear.type='button';clear.textContent='Clear column filters and sorting';tools.append(clear);wrap.before(tools);
 const headings=[...table.tHead.rows[0].cells];
 const updateSort=()=>headings.forEach((th,i)=>th.setAttribute('aria-sort',state.sort?.index===i?(state.sort.direction==='asc'?'ascending':'descending'):'none'));
 headings.forEach((th,i)=>{
  const c=reportColumns[i];if(!c)return;const button=doc.createElement('button');button.type='button';button.className='report-column-sort';button.textContent=th.textContent;button.title='Sort by '+c.label;th.replaceChildren(button);th.scope='col';
  button.addEventListener('click',()=>{state.sort={index:i,direction:state.sort?.index===i&&state.sort.direction==='asc'?'desc':'asc'};updateSort();onChange();});
  const controls=doc.createElement('div');controls.className='report-column-filters';
  for(const key of c.numeric?['min','max']:['text']){const input=doc.createElement('input');input.type=c.numeric?'number':'search';if(c.numeric)input.step='any';input.placeholder=key==='text'?'Filter…':key==='min'?'Min $':'Max $';input.setAttribute('aria-label',(key==='text'?'Filter ':key==='min'?'Minimum ':'Maximum ')+c.label);input.addEventListener('input',()=>{state.filters[i]??={};state.filters[i][key]=input.value;onChange();});controls.append(input);}
  th.append(controls);
 });
 // Size from the rendered rows instead of the viewport: wrapped account names
 // and payment summaries should not reduce the window to seven accounts.
 const sizeWindow=()=>{
  const rows=[...(table.tBodies[0]?.rows||[])];
  const header=table.tHead.getBoundingClientRect().height;if(!header)return;
  const body=rows.slice(0,12).reduce((height,row)=>height+row.getBoundingClientRect().height,0);
  const footer=rows.length<=12?(table.tFoot?.getBoundingClientRect().height||0):0;
  wrap.style.setProperty('--report-table-height',Math.ceil(header+body+footer+22)+'px');
 };
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(sizeWindow).observe(table);
 if(typeof MutationObserver!=='undefined')new MutationObserver(sizeWindow).observe(table,{childList:true,subtree:true});
 clear.addEventListener('click',()=>{state.filters={};state.sort=null;for(const input of table.tHead.querySelectorAll('input'))input.value='';updateSort();onChange();});updateSort();return state;
}
