// Display fields retain their immutable source indices; imports still have nineteen columns.
export const columns=[0,2,5,7,8,10,11,12,13,14,15,16,9,4,6,17,18];
export const numericFields=new Set([17,18]);
export function dateSerial(value){
 if(value===null||value===undefined||value==='')return null;
 const n=Number(value);if(Number.isFinite(n)&&n>=1&&n<100000)return n;
 const ms=Date.parse(value);return Number.isFinite(ms)?ms/86400000+25569:null;
}
export function displayValue(value,index){
 if(index!==4)return value??'';
 const n=dateSerial(value);return n===null?'':new Date(Math.floor(n)*86400000-2209161600000).toISOString().slice(0,10);
}
export function parseFieldFilters(raw='{}'){
 let obj;try{obj=JSON.parse(raw);}catch{throw Error('Invalid column filters.');}
 if(!obj||Array.isArray(obj)||typeof obj!=='object'||Object.keys(obj).length>17)throw Error('Invalid column filters.');
 return Object.entries(obj).filter(([,v])=>v!=='').map(([key,value])=>{
  const index=Number(key);if(!columns.includes(index)||typeof value!=='string'||value.length>150)throw Error('Invalid column filter.');
  const text=value.trim();if(index===4){if(!/^\d{4}-\d{2}-\d{2}$/.test(text)||!Number.isFinite(Date.parse(text)))throw Error('Use YYYY-MM-DD for Approved date.');return {index,op:'date',value:dateSerial(text)};}
  if(numericFields.has(index)){const m=/^(<=|>=|=|<|>)?\s*(-?\d+(?:\.\d+)?)$/.exec(text.replaceAll(',',''));if(!m)throw Error('Numeric filters accept an amount, or >=, <=, >, < followed by an amount.');return {index,op:m[1]||'=',value:Number(m[2])};}
  return {index,op:'contains',value:text};
 });
}
export function matchesField(row,f){const v=row[f.index];if(f.op==='contains')return String(v??'').toLowerCase().includes(f.value.toLowerCase());if(v===''||v===null||v===undefined)return false;const n=f.op==='date'?dateSerial(v):Number(v);if(n===null||!Number.isFinite(n))return false;return f.op==='date'?Math.floor(n)===Math.floor(f.value):f.op==='>='?n>=f.value:f.op==='<='?n<=f.value:f.op==='>'?n>f.value:f.op==='<'?n<f.value:n===f.value;}
export function compareRows(a,b,index,direction='asc'){
 const value=r=>r[index]===''||r[index]===null||r[index]===undefined?null:index===4?dateSerial(r[index]):numericFields.has(index)?Number(r[index]):String(r[index]).toLowerCase();
 const x=value(a),y=value(b);const c=x===null?(y===null?0:-1):y===null?1:typeof x==='number'?x-y:x<y?-1:x>y?1:0;return direction==='desc'?-c:c;
}

