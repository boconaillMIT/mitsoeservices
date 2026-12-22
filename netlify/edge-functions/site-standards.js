// Shared route resolution and presentation. The destination application authorizes every request.
// Never read credentials, change permissions, or cache HTML here.
import {startupSummaryRewrite} from '../../src/startup-summary-routing.mjs';
import {decorateHtml,startupSummaryNavigation,consolidateSettingsNavigation} from '../../src/site-standards.mjs';

export default async function siteStandards(request, context) {
  if (!['GET', 'HEAD'].includes(request.method)) return;
  const rewrite=startupSummaryRewrite(request);
  if(rewrite)return rewrite;
  const response = await context.next();
  if (request.method === 'HEAD' || !/^text\/html(?:;|$)/i.test(response.headers.get('content-type') || '') ||
      response.headers.has('content-disposition') || response.status < 200 || response.status >= 300) return response;
  const original = await response.text();
  const path = new URL(request.url).pathname;
  const body = consolidateSettingsNavigation(startupSummaryNavigation(decorateHtml(original),path),path);
  const headers = new Headers(response.headers);
  // The response body changed; transport validators must describe the new body.
  for (const name of ['content-length', 'content-encoding', 'etag', 'content-md5', 'digest']) headers.delete(name);
  return new Response(body, {status: response.status, statusText: response.statusText, headers});
}

export const config = {path: '/*', onError: 'bypass'};
