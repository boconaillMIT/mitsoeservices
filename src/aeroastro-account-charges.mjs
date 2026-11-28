import {AEROASTRO_PROFIT_CENTERS} from './aeroastro-finance-source.mjs';

export const fiscalYear=date=>date.getUTCFullYear()+(date.getUTCMonth()>=6?1:0);
const cents=value=>{
 if(typeof value!=='number'||!Number.isFinite(value)||Math.abs(value)>1e11||Math.abs(value*100-Math.round(value*100))>0.001)throw Error('Invalid posted charge');
 return Math.round(value*100);
};
// Import contract only: live source mapping and reconciliation must be verified before import.
// No MIT IDs, compensation rates, HR profiles or free-form payroll comments in this record.
export function validateAccountCharges(input,account,year,now=new Date()){
 if(input?.schema!==1||input.unit!=='aeroastro'||input.account!==account||input.fiscalYear!==year||!/^\d{7}$/.test(account)||!Number.isInteger(year)||year<2000||year>fiscalYear(now)||!AEROASTRO_PROFIT_CENTERS.includes(input.profitCenter))throw Error('Account charge scope mismatch');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(input.asOf||'')||!Number.isFinite(Date.parse(input.asOf))||new Date(input.asOf+'T00:00:00Z').toISOString().slice(0,10)!==input.asOf||input.asOf>now.toISOString().slice(0,10)||input.asOf<`${year-1}-07-01`)throw Error('Invalid charge source date');
 if(input.basis!=='financial-posting-period'||!Array.isArray(input.people)||input.people.length>10000)throw Error('Posted-charge source required');
 const kinds=['salary','tuition'],coverage={};
 for(const kind of kinds){const c=input.coverage?.[kind];if(!c||!['verified','not-loaded'].includes(c.state))throw Error('Invalid charge coverage');coverage[kind]={state:c.state};if(c.state==='verified'){if(typeof c.source!=='string'||!c.source.trim()||c.source.length>150)throw Error('Verified source required');coverage[kind].source=c.source;coverage[kind].postedTotal=cents(c.postedTotal)/100;}}
 const seen=new Set(),sums={salary:0,tuition:0},people=[];
 const maxPeriod=year===fiscalYear(new Date(input.asOf+'T12:00:00Z'))?(Number(input.asOf.slice(5,7))+5)%12+1:12;
 for(const p of input.people){if(!/^[a-f0-9]{32,64}$/.test(p?.id||'')||seen.has(p.id)||typeof p.name!=='string'||!p.name.trim()||p.name.length>200||/[\x00-\x1f]/.test(p.name)||!Array.isArray(p.months)||!p.months.length||p.months.length>12)throw Error('Invalid charge person');seen.add(p.id);const periods=new Set(),totals={salary:0,tuition:0};
  const months=p.months.map(m=>{if(!Number.isInteger(m.period)||m.period<1||m.period>maxPeriod||periods.has(m.period))throw Error('Invalid charge month');periods.add(m.period);const row={period:m.period};for(const k of kinds){if(coverage[k].state==='not-loaded'){if(m[k]!==null)throw Error('Missing coverage cannot imply zero');row[k]=null;}else {const n=cents(m[k]);totals[k]+=n;sums[k]+=n;row[k]=n/100;}}return row;}).sort((a,b)=>a.period-b.period);
  people.push({id:p.id,name:p.name.trim(),months,...Object.fromEntries(kinds.map(k=>[k,coverage[k].state==='verified'?totals[k]/100:null]))});
 }
 for(const k of kinds)if(coverage[k].state==='verified'&&sums[k]!==cents(coverage[k].postedTotal))throw Error('Person charges do not reconcile to posted total');
 return {schema:1,unit:'aeroastro',account,profitCenter:input.profitCenter,fiscalYear:year,asOf:input.asOf,basis:input.basis,coverage,people:people.sort((a,b)=>a.name.localeCompare(b.name)),totals:Object.fromEntries(kinds.map(k=>[k,coverage[k].state==='verified'?sums[k]/100:null]))};
}

export async function accountChargesResponse(event,repository,now=new Date()){
 const q=event.queryStringParameters||{},account=q.account,year=q.fy===undefined?fiscalYear(now):Number(q.fy),current=fiscalYear(now);
 if(Object.keys(q).some(k=>!['account','fy','action'].includes(k))||!/^\d{7}$/.test(account||'')||q.fy!==undefined&&!/^\d{4}$/.test(q.fy)||![current,current-1].includes(year))return {status:400,data:{error:'Choose an account and the current or previous fiscal year.'}};
 const inventory=await repository.snapshot('accounts');
 if(!inventory)return {status:503,data:{error:'Verified AeroAstro accounts are temporarily unavailable.'}};
 const matches=inventory.rows.filter(r=>r.account===account),row=matches[0],center=String(row?.profitCenter||'').replace(/^P/,'');
 if(matches.length!==1||!AEROASTRO_PROFIT_CENTERS.includes(center))return {status:404,data:{error:'Account is not on the verified AeroAstro list.'}};
 const saved=repository.accountCharges?await repository.accountCharges(account,year):null;
 if(!saved)return {status:200,data:{available:false,unit:'aeroastro',account,fiscalYear:year,message:'Person-level charges have not been loaded for this fiscal year.'}};
 const charges=validateAccountCharges(saved,account,year,now);
 if(charges.profitCenter!==center)throw Error('Charge account ownership changed');
 return {status:200,data:{available:true,...charges}};
}
