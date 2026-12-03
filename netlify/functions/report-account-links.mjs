import {createReportLinkHandler} from '../../src/report-link-data.mjs';
import policy from '../../src/policy.cjs';
import {eventFrom,responseFrom} from '../../src/http.mjs';
const handler=createReportLinkHandler();
export default (request,context)=>policy.withPolicyContext(context,async()=>{
 const event=eventFrom(request);if(request.method==='POST')event.body=await request.text();return responseFrom(await handler(event));
});
