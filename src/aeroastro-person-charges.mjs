import {AEROASTRO_PROFIT_CENTERS} from './aeroastro-finance-source.mjs';
import {fiscalYear,validateAccountCharges} from './aeroastro-account-charges.mjs';
import {chargePersonTypes,isChargeStudent} from './aeroastro-charge-person-types.mjs';

// Derive the reverse view from documented individual entries; account differences never suppress a person.
export async function personChargesResponse(event,repository,now=new Date()){
 const q=event.queryStringParameters||{},person=q.person,year=q.fy===undefined?fiscalYear(now):Number(q.fy),current=fiscalYear(now);
 if(Object.keys(q).some(k=>!['person','fy','action'].includes(k))||typeof person!=='string'||!/^[-a-zA-Z0-9_:]{1,100}$/.test(person)||q.fy!==undefined&&!/^\d{4}$/.test(q.fy)||![current,current-1].includes(year))return {status:400,data:{error:'Choose a roster entry and the current or previous fiscal year.'}};
 const raw=await repository.snapshot('people');if(!raw)return {status:503,data:{error:'The verified AeroAstro roster is temporarily unavailable.'}};
 const roster=repository.peopleDetails?await repository.peopleDetails(raw):raw,matches=roster.rows.filter(r=>r.id===person);
 if(matches.length!==1)return {status:404,data:{error:'Person is not on the verified AeroAstro roster.'}};
 const inventory=await repository.snapshot('accounts');if(!inventory)return {status:503,data:{error:'Verified AeroAstro accounts are temporarily unavailable.'}};
 const allowed=new Map();for(const a of inventory.rows){const pc=String(a.profitCenter||'').replace(/^P/,'');if(!/^\d{7}$/.test(a.account)||!AEROASTRO_PROFIT_CENTERS.includes(pc)||allowed.has(a.account))throw Error('Invalid AeroAstro inventory');allowed.set(a.account,{name:a.name,profitCenter:pc});}
 const saved=repository.accountChargeSources?await repository.accountChargeSources(year,new Set(allowed.keys())):[];
 if(!saved.length)return {status:200,data:{available:false,unit:'aeroastro',person,fiscalYear:year,message:'Account charges by person have not been loaded for this fiscal year.'}};
 const keys=await repository.personKeys(raw),key=keys.get(person);
 if(!/^[a-f0-9]{64}$/.test(key||''))return {status:503,data:{error:'This roster entry could not be matched to the verified charge identities.'}};
 const accounts=[],seen=new Set(),totals={salary:0,tuition:0},loaded={salary:0,tuition:0};
 for(const source of saved){const account=source.account;if(!allowed.has(account))throw Error('Unapproved charge account');if(seen.has(account))throw Error('Duplicate charge account');seen.add(account);
  const charge=validateAccountCharges(source,account,year,now),entry=allowed.get(account);if(charge.profitCenter!==entry.profitCenter)throw Error('Charge account ownership changed');
  const p=charge.people.find(p=>p.id===key);
  for(const k of ['salary','tuition']){if(charge.coverage[k].state!=='not-loaded'){loaded[k]++;totals[k]+=Math.round((p?.[k]||0)*100);}}
  if(p)accounts.push({account,name:entry.name,asOf:charge.asOf,coverage:charge.coverage,salary:p.salary,tuition:p.tuition,months:p.months});
 }
 const complete=seen.size===allowed.size&&loaded.salary===allowed.size&&loaded.tuition===allowed.size;
 const types=await chargePersonTypes(repository),student=isChargeStudent({id:key,tuition:accounts.some(a=>typeof a.tuition==='number'&&a.tuition!==0)?1:0},year,types,matches[0].category);
 return {status:200,data:{available:true,unit:'aeroastro',person,fiscalYear:year,...(student===undefined?{}:{isStudent:student}),complete,loadedAccounts:seen.size,inventoryAccounts:allowed.size,accounts:accounts.sort((a,b)=>a.account.localeCompare(b.account)),totals:Object.fromEntries(['salary','tuition'].map(k=>[k,loaded[k]?totals[k]/100:null]))}};
}
