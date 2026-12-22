// Stable public URL independent of optional function-route metadata.
// Only the destination handler reads sessions and authorizes school Full access.
export function startupSummaryRewrite(request){
 if(!['GET','HEAD'].includes(request.method))return null;
 const url=new URL(request.url);
 if(!['/soe-hq/startups','/soe-hq/startups/'].includes(url.pathname))return null;
 const target=new URL('/.netlify/functions/startup-summary',url.origin);
 target.search=url.search;
 return target;
}
