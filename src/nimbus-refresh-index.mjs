import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {sealCompressed,unsealCompressed,encryptionKey} from './nimbus-store.mjs';
import {matchesField,compareRows} from '../public/nimbus-table-model.mjs';
export const INDEXES=[0,3,5,6,7,8,9,10,11,12,13,14,15],STORAGE='quickbase-nimbus-refresh-v1';
export const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const rowKey=row=>[row[1],row[0],row[7]].join('\0');
export function moneyCents(value){if(value==='')return 0n;const m=/^(-?)(\d{1,15})(?:\.(\d{1,2}))?$/.exec(value);if(!m)throw Error('Invalid Nimbus amount.');return (m[1]?-1n:1n)*(BigInt(m[2])*100n+BigInt((m[3]||'').padEnd(2,'0')));}
function hashes(text){let h=2166136261;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);h>>>=0;return [h,((h>>>13)|(h<<19))|1];}
function grams(text){const out=[];for(let i=0;i+2<text.length;i++)out.push(text.slice(i,i+3));return out;}
export function bloom(rows){const bits=Buffer.alloc(2048);for(const row of rows)for(const i of INDEXES)for(const gram of grams(row[i].toLowerCase())){const [h,step]=hashes(gram);for(let n=0;n<3;n++){const p=(h+Math.imul(n,step))>>>0,bit=p%(bits.length*8);bits[bit>>>3]|=1<<(bit&7);}}return bits.toString('base64');}
export function mightMatch(encoded,tokens){const bits=Buffer.from(encoded,'base64');if(bits.length!==2048)throw Error('Invalid Nimbus search index.');return tokens.every(token=>grams(token.toLowerCase()).every(gram=>{const [h,step]=hashes(gram);for(let n=0;n<3;n++){const bit=((h+Math.imul(n,step))>>>0)%(bits.length*8);if(!(bits[bit>>>3]&(1<<(bit&7))))return false;}return true;}));}
export function chunkMetadata(rows,id){let base=0n,nonbase=0n,previous=null;for(const row of rows){const key=rowKey(row);if(previous!==null&&key<=previous)throw Error('Nimbus transaction keys are duplicated or out of order.');previous=key;base+=moneyCents(row[17]);nonbase+=moneyCents(row[18]);}return {index_version:2,id,hash:digest(rows),rows:rows.length,first:rowKey(rows[0]),last:previous,years:[...new Set(rows.map(r=>r[1]))],base_cents:String(base),nonbase_cents:String(nonbase),bloom:bloom(rows)};}
export const manifestKey=run=>'refresh-manifest:school:'+run;
export async function saveManifest(store,manifest,key=encryptionKey()){await store.set(manifestKey(manifest.run),sealCompressed(manifest,key,'nimbus-refresh-manifest:school:'+manifest.run));}
export async function readManifest(store,head,key=encryptionKey()){const cipher=await store.get(head.manifest,{type:'text'});const value=unsealCompressed(cipher,key,'nimbus-refresh-manifest:school:'+head.run);if(value.scope!=='school'||value.run!==head.run||value.rows!==head.rows||!Array.isArray(value.chunks)||value.chunks.length>4000)throw Error('Invalid Nimbus manifest.');return value;}
function encodeCursor(value,key){const body=Buffer.from(sealCompressed(value,key,'nimbus-search-cursor')).toString('base64url');return body+'.'+createHmac('sha256',key).update(body).digest('base64url');}
function decodeCursor(value,key){const [body,signature,...extra]=String(value).split('.'),expected=createHmac('sha256',key).update(body||'').digest(),actual=Buffer.from(signature||'','base64url');if(extra.length||actual.length!==expected.length||!timingSafeEqual(actual,expected))throw Error('Invalid search cursor.');return unsealCompressed(Buffer.from(body,'base64url').toString(),key,'nimbus-search-cursor');}
export async function searchSnapshot({head,store,repository,filters,params,labels,key=encryptionKey(),scanLimit=20}){
 const manifest=await readManifest(store,head,key),years=filters.years||[],fields=filters.fields||[],sort=filters.sort??4,direction=filters.direction||'desc',match=filters.match||'all';
 const filterHash=digest({q:filters.q,omissions:filters.omissions,years,fields,sort,direction,match}),cursor=params.cursor?decodeCursor(params.cursor,key):null;
 if(cursor&&(cursor.run!==head.run||cursor.filterHash!==filterHash||cursor.expires<Date.now()||!['scan','page'].includes(cursor.kind)))throw Error('The saved dataset or filters changed; start the search again.');
 const cmp=(a,b)=>compareRows(a,b,sort,direction)||(rowKey(a)<rowKey(b)?-1:rowKey(a)>rowKey(b)?1:0);
 const page=cursor?.page||1,id=cursor?.kind==='scan'?cursor.id:digest({run:head.run,filterHash,page,boundary:cursor?.boundary||null}),stateKey='refresh-search:school:'+head.run+':'+id;
 let state,version;const saved=await store.getWithMetadata(stateKey,{type:'text'});if(saved){version=saved.etag;state=unsealCompressed(saved.data,key,stateKey);if(state.run!==head.run||state.filterHash!==filterHash||state.page!==page)throw Error('Invalid search scope.');if(state.expires<Date.now())state=null;}if(!state)state={run:head.run,filterHash,page,chunk:0,total:0,eligible:0,top:[],boundary:cursor?.boundary||null,expires:Date.now()+3600000};
 const matches=row=>(!years.length||years.includes(row[1]))&&(!filters.tokens.length||filters.tokens[match==='any'?'some':'every'](t=>INDEXES.some(i=>row[i].toLowerCase().includes(t.toLowerCase()))))&&!filters.omissions.some(t=>INDEXES.some(i=>row[i].toLowerCase().includes(t.toLowerCase())))&&fields.every(f=>matchesField(row,f));
 let checked=0;
 while(state.chunk<manifest.chunks.length&&checked<scanLimit){const candidates=[];
  while(state.chunk<manifest.chunks.length&&candidates.length<8&&checked<scanLimit){const chunk=manifest.chunks[state.chunk++];if(years.length&&!chunk.years.some(y=>years.includes(y)))continue;if(chunk.index_version===2&&filters.tokens.length&&!(match==='any'?filters.tokens.some(t=>mightMatch(chunk.bloom,[t])):mightMatch(chunk.bloom,filters.tokens)))continue;candidates.push(chunk);checked++;}
  let groups=[];if(candidates.length){for(let attempt=0;;attempt++){try{groups=repository.getMany?await repository.getMany('school',candidates.map(c=>c.id)):await Promise.all(candidates.map(c=>repository.get('school',c.id)));break;}catch(error){if(!/^QB_HTTP_(429|500|502|503|504)$/.test(error?.code||'')||attempt>=3)throw error;await new Promise(resolve=>setTimeout(resolve,1000*2**attempt));}}}
  for(let i=0;i<groups.length;i++)if(groups[i].length!==candidates[i].rows||digest(groups[i])!==candidates[i].hash)throw Error('Nimbus batch integrity check failed.');
  for(const rows of groups){for(const row of rows)if(matches(row)){state.total++;if(!state.boundary||cmp(row,state.boundary)>0){state.eligible++;state.top.push(row);}}state.top.sort(cmp);state.top.length=Math.min(state.top.length,100);}
 }
 const ready=state.chunk===manifest.chunks.length,token=value=>encodeCursor({run:head.run,filterHash,expires:state.expires,...value},key);let next_cursor;
 if(ready)next_cursor=state.eligible>100?token({kind:'page',page:page+1,boundary:state.top.at(-1)}):null;else next_cursor=token({kind:'scan',page,id});
 await store.set(stateKey,sealCompressed(state,key,stateKey),version?{onlyIfMatch:version}:{onlyIfNew:true});
 return {source:'saved',incremental:true,ready,rows:ready?state.top:[],labels,page,total:ready?state.total:null,pages:ready?Math.max(1,Math.ceil(state.total/100)):null,next_cursor,has_more:!!next_cursor,scanned_batches:state.chunk,search_terms:filters.tokens,excluded_terms:filters.omissions,refreshed_at:head.refreshed_at};
}
