import {pathToFileURL} from 'node:url';
import {PRIVATE_CLIENT_PATHS} from '../src/private-client-paths.mjs';
export async function resolve(specifier,context,nextResolve){
 const match=/^\/\.netlify\/functions\/private-client-module\?asset=([a-z-]+)$/.exec(specifier);
 if(match){const entry=Object.entries(PRIVATE_CLIENT_PATHS).find(([,key])=>key===match[1]);if(!entry)throw Error('Unknown fictional configuration');return {url:new URL('./fixtures/private-client'+entry[0],import.meta.url).href,shortCircuit:true};}
 if(context.parentURL?.includes('/tests/fixtures/private-client/')&&specifier.startsWith('./')){const file=specifier.slice(2);if(!Object.keys(PRIVATE_CLIENT_PATHS).includes('/'+file))return nextResolve(new URL('../public/'+file,new URL('../../',import.meta.url)).href,context);}
 return nextResolve(specifier,context);
}
