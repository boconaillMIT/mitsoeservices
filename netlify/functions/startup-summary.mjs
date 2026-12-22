import {handler} from '../../src/startup-summary.mjs';
import policy from '../../src/policy.cjs';
import {eventFrom,responseFrom} from '../../src/http.mjs';
export default (request,context)=>policy.withPolicyContext(context,async()=>responseFrom(await handler(eventFrom(request))));
// Standard function endpoint; stable public URL is resolved by shared routing.
