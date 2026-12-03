import access from './access.cjs';
import {reportStore} from './published-report.mjs';
import {OWNER,readAccountAlert} from './account-change-alerts.mjs';
export function createAccountAlertsHandler({authorize=access.authorize,store=reportStore,read=readAccountAlert}={}){return async event=>{
 const reply=(statusCode,data)=>({statusCode,headers:{...access.noStore,'Content-Type':'application/json'},body:JSON.stringify(data)});
 if(event.httpMethod!=='GET')return reply(405,{error:'GET required.'});const auth=await authorize(event,{scope:'school',minimum:'admin'});if(!auth.user)return auth;if(auth.kerberos!==OWNER)return reply(403,{error:'These account alerts are private to Brian.'});
 try{const s=await store(),id=event.queryStringParameters?.id||null;if(id&&!/^[a-f0-9]{64}$/.test(id))return reply(400,{error:'Invalid account alert link.'});const record=await read(s,id);if(id&&!record)return reply(404,{error:'This account-change report is unavailable.'});const config=await s.get('account-alert-config:'+OWNER,{type:'json'});return reply(200,{enabled:config?.enabled===true,rules:config?.rules||null,record});}catch{return reply(503,{error:'Account changes could not be verified.'});}
};}
export const handler=createAccountAlertsHandler();
