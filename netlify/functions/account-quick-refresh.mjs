import {handler} from '../../src/account-quick-refresh.mjs';
import {eventFrom,responseFrom} from '../../src/http.mjs';
import policy from '../../src/policy.cjs';
export default(request,context)=>policy.withPolicyContext(context,async()=>{const event=eventFrom(request);if(request.method==='POST')event.body=await request.text();return responseFrom(await handler(event));});
