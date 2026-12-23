import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {PRIVATE_CLIENT_PATHS} from '../src/private-client-paths.mjs';

export const APPROVAL_FILE=fileURLToPath(new URL('../public-asset-approvals.json',import.meta.url));
export const PRIVATE_MODULE_PATHS=Object.keys(PRIVATE_CLIENT_PATHS);
const keyPatterns=[
 ['private-key',/-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/],
 ['quickbase-token',/\b[a-z0-9]{6}_[a-z0-9]{4}_\d_[a-z0-9]{20,}\b/],
 ['aws-access-key',/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/]
];
const internal=path=>/^\/\.netlify\/internal\/edge-functions\/(?:manifest\.json|[a-f0-9]{64}\.eszip)$/.test(path);
const normalize=value=>{
 if(typeof value!=='string'||/[\\?#\x00-\x1f]/.test(value)||value.includes('%')||value.split('/').includes('..'))throw Error('Invalid public payload path.');
 return '/'+value.replace(/^\/+/, '');
};
export function scanPublicBytes(path,bytes,{privateValues=[]}={}){
 const text=Buffer.from(bytes).toString('utf8'),issues=[];
 for(const [rule,pattern]of keyPatterns)if(pattern.test(text))issues.push(rule);
 for(const value of privateValues)if(typeof value==='string'&&value.length>=5&&text.includes(value))issues.push('known-private-value');
 if(issues.length)throw Error('Public privacy scan failed for '+path+' ('+[...new Set(issues)].join(', ')+'). Values are redacted.');
 return true;
}
export function assertReviewedPublicPayload(files,{approvalFile=APPROVAL_FILE,approvals,contents=new Map(),privateValues=[]}={}){
 const registry=approvals||JSON.parse(fs.readFileSync(approvalFile,'utf8'));
 if(registry?.schema!==1||!registry.assets||typeof files!=='object'||!files||Array.isArray(files))throw Error('A reviewed public-file registry and complete candidate file map are required.');
 const seen=new Set();
 for(const [name,sha]of Object.entries(files)){
  const path=normalize(name);if(seen.has(path))throw Error('Duplicate public file path: '+path);seen.add(path);
  if(PRIVATE_MODULE_PATHS.includes(path))throw Error('Identity configuration must not be published as a static file: '+path);
  if(internal(path))continue;
  if(/(?:^|\/)(?:\.git|\.secrets|\.runtime|node_modules|Finished)(?:\/|$)/i.test(path)||/\.(?:env|pem|key|pfx|p12|sqlite|db|bak|log|map|csv|xlsx?|docx?|pdf)$/i.test(path)||/source_extract/i.test(path))throw Error('Private or raw-data file is forbidden in the public payload: '+path);
  if(typeof sha!=='string'||!/^[a-f0-9]{40}$/.test(sha))throw Error('Invalid candidate digest: '+path);
  const review=registry.assets[path];if(!review||review.sha1!==sha)throw Error('Unreviewed public file or changed content: '+path+'. Stop and complete the privacy review before publication.');
  const bytes=contents.get(name)||contents.get(path)||contents.get(path.slice(1));
  if(bytes){if(createHash('sha1').update(bytes).digest('hex')!==sha)throw Error('Candidate content does not match its digest: '+path);scanPublicBytes(path,bytes,{privateValues});}
 }
 return {reviewed:seen.size};
}
export async function assertPrivateModuleEndpoints({origin,preview=false,fetcher=fetch}={}){
 const paths=[...PRIVATE_MODULE_PATHS,...Object.values(PRIVATE_CLIENT_PATHS).map(key=>'/.netlify/functions/private-client-module?asset='+key)];
 for(const path of paths){const r=await fetcher(new URL(path,origin),{redirect:'manual',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(20000)}),text=await r.text();
  if(preview&&r.status===503&&text.trim()==='MIT sign-in setup is incomplete. Contact the site administrator.')continue;
  if(r.status!==401||!/(?:no-store)/i.test(r.headers.get('cache-control')||''))throw Error('Private client-module protection failed: '+path+' (HTTP '+r.status+').');
 }
 return {checks:paths.length};
}
