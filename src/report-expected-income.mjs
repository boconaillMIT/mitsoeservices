import {randomUUID} from 'node:crypto';
export const expectedIncomeKey=fy=>'expected-income:'+fy;
export async function saveExpectedIncome(store,input,actor,keys,fy,{now=()=>new Date().toISOString(),revision=randomUUID}={}){
 if(!/^FY20\d{2}$/.test(fy)||!/^\d{7}$/.test(input.account||'')||!keys.has(input.account))return {status:400,error:'Choose an account in this report.'};
 const raw=String(input.amount??'');if(!/^\d+(?:\.\d{1,2})?$/.test(raw)||Number(raw)>1e12)return {status:400,error:'Enter a nonnegative dollar amount with at most two decimal places.'};
 if(input.note!==undefined&&(typeof input.note!=='string'||input.note.length>2000))return {status:400,error:'Keep the note under 2,000 characters.'};
 const key=expectedIncomeKey(fy),saved=await store.getWithMetadata(key,{type:'json'}),current=saved?.data||{schema:1,fy,accounts:{}},previous=current.accounts[input.account];
 if((previous?.revision||null)!==(input.revision||null))return {status:409,error:'Someone changed this projection. Reload before editing it.'};
 const amount=(Math.round(Number(raw)*100)/100).toFixed(2),at=now(),entry={amount,revision:revision(),by:actor,at,note:input.note||'',history:[...(previous?.history||[]),{from:previous?.amount||'0.00',to:amount,by:actor,at,note:input.note||''}]};
 const next={...current,accounts:{...current.accounts,[input.account]:entry}},written=await store.setJSON(key,next,saved?{onlyIfMatch:saved.etag}:{onlyIfNew:true});
 return written.modified?{status:200,entry}:{status:409,error:'Another projection was saved at the same time. Reload and try again.'};
}
