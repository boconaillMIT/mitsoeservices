import {pathToFileURL} from 'node:url';
const PAGES=['/soe-hq/startups','/soe-hq/startups/'];
const DATA=['/soe-hq/startups?data=1','/soe-hq/startups/?data=1','/.netlify/functions/startup-summary?data=1'];
const ASSETS=['/startup-summary.js','/startup-fiscal-model.mjs','/startup-view-model.mjs','/startup-view-units.mjs'];
const setupUnavailable=body=>body.trim()==='MIT sign-in setup is incomplete. Contact the site administrator.';
export async function assertStartupEndpoints({origin='https://mitsoeservices.netlify.app',preview=false,fetcher=fetch}={}){
 const base=new URL(origin);if(base.pathname!=='/'||base.search||base.hash||base.username||base.password||base.protocol!=='https:')throw Error('Use an HTTPS site origin without credentials, path or query.');
 async function check(path,kind){const url=new URL(path,base),r=await fetcher(url.href,{redirect:'manual',cache:'no-store',credentials:'omit',headers:{'Cache-Control':'no-cache'},signal:AbortSignal.timeout(20000)}),body=await r.text();
  const fail=reason=>{throw Error(path+': '+reason+' (HTTP '+r.status+').');};
  if(kind!=='asset'&&preview&&r.status===503&&setupUnavailable(body))return {path,status:503,previewSetupUnavailable:true};
  if(kind==='page'){if(r.status!==302)fail('startup page did not reach sign-in');let target;try{target=new URL(r.headers.get('location')||'',base);}catch{fail('invalid sign-in destination');}if(target.origin!==base.origin||target.pathname!=='/.netlify/functions/auth-login'||target.searchParams.get('returnTo')!=='/soe-hq/startups')fail('wrong sign-in destination');}
  if(kind==='data'){if(r.status!==401)fail('startup data did not enforce sign-in');if(body.trim()!=='MIT sign-in required.')fail('unexpected data-handler response');}
  if(kind!=='asset'&&!/no-store/i.test(r.headers.get('cache-control')||''))fail('protected response must not be cached');
  if(kind==='asset'){if(r.status!==200)fail('required startup script is unavailable');if(!/(?:java|ecma)script/i.test(r.headers.get('content-type')||'')||/^\s*</.test(body)||!body.trim())fail('required script returned non-JavaScript content');}
  return {path,status:r.status};
 }
 const checked=await Promise.allSettled([...PAGES.map(p=>check(p,'page')),...DATA.map(p=>check(p,'data')),...ASSETS.map(p=>check(p,'asset'))]),failures=checked.filter(r=>r.status==='rejected');if(failures.length)throw new AggregateError(failures.map(r=>r.reason),'Startup deployment check failed: '+failures.map(r=>r.reason.message).join(' '));
 return {origin:base.origin,preview,checks:checked.map(r=>r.value)};
}
export async function checkStartupRelease({origin,releaseId,previousId,getPublishedId,restore,check=assertStartupEndpoints}){
 if(!releaseId||!previousId||releaseId===previousId)throw Error('Distinct current and previous production deployment IDs are required.');
 try{if(await getPublishedId()!==releaseId)throw Error('Production changed before startup verification.');return await check({origin});}
 catch(cause){let rollback='not attempted';try{const current=await getPublishedId();if(current===releaseId){await restore(previousId);rollback='previous deployment restored';}else rollback='newer or previous deployment left untouched';}catch{rollback='failed; inspect production manually';}throw new Error('Startup release verification failed; '+rollback+'.',{cause});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const args=process.argv.slice(2);let origin='https://mitsoeservices.netlify.app',preview=false;for(let i=0;i<args.length;i++){if(args[i]==='--preview')preview=true;else if(args[i]==='--origin')origin=args[++i];else throw Error('Usage: node scripts/startup-deployment-check.mjs [--origin https://site] [--preview]');}try{const result=await assertStartupEndpoints({origin,preview});console.log('Startup deployment check passed: '+result.checks.length+' checks ('+result.origin+').');}catch(e){console.error(e.message);process.exitCode=1;}}
