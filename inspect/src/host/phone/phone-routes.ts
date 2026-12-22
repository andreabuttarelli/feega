import type { IncomingMessage, ServerResponse } from 'node:http';
import { renderSVG } from 'uqr';
import type { PairingOffer, PhoneServer } from './phone-server';

const HTTP_OK = 200;
const HTTP_FORBIDDEN = 403;
const HTTP_UNAVAILABLE = 503;
const HTTP_BAD_REQUEST = 400;
const JSON_TYPE = { 'content-type': 'application/json' };
const HTML_TYPE = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' };
const BODY_LIMIT = 4096;

export const pairingPayload = (offer: PairingOffer) => {
  const query = new URLSearchParams({ host: offer.host, port: String(offer.port), token: offer.token, hk: offer.hostKey, hid: offer.hostId, local: offer.local, label: offer.label });

  return `feega://pair?${query}`;
};

const stateOf = (phone: PhoneServer) => {
  const offer = phone.offer();
  const devices = phone.devices().map(({ id, name, pairedAt, lastUsedAt }) => ({ id, name, pairedAt, lastUsedAt }));

  return offer ? { offer, payload: pairingPayload(offer), svg: renderSVG(pairingPayload(offer)), devices } : { offer: null, devices };
};

const pageOf = (base: string) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pair a phone</title>
<style>body{font:15px system-ui;background:#181818;color:#ccc;margin:0;display:grid;place-items:center;min-height:100vh}main{max-width:360px;width:100%;padding:24px;display:grid;gap:16px}label{display:flex;gap:10px;align-items:center;font-weight:600}#qr svg{width:100%;background:#fff;padding:12px;border-radius:12px;box-sizing:border-box}p{margin:0;color:#999}ul{list-style:none;margin:0;padding:0;display:grid;gap:8px}li{display:flex;justify-content:space-between;gap:12px;align-items:center;background:#222;border-radius:10px;padding:10px 12px}li span small{display:block;color:#888}button{font:inherit;color:#ccc;background:#333;border:0;border-radius:8px;padding:6px 10px;cursor:pointer}</style>
<main><label><input id="allow" type="checkbox"> Allow a new phone</label><p id="hint"></p><div id="qr"></div><h3 style="margin:0;font-size:14px">Paired phones</h3><ul id="devices"></ul></main>
<script>
const base=${JSON.stringify(base)},allow=document.getElementById('allow'),qr=document.getElementById('qr'),hint=document.getElementById('hint'),list=document.getElementById('devices');
const when=t=>t?new Date(t).toLocaleString():'never';
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const show=s=>{allow.checked=!!s.offer;qr.innerHTML=s.svg||'';hint.textContent=s.offer?'Scan with Feega on your phone. Same Wi-Fi. The code works once.':(s.error||'Off. No new phone can pair.');
list.innerHTML=(s.devices||[]).map(d=>'<li><span>'+esc(d.name)+'<small>Last used '+when(d.lastUsedAt)+'</small></span><button data-id="'+esc(d.id)+'">Remove</button></li>').join('')||'<li><span>No phone paired.</span></li>'};
const load=()=>fetch(base+'/state').then(r=>r.json()).then(show);
load();setInterval(load,4000);
allow.onchange=()=>fetch(base+(allow.checked?'/enable':'/disable'),{method:'POST'}).then(r=>r.json()).then(show);
list.onclick=e=>{const id=e.target.dataset&&e.target.dataset.id;id&&fetch(base+'/remove',{method:'POST',body:JSON.stringify({id})}).then(r=>r.json()).then(show)};
</script>`;

const bodyOf = async (request: IncomingMessage): Promise<{ id?: unknown }> => {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of request) {
    size += (part as Buffer).length;
    if (size > BODY_LIMIT) {
      return {};
    }
    parts.push(part as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(parts).toString('utf8'));
  } catch {
    return {};
  }
};

const CHANGES = new Set(['/enable', '/disable', '/remove']);

export function phoneRoutes(phone: PhoneServer, base: string) {
  const json = (response: ServerResponse, status: number, body: unknown) => response.writeHead(status, JSON_TYPE).end(JSON.stringify(body));

  const handle = async (request: IncomingMessage, response: ServerResponse, sameOrigin: boolean): Promise<boolean> => {
    const path = new URL(request.url ?? '/', 'http://x').pathname.slice(base.length);
    if (request.method === 'GET' && path === '') {
      response.writeHead(HTTP_OK, HTML_TYPE).end(pageOf(base));
      return true;
    }
    if (request.method === 'GET' && path === '/state') {
      json(response, HTTP_OK, stateOf(phone));
      return true;
    }
    if (request.method !== 'POST' || !CHANGES.has(path)) {
      return false;
    }
    if (!sameOrigin) {
      json(response, HTTP_FORBIDDEN, { error: 'Not from this page.' });
      return true;
    }
    if (path === '/disable') {
      await phone.closePairing();
      json(response, HTTP_OK, stateOf(phone));
      return true;
    }
    if (path === '/remove') {
      const { id } = await bodyOf(request);
      if (typeof id !== 'string') {
        json(response, HTTP_BAD_REQUEST, { error: 'Which phone?' });
        return true;
      }

      await phone.remove(id);
      json(response, HTTP_OK, stateOf(phone));
      return true;
    }

    try {
      await phone.openPairing();
      json(response, HTTP_OK, stateOf(phone));
    } catch (error) {
      json(response, HTTP_UNAVAILABLE, { offer: null, devices: stateOf(phone).devices, error: (error as Error).message });
    }

    return true;
  };

  return { handle, close: () => phone.close() };
}
