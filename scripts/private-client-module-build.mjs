import {getStore} from '@netlify/blobs';
import path from 'node:path';
import {PRIVATE_CLIENT_PATHS} from '../src/private-client-paths.mjs';
// Use only in an authorized server bundle. Never emit these implementations as static assets.
export function privateClientModulePlugin({read,publicDirectory=path.resolve('public')}={}){
 const load=read||((key)=>getStore({name:'mitsoeservices-private-client-modules-production',consistency:'strong'}).get(key,{type:'json'}));
 const names=Object.fromEntries(Object.entries(PRIVATE_CLIENT_PATHS).map(([name,key])=>[path.basename(name),key]));
 return {name:'authorized-private-client-configuration',setup(build){
  build.onResolve({filter:/\.(?:mjs|js)$/},args=>{const key=names[path.basename(args.path)];return key?{path:key,namespace:'private-client-config'}:undefined;});
  build.onLoad({filter:/.*/,namespace:'private-client-config'},async args=>{const config=await load(args.path);if(config?.schema!==1||typeof config.module!=='string')throw Error('Private deployment configuration is unavailable. Do not restore it to public source.');return {contents:config.module,loader:'js',resolveDir:publicDirectory};});
 }};
}
