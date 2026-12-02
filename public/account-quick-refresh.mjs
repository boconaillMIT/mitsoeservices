import {publishReportFunding} from './report-links.mjs';
const ORIGIN='http://127.0.0.1:8767',PROTOCOL='soe-reports-v1',ENDPOINT='/.netlify/functions/account-quick-refresh';
export function installQuickRefresh(doc=document,win=window){
 const advanced=doc.querySelector('a[href*="refresh=1"]');if(!advanced)return;
 const box=doc.createElement('section'),button=doc.createElement('button'),status=doc.createElement('p'),details=doc.createElement('details'),summary=doc.createElement('summary');
 button.type='button';button.textContent='Refresh balances and commitments';status.setAttribute('role','status');status.textContent='Keeps existing spending estimates. Requires this computer to be on MIT/VPN.';summary.textContent='Advanced refresh options';
 advanced.before(box);details.append(summary,advanced);box.append(button,status,details);
 button.addEventListener('click',()=>{
  if(button.disabled)return;
  const nonce=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join(''),popup=win.open(ORIGIN+'/hosted-report-bridge?mode=quick-refresh','soe-quick-'+nonce,'popup,width=680,height=460');
  if(!popup){status.textContent='Allow the local refresh window for this site, then try again.';return;}
  button.disabled=true;status.textContent='Connecting to the background worker…';let ticket,ready=false,sent=false,finished=false;
  const post=async body=>{const r=await fetch(ENDPOINT,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});let data;try{data=await r.json();}catch{throw Error(r.status===401?'Your MIT sign-in expired. Sign in again, then click Refresh.':'The refresh service is unavailable. The saved report is still available.');}if(!r.ok)throw Error(data.error||'The refresh failed.');return data;};
  const cleanup=()=>{finished=true;clearInterval(hello);clearTimeout(timeout);clearTimeout(connectionTimeout);win.removeEventListener('message',receive);popup.close();button.disabled=false;};
  const fail=error=>{if(finished)return;cleanup();status.textContent=error.message;};
  const send=()=>{if(finished||sent||!ready||!ticket)return;sent=true;clearInterval(hello);status.textContent='Refreshing balances, commitments and the prior-year comparison. Existing estimates are being kept…';popup.postMessage({protocol:PROTOCOL,nonce,type:'request',id:nonce,payload:{action:'quick-refresh',nonce,...ticket}},ORIGIN);};
  const receive=async event=>{
   const data=event.data;if(event.source!==popup||event.origin!==ORIGIN||!data||data.protocol!==PROTOCOL||data.nonce!==nonce)return;
   if(data.type==='waiting'){ready=true;clearTimeout(connectionTimeout);send();return;}
   if(data.type!=='response'||data.id!==nonce||!sent)return;
   if(data.error){fail(Error(data.error));return;}
   try{status.textContent='Publishing the refreshed report…';await post({action:'publish',...ticket,result:data.result});await publishReportFunding(data.result);cleanup();win.location.reload();}catch(error){fail(error);}
  };
  win.addEventListener('message',receive);
  const hello=setInterval(()=>{if(popup.closed){fail(Error('The refresh window closed before completion.'));return;}popup.postMessage({protocol:PROTOCOL,nonce,type:'hello'},ORIGIN);},400);
  const timeout=setTimeout(()=>fail(Error(ready?'The refresh timed out. The previous report is unchanged. Check MIT/VPN and try again.':'The background worker is not responding on this computer. Start Open-Worker.cmd once, then try this button again.')),300000);
  const connectionTimeout=setTimeout(()=>{if(!ready)fail(Error('The background worker is not responding on this computer. Start Open-Worker.cmd once, then try this button again.'));},10000);
  post({action:'ticket',nonce}).then(value=>{ticket=value;send();}).catch(fail);
 });
}
