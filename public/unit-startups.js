let root=document.querySelector('#unit-startups');
if(!root&&document.body.dataset.fileUnit==='nse'&&document.body.dataset.fileAudience==='full'){
 root=document.createElement('section');root.className='card';root.id='unit-startups';root.setAttribute('aria-labelledby','startup-heading');
 const heading=document.createElement('h2');heading.id='startup-heading';heading.textContent='Faculty startup packages';
 const intro=document.createElement('p');intro.textContent='Department contributions, other funding sources, and recorded SoE support. Joint hires include the package shared with this unit.';
 const status=document.createElement('p');status.id='startup-status';status.setAttribute('role','status');status.textContent='Loading startup packages…';
 const retry=document.createElement('button');retry.id='startup-retry';retry.type='button';retry.hidden=true;retry.textContent='Retry startup data';
 const list=document.createElement('div');list.id='startup-packages';root.append(heading,intro,status,retry,list);
 const allocations=document.querySelector('#unit-allocations');if(allocations)allocations.after(root);else document.querySelector('main').append(root);
}
if(root){
 const node=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=String(text);return e;},money=v=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(v),date=v=>v?new Date(v).toLocaleString('en-US',{timeZone:'America/New_York'}):'Not provided';
 const status=root.querySelector('#startup-status'),list=root.querySelector('#startup-packages'),retry=root.querySelector('#startup-retry'),unit=document.body.dataset.fileUnit;
 function table(headers,rows){const wrap=node('div');wrap.className='wallet-table';const t=node('table'),head=node('thead'),hr=node('tr');headers.forEach(h=>{const th=node('th',h);th.scope='col';hr.append(th);});head.append(hr);t.append(head);const body=node('tbody');for(const row of rows){const tr=node('tr');row.forEach(v=>tr.append(node('td',v)));body.append(tr);}t.append(body);wrap.append(t);return wrap;}
 async function load(){list.replaceChildren();retry.hidden=true;status.textContent='Loading startup packages…';try{
  const r=await fetch('/.netlify/functions/unit-startups?'+new URLSearchParams({unit}),{credentials:'same-origin',cache:'no-store'});if(!r.ok)throw Error('Startup data is unavailable. Your current unit permissions are required.');const data=await r.json();if(data.unit!==unit)throw Error('Startup unit mismatch.');
  status.textContent='Package allocations checked '+date(data.checkedAt)+' Eastern Time. Saved source snapshot; new requests appear after a source refresh.';
  if(data.commitmentError)list.append(node('p',data.commitmentError));
  for(const p of data.packages){const detail=node('details'),summary=node('summary',p.name+' — '+p.status);detail.append(summary);
   detail.append(node('p',p.units.length>1?'Joint hire: '+p.units.map(u=>u==='nse'?'NSE':u==='aeroastro'?'AeroAstro':u).join(' and ')+'. '+(p.membershipNote||''):p.department||''));
   if(p.proposedStart)detail.append(node('p','Proposed faculty start: '+p.proposedStart+'. This is not a payment date.'));
   if(p.sourceNote)detail.append(node('p',p.sourceNote));
   const startup=p.allocations.filter(a=>a.category!=='Base salary'),base=p.allocations.filter(a=>a.category==='Base salary');
   if(startup.length){const totals=new Map();for(const a of startup)totals.set(a.funder,(totals.get(a.funder)||0)+a.amount);detail.append(node('h3','Contributions by funder'));detail.append(table(['Funder','Contribution'],[...totals].map(([funder,amount])=>[funder,money(amount)])));detail.append(node('h3','Startup package by category and funder'));detail.append(table(['Category','Funder','Amount'],startup.map(a=>[a.category,a.funder,money(a.amount)])));detail.append(node('p','Total startup package: '+money(startup.reduce((s,a)=>s+a.amount,0))+'.'));}
   if(base.length){detail.append(node('h3','Annual base salary allocation (separate)'));detail.append(table(['Funder','Amount'],base.map(a=>[a.funder,money(a.amount)])));}
   if(p.commitment){const c=p.commitment;detail.append(node('h3','Current recorded SoE commitment'));detail.append(table(['Item','Recorded value'],[['Name',c.title],['Recipient',c.recipient||'Not provided'],['Department',c.department],['Funding year',c.fundingYear],['Date committed',c.date||'Not provided'],['Amount',money(c.total)],['Status',c.status],['Type',c.type],['Years',c.years??'Not provided'],['Category',c.category],['Last updated',date(c.updatedAt)+' Eastern Time']]));if(c.notes)detail.append(node('p',c.notes));
    detail.append(node('p','The commitment amount is SoE support, not the total startup package. A closed commitment is not by itself proof of payment.'));
    if(data.quickbaseLinks){const a=node('a','Open commitment in Quickbase →');a.href='https://mit.quickbase.com/db/bs2metn5i?a=dr&rid='+c.id;a.target='_blank';a.rel='noopener noreferrer';const line=node('p');line.append(a);detail.append(line);}
   }
   if(!startup.length)detail.append(node('p','The full Provost package breakdown has not been located. No NSE contribution or full-package total has been inferred from the SoE commitment.'));
   if(p.sourceId&&data.quickbaseLinks){const a=node('a','Open startup request in Quickbase →');a.href='https://mit.quickbase.com/db/buitdcr8q?a=dr&rid='+p.sourceId;a.target='_blank';a.rel='noopener noreferrer';const line=node('p');line.append(a);detail.append(line);}
   list.append(detail);
  }
  if(!data.packages.length)status.textContent='No startup packages are included in this saved unit snapshot.';
  if(data.commitmentCheckedAt)list.append(node('p','SoE commitments checked '+date(data.commitmentCheckedAt)+' Eastern Time.'));
 }catch(e){status.textContent=e.message;retry.hidden=false;}}
 retry.addEventListener('click',load);load();
}
