/* Quickbase code-page data access. Each request uses the viewer's own session. */
((scope) => {
  'use strict';
  const TYPES={'GIB Carryforward':[2024,2025,2026,2027],'Expendable Fund Balance':[2024,2025,2026],'GIB Base':[2024,2025,2026,2027],'Pool A Payout':[2024,2025,2026,2027,2028]};
  const GROUPS={academic:['Academic departments','Academic department'],other:['Other units','Other unit'],all:['All individual units',null]};
  const numericSummary=new Set(['id','cycle','base_year','base','carry_year','carry','department_carry','faculty_carry','department_balance','faculty_balance','unclassified_balance','department_nonrecurring','faculty_nonrecurring','balance_year','balance','pool_balance','other_balance','payout_year','payout','growth','nonrecurring','recurring']);
  const numericDetail=new Set(['id','cycle','year','amount','source_amount','statement_id','row']);
  const SUM_FIELDS=['carry','department_carry','faculty_carry','balance','pool_balance','other_balance','payout','base','recurring','nonrecurring','department_balance','faculty_balance','unclassified_balance','department_nonrecurring','faculty_nonrecurring'];
  const id=value=>String(Number(value));
  class AccessError extends Error {}
  function unitsFor(statements,group){
    if(!GROUPS[group])throw Error('Choose a valid unit group.');
    return statements.filter(s=>s.cycle===2028&&s.group!=='School total (reference)'&&(group==='all'||s.group===GROUPS[group][1]));
  }
  function sum(values){
    if(values.some(v=>v==null))return null;
    // Fixed eight-decimal integer accumulation avoids floating-point sum drift.
    const scale=100000000n;
    let total=0n;
    for(const value of values){
      if(!Number.isFinite(Number(value)))throw Error('A source amount is invalid.');
      const text=Number(value).toFixed(8), negative=text.startsWith('-'),[whole,fraction='']=text.replace(/^-/,'').split('.');
      const amount=BigInt(whole)*scale+BigInt(fraction.padEnd(8,'0'));
      total+=negative?-amount:amount;
    }
    return Number(total)/Number(scale);
  }
  function unpack(raw,fields,numeric){
    return raw.map(row=>Object.fromEntries(Object.entries(fields).map(([fid,label])=>{
      let value=row[fid]?.value??null;
      if(numeric.has(label))value=value==null||value===''?null:Number(value);
      if(numeric.has(label)&&value!=null&&!Number.isFinite(value))throw Error('An invalid numeric value was returned by Quickbase.');
      return [label,value];
    })));
  }
  function controlTotals(rows){
    const flag=r=>['DP','FC'].includes(String(r.admin||'').trim().toUpperCase())?String(r.admin).trim().toUpperCase():'';
    return Object.fromEntries([['DP','department'],['FC','faculty'],['','unclassified']].map(([code,label])=>{
      const bucket=rows.filter(r=>flag(r)===code);
      const numeric=bucket.filter(r=>r.amount!=null);
      return [label,!rows.length||bucket.length&&!numeric.length?null:sum(numeric.map(r=>r.amount))];
    }));
  }
  function addBalanceControls(statements,balances){
    return statements.map(s=>{
      const parts=controlTotals(balances.filter(r=>id(r.statement_id)===id(s.id)&&r.type==='Expendable Fund Balance'&&r.year===s.balance_year));
      const combined=label=>s[label+'_carry']==null||parts[label]==null?null:sum([s[label+'_carry'],parts[label]]);
      return {...s,department_balance:parts.department,faculty_balance:parts.faculty,unclassified_balance:parts.unclassified,department_nonrecurring:combined('department'),faculty_nonrecurring:combined('faculty')};
    });
  }
  function makeOverview(statements,group){
    const units=unitsFor(statements,group).sort((a,b)=>a.unit.localeCompare(b.unit));
    const periods={};
    for(const label of ['base_year','carry_year','balance_year','payout_year']){
      const values=[...new Set(units.map(u=>u[label]))];
      if(values.length>1||values.some(v=>v==null))throw Error('Visible statements have missing or inconsistent source periods.');
      periods[label]=values[0]??null;
    }
    return {units,totals:Object.fromEntries(SUM_FIELDS.map(k=>[k,units.length?sum(units.map(u=>u[k])):null])),periods,cycle:2028,group,group_label:GROUPS[group][0],
      counts:Object.fromEntries(Object.keys(GROUPS).map(g=>[g,unitsFor(statements,g).length])),
      reference:statements.find(s=>s.group==='School total (reference)')??null};
  }
  function parseFilters(args){
    const type=args.type||'GIB Carryforward',group=args.group||'academic';
    if(!TYPES[type]||!GROUPS[group])throw Error('Choose a valid resource and unit group.');
    const year=Number(args.year||TYPES[type].at(-1)),page=Number(args.page||1),unit=String(args.unit||'');
    if(!TYPES[type].includes(year)||!Number.isInteger(page)||page<1||unit&&!/^\d+$/.test(unit))throw Error('Choose a valid unit, fiscal year and page.');
    const show=args.show||'all';if(!['all','negative','blank'].includes(show))throw Error('Choose a valid amount filter.');
    return {type,group,year,page,unit,show,q:String(args.q||'').trim().slice(0,200),classification:String(args.classification||''),admin:String(args.admin||''),pool:String(args.pool||''),cycle:2028};
  }
  function buildDetail(source,statements,f,exportAll=false){
    const catalog=unitsFor(statements,f.group),allowed=new Set(catalog.map(s=>id(s.id)));
    if(f.unit&&!allowed.has(f.unit))throw new AccessError('That unit is not available to your Quickbase account in this group.');
    source=source.filter(r=>allowed.has(id(r.statement_id))&&r.cycle===2028&&r.type===f.type&&(!f.unit||id(r.statement_id)===f.unit));
    const annual=source.filter(r=>r.year===f.year),options={};
    for(const key of ['classification','admin','pool'])options[key]=[...new Set(annual.map(r=>r[key]).filter(Boolean))].sort();
    const rows=annual.filter(r=>{
      if(f.q&&!['account','name','unit','description'].map(k=>r[k]||'').join(' ').toLowerCase().includes(f.q.toLowerCase()))return false;
      if(['classification','admin','pool'].some(k=>f[k]&&r[k]!==f[k]))return false;
      if(f.show==='negative'&&(r.amount==null||r.amount>=0))return false;
      if(f.show==='blank'&&r.amount!=null)return false;
      return true;
    }).sort((a,b)=>{const blank=Number(a.amount==null)-Number(b.amount==null);return blank||((b.amount??0)-(a.amount??0))||a.unit.localeCompare(b.unit)||String(a.account).localeCompare(String(b.account));});
    const available=rows.filter(r=>r.amount!=null),groups=new Map();
    for(const r of available){const key=r.classification||r.admin||'Unclassified';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r.amount);}
    const pages=Math.max(1,Math.ceil(rows.length/100)),page=Math.min(f.page,pages);
    return {rows:exportAll?rows:rows.slice((page-1)*100,page*100),filters:f,count:rows.length,page,pages,sum:available.length?sum(available.map(r=>r.amount)):null,controls:controlTotals(rows),
      blank_count:rows.length-available.length,negative_count:available.filter(r=>r.amount<0).length,options,
      trend:TYPES[f.type].map(year=>{const history=source.filter(r=>r.year===year),numbers=history.filter(r=>r.amount!=null);return {year,amount:numbers.length?sum(numbers.map(r=>r.amount)):null,controls:controlTotals(history),blanks:history.length-numbers.length,projection:year===2028,periods:[...new Set(history.map(r=>r.period).filter(Boolean))].sort()};}),
      classifications:[...groups].map(([label,values])=>({label,amount:sum(values)})).sort((a,b)=>b.amount-a.amount),unit_label:catalog.find(s=>id(s.id)===f.unit)?.unit||GROUPS[f.group][0]};
  }
  function csv(rows,summary=false){
    const fields=summary?['unit','group','cycle','base_year','base','carry_year','carry','department_carry','faculty_carry','department_balance','faculty_balance','unclassified_balance','department_nonrecurring','faculty_nonrecurring','balance_year','balance','pool_balance','other_balance','payout_year','payout','nonrecurring','recurring','updated','source']:['unit','cycle','type','year','period','account','name','amount','status','projection','admin','pool','classification','funding_class','funding_description','description','source_amount','sheet','cell','statement_id'];
    const escape=v=>{if(v==null)return '';if(typeof v==='string'&&/^[\s]*[=+@-]/.test(v))v="'"+v;return '"'+String(v).replaceAll('"','""')+'"';};
    return '\ufeff'+[fields.join(','),...rows.map(r=>fields.map(k=>escape(r[k])).join(','))].join('\r\n')+'\r\n';
  }
  function createClient(config,{fetchImpl=scope.fetch.bind(scope),now=Date.now}={}){
    const tokens=new Map(),sources=new Map();let statements;
    function denied(){tokens.clear();sources.clear();statements=null;return new AccessError('Quickbase has denied access. Sign in and check your view permissions for the required app tables, Academic Resource Statements, and Academic Resource Details.');}
    async function token(table,signal){
      const current=tokens.get(table);if(current&&now()-current.at<240000)return current.value;
      const response=await fetchImpl('https://api.quickbase.com/v1/auth/temporary/'+table,{credentials:'include',signal,cache:'no-store',headers:{'QB-Realm-Hostname':config.realm}});
      if(!response.ok)throw denied();
      const data=await response.json();if(!data.temporaryAuthorization)throw denied();
      tokens.set(table,{value:data.temporaryAuthorization,at:now()});return data.temporaryAuthorization;
    }
    async function query(table,body,signal,retry=true){
      const temporary=await token(table,signal);
      const response=await fetchImpl('https://api.quickbase.com/v1/records/query',{method:'POST',signal,cache:'no-store',headers:{'QB-Realm-Hostname':config.realm,'Authorization':'QB-TEMP-TOKEN '+temporary,'Content-Type':'application/json'},body:JSON.stringify({from:table,...body})});
      if(response.status===401&&retry){tokens.delete(table);return query(table,body,signal,false);}
      if([401,403].includes(response.status))throw denied();
      if(!response.ok)throw Error('Quickbase could not complete the read ('+response.status+'). Reload to try again.');
      const result=await response.json();if(!Array.isArray(result.data)||!result.metadata)throw Error('Quickbase returned an incomplete response.');return result;
    }
    async function readAll(table,fields,where,signal){
      const rows=[],seen=new Set();let expected;
      while(true){
        const result=await query(table,{select:fields,where,sortBy:[{fieldId:3,order:'ASC'}],options:{skip:rows.length,top:1000}},signal);
        if(expected!=null&&expected!==result.metadata.totalRecords)throw Error('The data changed while loading. Reload to get a consistent view.');expected=result.metadata.totalRecords;
        for(const row of result.data){const rid=row['3']?.value;if(rid==null||seen.has(rid))throw Error('Quickbase pagination changed. Reload to retry.');seen.add(rid);rows.push(row);}
        if(rows.length>=expected)return rows;
        if(!result.data.length||rows.length>100000)throw Error('Quickbase returned an incomplete or oversized result.');
      }
    }
    async function checkAccess(signal){
      for(const table of [config.accessTable||config.accounts,config.statements,config.details].filter(Boolean))await query(table,{select:[3],options:{top:1}},signal);
    }
    async function loadStatements(signal,refresh=false){
      if(statements&&!refresh)return statements;
      const rows=await readAll(config.statements,Object.keys(config.summaryFields).map(Number),"{29.EX.'Verified'}",signal);
      statements=unpack(rows,config.summaryFields,numericSummary);
      const keys=new Set();for(const row of statements){if(!row.unit||!row.key||keys.has(row.key))throw Error('Required statement fields are restricted or duplicated.');keys.add(row.key);row.group||=config.academicUnits.includes(row.unit)?'Academic department':row.unit==='Total School of Engineering'?'School total (reference)':'Other unit';}
      return statements;
    }
    return {
      async overview(group='academic',{signal,refresh=false}={}){
        await checkAccess(signal);const catalog=await loadStatements(signal,refresh);
        let entry=sources.get('balance-controls');
        if(!entry||refresh||now()-entry.at>90000){
          const raw=await readAll(config.details,Object.keys(config.detailFields).map(Number),"{10.EX.'2028'}AND{11.EX.'Expendable Fund Balance'}",signal);
          entry={at:now(),rows:unpack(raw,config.detailFields,numericDetail)};sources.set('balance-controls',entry);
        }
        return makeOverview(addBalanceControls(catalog,entry.rows),group);
      },
      async detail(args,{signal,exportAll=false}={}){
        const f=parseFilters(args);await checkAccess(signal);const catalog=await loadStatements(signal);const allowed=new Set(unitsFor(catalog,f.group).map(s=>id(s.id)));
        if(f.unit&&!allowed.has(f.unit))throw denied();
        const key=f.type+'|'+f.unit;let entry=sources.get(key);
        if(!entry||now()-entry.at>90000||exportAll){
          let where="{10.EX.'2028'}AND{11.EX.'"+f.type+"'}";if(f.unit)where+="AND{37.EX.'"+f.unit+"'}";
          const raw=await readAll(config.details,Object.keys(config.detailFields).map(Number),where,signal);
          entry={at:now(),rows:unpack(raw,config.detailFields,numericDetail)};sources.set(key,entry);
        }
        return buildDetail(entry.rows,catalog,f,exportAll);
      },csv,
      clear(){tokens.clear();sources.clear();statements=null;}
    };
  }
  scope.SoeResourceData={createClient,makeOverview,parseFilters,buildDetail,controlTotals,addBalanceControls,csv,sum,AccessError};
})(globalThis);
