import {createHash} from 'node:crypto';import units from './units.cjs';
export const snapshotVersion=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
export function validateStartupSnapshot(data,unit){
 if(data?.schema!==1||data.unit!==unit||!Number.isFinite(Date.parse(data.checkedAt))||!Array.isArray(data.packages)||data.packages.length>100)throw Error('Invalid startup snapshot.');
 const seen=new Set();for(const p of data.packages){
  if(typeof p.key!=='string'||seen.has(p.key)||!Array.isArray(p.units)||!p.units.includes(unit)||p.units.some(u=>!Object.hasOwn(units.ALL_UNITS,u))||typeof p.name!=='string'||!Array.isArray(p.allocations)||p.allocations.length>200)throw Error('Invalid package membership.');seen.add(p.key);
  for(const id of [p.commitmentId,p.sourceId])if(id!==undefined&&(!Number.isSafeInteger(id)||id<1))throw Error('Invalid record reference.');
  for(const a of p.allocations)if(typeof a.category!=='string'||typeof a.funder!=='string'||!Number.isFinite(a.amount)||a.amount<0||a.amount>1e12)throw Error('Invalid allocation.');
 }return data;
}
