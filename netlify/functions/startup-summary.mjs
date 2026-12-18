import {handler} from '../../src/startup-summary.mjs';
import policy from '../../src/policy.cjs';
import {eventFrom,responseFrom} from '../../src/http.mjs';
export default (request,context)=>policy.withPolicyContext(context,async()=>responseFrom(await handler(eventFrom(request))));
export const config={path:['/soe-hq/startups','/soe-hq/startups/']};
