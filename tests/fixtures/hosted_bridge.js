'use strict';
(() => {
  const allowedOrigin = 'https://mitsoeservices.netlify.app';
  const status = document.querySelector('#bridge-status');
  const connect = document.querySelector('#connect');
  const disconnect = document.querySelector('#disconnect');
  const csrf = document.querySelector('meta[name="csrf-token"]').content;
  const opener = window.opener;
  let nonce = null;
  let connected = false;
  let busy = false;
  const reply = message => opener?.postMessage({...message, protocol: 'soe-reports-v1', nonce}, allowedOrigin);
  window.addEventListener('message', async event => {
    if (!opener || event.source !== opener || event.origin !== allowedOrigin) return;
    const data = event.data;
    if (!data || data.protocol !== 'soe-reports-v1') return;
    if (data.type === 'hello' && typeof data.nonce === 'string' && /^[a-f0-9]{64}$/.test(data.nonce)) {
      if (nonce && nonce !== data.nonce) return;
      nonce = data.nonce;
      connect.disabled = connected;
      if (!connected) status.textContent = 'The verified Netlify origin is requesting a connection. Choose Connect to allow it.';
      reply({type: connected ? 'connected' : 'waiting'});
      return;
    }
    if (!connected || data.nonce !== nonce || data.type !== 'request' || typeof data.id !== 'string') return;
    if (busy) { reply({type:'response', id:data.id, error:'A report operation is already running.'}); return; }
    const allowed = ['options', 'run', 'save', 'export'];
    if (!data.payload || !allowed.includes(data.payload.action)) return;
    busy = true;
    const requestNonce = nonce;
    try {
      const response = await fetch('/hosted-report-api', {method:'POST', credentials:'same-origin',
        headers:{'Content-Type':'application/json', 'X-CSRF-Token':csrf}, body:JSON.stringify(data.payload)});
      const result = await response.json();
      if (connected && nonce === requestNonce) reply({type:'response', id:data.id,
        ...(response.ok ? {result} : {error:result.error || 'Local report request failed.'})});
    } catch {
      if (connected && nonce === requestNonce) reply({type:'response', id:data.id, error:'The local worker is unavailable.'});
    } finally { busy = false; }
  });
  connect.addEventListener('click', () => {
    if (!nonce) return;
    connected = true; connect.disabled = true; disconnect.disabled = false;
    status.textContent = 'Connected. Keep this window open and return to the Netlify report page.';
    reply({type:'connected'});
  });
  disconnect.addEventListener('click', () => {
    reply({type:'disconnected'}); connected = false; nonce = null;
    connect.disabled = true; disconnect.disabled = true;
    status.textContent = 'Disconnected. Close this window; connect again from Netlify when needed.';
  });
})();
