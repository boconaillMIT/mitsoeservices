import {hkdfSync} from 'node:crypto';
import policy from './policy.cjs';
import {sealCompressed,unsealCompressed} from './nimbus-store.mjs';
export const OWNER='oconaill';
export const DEFAULT_RULES={absolute_dollars:100000,relative_percent:20,relative_minimum_dollars:10000,metrics:['balance','projected']};
const LABELS={balance:'Current balance',projected:'FY27 commitments',after:'After projections'};
const abs=x=>x<0n?-x:x;
function cents(value){if(value===null||value===undefined||value==='')return null;const n=Math.round(Number(value)*100);return Number.isSafeInteger(n)?BigInt(n):null;}
const dollars=n=>(n<0n?'-':'')+(abs(n)/100n)+'.'+String(abs(n)%100n).padStart(2,'0');
export function compareAccountChanges(previous,current,rules=DEFAULT_RULES){
 if(!rules||!Number.isSafeInteger(rules.absolute_dollars)||rules.absolute_dollars<1||!Number.isSafeInteger(rules.relative_percent)||rules.relative_percent<1||rules.relative_percent>1000||!Number.isSafeInteger(rules.relative_minimum_dollars)||rules.relative_minimum_dollars<1||!Array.isArray(rules.metrics)||rules.metrics.some(m=>!Object.hasOwn(LABELS,m)))throw Error('Invalid account alert thresholds.');
 const old=new Map((previous?.rows||[]).map(r=>[r.key,r])),accounts=[];let compared=0,newAccounts=0,unavailable=0;
 for(const row of current.rows){const before=old.get(row.key);if(!before){newAccounts++;continue;}const movements={},triggers=[];let known=false,missing=false;
  for(const metric of rules.metrics){const a=cents(before[metric]),b=cents(row[metric]);if(a===null||b===null){missing=true;movements[metric]={label:LABELS[metric],before:before[metric]??null,after:row[metric]??null,delta:null,percent:null};continue;}known=true;const delta=b-a,amount=abs(delta),large=amount>=BigInt(rules.absolute_dollars)*100n,relative=a!==0n&&amount>=BigInt(rules.relative_minimum_dollars)*100n&&amount*100n>=abs(a)*BigInt(rules.relative_percent);
   movements[metric]={label:LABELS[metric],before:dollars(a),after:dollars(b),delta:dollars(delta),percent:a===0n?null:Number(delta*10000n/abs(a))/100};if(large||relative)triggers.push(metric);
  }
  if(known)compared++;if(missing)unavailable++;if(triggers.length)accounts.push({key:row.key,name:row.name,category:row.category,deans_discretionary:row.deans_discretionary,triggers,movements});
 }
 accounts.sort((a,b)=>{const largest=r=>Math.max(...r.triggers.map(k=>Math.abs(Number(r.movements[k].delta))));return largest(b)-largest(a)||a.key.localeCompare(b.key);});
 return {baseline_retrieved:previous?.retrieved||null,retrieved:current.retrieved,baseline_period:previous?.period||null,period:current.period,commitment_selection_changed:previous?.include_pending!==current.include_pending,rules,accounts,compared_accounts:compared,new_accounts:newAccounts,unavailable_accounts:unavailable};
}
export function alertKey(){if(!process.env.NIMBUS_DATA_KEY)throw Error('Account alert encryption is not configured.');return Buffer.from(hkdfSync('sha256',process.env.NIMBUS_DATA_KEY,'MITSOEServices account alerts '+policy.deploymentName(),'private-account-changes-v1',32));}
const aad=id=>'account-changes:school:'+OWNER+':'+id;
export async function prepareAccountAlert({store,current,result,id,publishedAt,key=alertKey}){
 const previous=current?.account_alert;
 if(previous){if(!/^[a-f0-9]{64}$/.test(previous.id||'')||typeof previous.cipher!=='string')throw Error('Invalid previous account alert.');await store.setJSON('account-alert:'+previous.id,{...previous,published:true});}
 const config=typeof store.get==='function'?await store.get('account-alert-config:'+OWNER,{type:'json'}):null;
 if(!config?.enabled)return null;if(config.kind!=='account-change-alerts-v1'||config.owner!==OWNER)throw Error('Invalid account alert configuration.');
 const record={schema:1,id,owner:OWNER,published_at:publishedAt,...compareAccountChanges(current?.result,result,config.rules)};
 const pointer={id,cipher:sealCompressed(record,key(),aad(id))};await store.setJSON('account-alert:'+id,{...pointer,published:false},{onlyIfNew:true});return pointer;
}
export async function readAccountAlert(store,id=null,key=alertKey){
 const current=await store.get('latest',{type:'json'}),pointer=current?.account_alert;
 const chosen=id||pointer?.id;if(!chosen)return null;if(!/^[a-f0-9]{64}$/.test(chosen))throw Error('Invalid account alert identifier.');
 const entry=pointer?.id===chosen?pointer:await store.get('account-alert:'+chosen,{type:'json'});if(!entry||pointer?.id!==chosen&&entry.published!==true)return null;if(entry.id!==chosen)throw Error('Account alert identity mismatch.');
 const record=unsealCompressed(entry.cipher,key(),aad(chosen));if(record.owner!==OWNER||record.id!==chosen||record.schema!==1||!Array.isArray(record.accounts))throw Error('Account alert scope mismatch.');return record;
}
export async function pendingAccountNotification(store){
 const config=await store.get('account-alert-config:'+OWNER,{type:'json'});if(config?.enabled!==true)return null;const latest=await store.get('latest',{type:'json'});if(!latest?.account_alert)return null;const record=await readAccountAlert(store,latest.account_alert.id);if(!record)return null;await store.setJSON('account-alert:'+record.id,{...latest.account_alert,published:true});
 return {id:record.id,has_changes:record.accounts.length>0,published_at:record.published_at,url:'https://mitsoeservices.netlify.app/reports?view=all&changes='+record.id};
}

export async function markAccountAlertPublished(store,pointer){if(pointer)try{await store.setJSON('account-alert:'+pointer.id,{...pointer,published:true});}catch{/* The committed snapshot retains the record; the notifier repairs its archive before mailing. */}}
