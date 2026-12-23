import access from './access.cjs';
import policy from './policy.cjs';
import {getStore} from '@netlify/blobs';
import {PRIVATE_CLIENT_PATHS} from './private-client-paths.mjs';

const modules=Object.fromEntries(Object.values(PRIVATE_CLIENT_PATHS).map(key=>[key,key==='notebook-schema'?{scope:'finance:aeroastro',ownIdentity:true}:{scope:'rct'}]));
async function loadModule(key){return getStore({name:'mitsoeservices-private-client-modules-'+policy.deploymentName(),consistency:'strong'}).get(key,{type:'json'});}
export function createPrivateModuleHandler({authorize=access.authorize,load=loadModule}={}){return async event=>{
 const headers={...access.noStore,'X-Content-Type-Options':'nosniff'};
 const fail=(statusCode,body)=>({statusCode,headers:{...headers,'Content-Type':'text/plain; charset=utf-8'},body});
 if(!['GET','HEAD'].includes(event.httpMethod))return fail(405,'GET required.');
 const key=event.queryStringParameters?.asset,definition=modules[key];
 if(!definition)return fail(404,'Module not found.');
 const auth=await authorize(event,{scope:definition.scope,audience:'full'});
 if(!auth.user)return auth;
 if(auth.testView)return fail(403,'Return to your own authorized view.');
 let config;try{config=await load(key);}catch{return fail(503,'Private module unavailable.');}
 if(config?.schema!==1||typeof config.module!=='string'||config.module.length>150000||!Array.isArray(config.owners))return fail(503,'Private module unavailable.');
 if(definition.ownIdentity&&(policy.normalizeLogin(auth.user.kerberos)!==auth.kerberos||!config.owners.includes(auth.kerberos)))return fail(403,'This module is not available to this identity.');
 return {statusCode:200,headers:{...headers,'Content-Type':'application/javascript; charset=utf-8'},body:event.httpMethod==='HEAD'?'':config.module.replace(/(from\s*['"]|import\s*\(\s*['"]|import\s*['"])\.\//g,'$1/')};
};}
export const handler=createPrivateModuleHandler();
