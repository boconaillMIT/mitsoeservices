import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {decorateHtml} from './src/site-standards.mjs';
import middleware from './netlify/edge-functions/site-standards.js';

const page='<!doctype html><html lang="en"><head><title>Example</title></head><body><aside>Menu</aside><main><h1>Example</h1><form><input name="note" value="saved"></form></main></body></html>';
test('all file-based page templates receive branding, footer links and a keyboard skip target without replacing content',()=>{
 const templates=['public','src'].flatMap(dir=>readdirSync(dir).filter(f=>f.endsWith('.html')).map(f=>dir+'/'+f));
 for(const file of templates){const source=readFileSync(file,'utf8');if(!/<main\b/i.test(source))continue;const html=decorateHtml(source);
  assert.match(html,/href="mailto:oconaill@mit.edu"/);assert.match(html,/href="https:\/\/accessibility.mit.edu\/"/);
  assert.match(html,/Massachusetts Institute of Technology/);assert.match(html,/src="\/mit-logo.svg"/);
  assert.match(html,/class="mit-skip-link"/);assert.equal(decorateHtml(html),html);
 }
 const h=decorateHtml(page);assert.ok(h.includes('<input name="note" value="saved">'));assert.match(h,/<main tabindex="-1" id="mit-main-content">/);
 assert.match(decorateHtml(page.replace('<main>','<main id="existing">')),/href="#existing"/);
});
test('middleware preserves authorization, redirects, JSON, downloads, cookies, CSP and private cache controls',async()=>{
 for(const response of [new Response(null,{status:302,headers:{location:'/login'}}),new Response('denied',{status:403}),new Response('{"data":"private"}',{headers:{'Content-Type':'application/json'}}),new Response(page,{headers:{'Content-Type':'text/html','Content-Disposition':'attachment; filename=report.html'}})]){
  const returned=await middleware(new Request('https://example.mit.edu/page'),{next:async()=>response});assert.equal(returned,response);
 }
 let called=false;await middleware(new Request('https://example.mit.edu/api',{method:'POST',body:'untouched'}),{next:async()=>{called=true;}});assert.equal(called,false);
 const response=await middleware(new Request('https://example.mit.edu/page'),{next:async()=>new Response(page,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Set-Cookie':'session=example; Secure; HttpOnly','Content-Security-Policy':"default-src 'self'",'Content-Length':'1','ETag':'old'}})});
 assert.equal(response.headers.get('cache-control'),'no-store');assert.match(response.headers.get('set-cookie'),/HttpOnly/);assert.equal(response.headers.get('content-security-policy'),"default-src 'self'");assert.equal(response.headers.get('etag'),null);assert.equal(response.headers.get('content-length'),null);assert.match(await response.text(),/data-mit-site-footer/);
});
