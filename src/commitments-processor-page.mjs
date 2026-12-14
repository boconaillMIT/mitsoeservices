import processorHelp from './commitments-processor-help.mjs';
import access from './access.cjs';
import {hubLayout} from './unit-hub.mjs';
const columns=[['title','Commitment'],['recipient','Commitment person'],['department','DLC'],['start_year','Start FY'],['total','Total committed'],['paid','Paid · Actual'],['remaining','Remaining commitment'],['scheduled','Scheduled · Projected'],['status','Status']];
export function createProcessorPage(authorize=access.authorize){return async event=>{
 if(event.httpMethod!=='GET')return {statusCode:405,headers:access.noStore,body:'GET required.'};
 const auth=await authorize(event,{scope:'school',minimum:'write',audience:'full'});
 if(auth.statusCode===401)return {statusCode:302,headers:{...access.noStore,Location:'/.netlify/functions/auth-login?returnTo='+encodeURIComponent('/soe-hq/commitments-processor')},body:''};
 if(!auth.user)return auth;
 const body=`<p><a href="/soe-hq">← SoE HQ</a> · <a href="/soe-hq/commitments">Existing commitments &amp; payments report</a></p>
 ${processorHelp}
 <section class="card cp-intro"><div><h2>Find a commitment</h2><p>All QuickBase commitments, with their linked payment schedules. Search by name, person, DLC, account or document reference.</p></div><button id="cp-refresh" type="button">Refresh from QuickBase</button></section>
 <p id="cp-status" role="status" aria-live="polite">Loading commitments…</p><p id="cp-checked" class="small"></p>
 <section class="card" id="cp-preparation" hidden aria-labelledby="cp-preparation-title"><div class="cp-toolbar"><h2 id="cp-preparation-title">Prepare payment</h2><button id="cp-close-preparation" type="button">Close</button></div><p id="cp-preparation-context"></p><label>Scheduled payment<select id="cp-preparation-payment"></select></label><p id="cp-preparation-status" role="status"></p><p id="cp-suggestion-status" role="status"></p><button id="cp-suggestion-retry" type="button">Reload account suggestions</button><div id="cp-suggestion-anchor"></div><label>Payment details to use in MIT<textarea id="cp-preparation-text" rows="12" readonly></textarea></label><div class="cp-toolbar"><button id="cp-copy-preparation" type="button">Copy payment details</button><a id="cp-open-jv" class="desktop" target="_blank" rel="noopener noreferrer">Open Atlas JV →</a><a id="cp-open-btr" class="desktop" target="_blank" rel="noopener noreferrer">Open BTR →</a></div><p class="small">Complete and submit the transaction in MIT. Opening a form does not make a payment or change its QuickBase status.</p></section>
 <section class="card"><form id="cp-filters" class="cp-filters">
 <label class="cp-search">Search<input id="cp-search" type="search" placeholder="Commitment, person, account, reference…" maxlength="200"></label>
 <label>Commitment person<input id="cp-recipient" type="search" placeholder="Filter commitment person" maxlength="200"></label>
 <label>DLC<select id="cp-department"><option value="">All DLCs</option></select></label>
 <label>Payment fiscal year<select id="cp-payment-year"><option value="">All payment years</option></select></label>
 <label>Commitment start FY<select id="cp-start-year"><option value="">All start years</option></select></label>
 <label>Status<select id="cp-source-status"><option value="">All statuses</option><option value="open">Active + Pending</option></select></label>
 <label>Direction<select id="cp-direction"><option value="">Incoming + Outgoing</option><option>Outgoing</option><option>Incoming</option></select></label>
 <label>Amount to filter<select id="cp-amount-basis"><option value="total">Total committed</option><option value="remaining">Remaining commitment</option><option value="paid">Paid · Actual</option></select></label>
 <label>Minimum $<input id="cp-min" type="number" step="0.01"></label><label>Maximum $<input id="cp-max" type="number" step="0.01"></label>
 <button id="cp-clear" type="button">Clear filters</button></form></section>
 <div id="cp-summary" class="cp-summary"></div><p class="small">Commitment totals and paid amounts cover all years. The payment-year filter selects commitments with payments in that year; it does not divide a multi-year commitment. Actual means paid and is excluded from scheduled Projected amounts. Incoming and outgoing totals are kept separate.</p>
 <section class="card"><div class="cp-toolbar"><h2 id="cp-results-title">Commitments</h2><button id="cp-export" disabled>Download matching CSV</button></div><p>Click a column heading to sort. Expand a commitment to see its payment records.</p>
 <div class="cp-scroll" tabindex="0" role="region" aria-label="Commitments and payment records"><table id="cp-table"><thead><tr>${columns.map(([key,label])=>`<th aria-sort="none"><button type="button" data-sort="${key}">${label}</button></th>`).join('')}<th>Payments / details</th></tr></thead><tbody id="cp-rows"></tbody></table></div>
 <div class="cp-pagination"><button id="cp-prev" disabled>Previous</button><span id="cp-page"></span><button id="cp-next" disabled>Next</button></div></section>
 <p class="small" id="cp-review"></p>`;
 return {statusCode:200,headers:{...access.noStore,'Content-Type':'text/html; charset=utf-8'},body:hubLayout('Commitments processor',body,auth.canManage,'',auth.admin,auth.schoolAccess,auth.navigation,'<link rel="stylesheet" href="/commitments-processor.css"><script type="module" src="/commitments-processor.js"></script>')};
};}
export const handler=createProcessorPage();
