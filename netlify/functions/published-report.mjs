import {handler} from '../../src/published-report.mjs';
import policy from '../../src/policy.cjs';
import {eventFrom,responseFrom} from '../../src/http.mjs';
import {addReportAccountLinks} from '../../src/report-account-links.mjs';
export default (request,context)=>policy.withPolicyContext(context,async()=>{
 const event=eventFrom(request);if(request.method==='POST')event.body=await request.text();const response=await handler(event);
 if(request.method==='GET'&&response.statusCode===200){const data=JSON.parse(response.body);try{data.result=await addReportAccountLinks(data.result);}catch{data.quickbase_account_links_unavailable=true;}response.body=JSON.stringify(data);}
 return responseFrom(response);
});
