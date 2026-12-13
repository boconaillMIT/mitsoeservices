import {comparisonAmount,balanceDelta} from './report-comparison.mjs';
export const reportColumns=[
 {label:'Cost object',value:r=>r.key},
 {label:'Account name / Category',value:r=>[r.name,r.category].filter(Boolean).join(' · ')},
 {label:'Balance at refresh',numeric:true,value:r=>r.balance},
 {label:'FY27 income / funding (net)',numeric:true,value:r=>r.funding?.total??null},
 {label:'Expected additional income',numeric:true,value:r=>r.expected_income??null},
 {label:'Prior-year balance',numeric:true,comparison:true,value:comparisonAmount},
 {label:'Balance delta',numeric:true,comparison:true,value:balanceDelta},
 {label:'FY27 outstanding commitments',numeric:true,value:r=>r.projected},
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
 const help=doc.createElement('span');help.className='report-table-help';help.textContent='Sort and filter directly in each column below.';tools.append(help);clear.type='button';clear.textContent='Clear filters & sorting';tools.append(clear);wrap.before(tools);
 const expand=doc.createElement('button');expand.type='button';expand.textContent='Show prior-year comparison';expand.setAttribute('aria-expanded','false');tools.prepend(expand);wrap.classList.add('report-comparison-collapsed');
 const applyComparison=()=>{
  const collapsed=wrap.classList.contains('report-comparison-collapsed');
  for(const row of table.rows){let column=0;for(const cell of row.cells){cell.classList.toggle('report-comparison-cell',reportColumns[column]?.comparison===true);column+=cell.colSpan||1;}}
  const note=doc.getElementById('published-comparison');if(note)note.hidden=collapsed;
 };
 const headings=[...table.tHead.rows[0].cells];
 const updateSort=()=>headings.forEach((th,i)=>{
  const active=state.sort?.index===i,direction=active?state.sort.direction:null;th.setAttribute('aria-sort',active?(direction==='asc'?'ascending':'descending'):'none');
  const button=th.querySelector('.report-column-sort'),indicator=th.querySelector('.report-sort-indicator');
  if(indicator)indicator.textContent=active?(direction==='asc'?'↑ Ascending':'↓ Descending'):'↕ Sort';
  if(button){const next=active&&direction==='asc'?'descending':'ascending';button.title='Sort '+reportColumns[i].label+' '+next;button.setAttribute('aria-label',reportColumns[i].label+' — sort '+next);}
 });
 expand.addEventListener('click',()=>{const collapsed=wrap.classList.toggle('report-comparison-collapsed');expand.textContent=collapsed?'Show prior-year comparison':'Hide prior-year comparison';expand.setAttribute('aria-expanded',String(!collapsed));if(collapsed){for(const [i,c]of reportColumns.entries())if(c.comparison){delete state.filters[i];for(const input of headings[i].querySelectorAll('input'))input.value='';if(state.sort?.index===i)state.sort=null;}updateSort();onChange();}applyComparison();});
 headings.forEach((th,i)=>{
  const c=reportColumns[i];if(!c)return;const button=doc.createElement('button');button.type='button';button.className='report-column-sort';const title=doc.createElement('span'),indicator=doc.createElement('span');title.className='report-column-label';title.textContent=c.label;indicator.className='report-sort-indicator';indicator.setAttribute('aria-hidden','true');indicator.textContent='↕ Sort';button.append(title,indicator);button.title='Sort by '+c.label;th.replaceChildren(button);th.scope='col';
  button.addEventListener('click',()=>{state.sort={index:i,direction:state.sort?.index===i&&state.sort.direction==='asc'?'desc':'asc'};updateSort();onChange();});
  const controls=doc.createElement('div');controls.className='report-column-filters';
  for(const key of c.numeric?['min','max']:['text']){const input=doc.createElement('input');input.type=c.numeric?'number':'search';if(c.numeric)input.step='any';input.placeholder=key==='text'?'Filter…':key==='min'?'Min $':'Max $';input.setAttribute('aria-label',(key==='text'?'Filter ':key==='min'?'Minimum ':'Maximum ')+c.label);input.addEventListener('input',()=>{state.filters[i]??={};state.filters[i][key]=input.value;onChange();});controls.append(input);}
  th.append(controls);
 });
 // Size from the rendered rows instead of the viewport: wrapped account names
 // and payment summaries should not reduce the window to seven accounts.
 const sizeWindow=()=>{
  applyComparison();const rows=[...(table.tBodies[0]?.rows||[])];
  const header=table.tHead.getBoundingClientRect().height;if(!header)return;
  const body=rows.slice(0,12).reduce((height,row)=>height+row.getBoundingClientRect().height,0);
  const footer=rows.length<=12?(table.tFoot?.getBoundingClientRect().height||0):0;
  wrap.style.setProperty('--report-table-height',Math.ceil(header+body+footer+22)+'px');
 };
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(sizeWindow).observe(table);
 if(typeof MutationObserver!=='undefined')new MutationObserver(sizeWindow).observe(table,{childList:true,subtree:true});
 clear.addEventListener('click',()=>{state.filters={};state.sort=null;for(const input of table.tHead.querySelectorAll('input'))input.value='';updateSort();onChange();});updateSort();return state;
}
