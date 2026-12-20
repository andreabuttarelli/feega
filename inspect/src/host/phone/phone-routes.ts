import type { IncomingMessage, ServerResponse } from 'node:http';
import { renderSVG } from 'uqr';
import type { PhoneServer } from './phone-server';

const HTTP_OK = 200;
const HTTP_FORBIDDEN = 403;
const HTTP_UNAVAILABLE = 503;
const JSON_TYPE = { 'content-type': 'application/json' };
const HTML_TYPE = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' };

export const pairingPayload = (offer: { host: string; port: number; token: string }) =>
  `feega://pair?host=${offer.host}&port=${offer.port}&token=${offer.token}`;

const stateOf = (phone: PhoneServer) => {
  const offer = phone.offer();

  return offer ? { offer, payload: pairingPayload(offer), svg: renderSVG(pairingPayload(offer)) } : { offer: null };
};

const pageOf = (base: string) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pair a phone</title>
<style>body{font:15px system-ui;background:#181818;color:#ccc;margin:0;display:grid;place-items:center;min-height:100vh}main{max-width:360px;padding:24px;display:grid;gap:16px}label{display:flex;gap:10px;align-items:center;font-weight:600}#qr svg{width:100%;background:#fff;padding:12px;border-radius:12px;box-sizing:border-box}p{margin:0;color:#999}</style>
<main><label><input id="allow" type="checkbox"> Allow phone</label><p id="hint">Off. Your phone cannot reach this computer.</p><div id="qr"></div></main>
<script>
const base=${JSON.stringify(base)},allow=document.getElementById('allow'),qr=document.getElementById('qr'),hint=document.getElementById('hint');
const show=s=>{allow.checked=!!s.offer;qr.innerHTML=s.svg||'';hint.textContent=s.offer?'Scan with Feega on your phone. Same Wi-Fi. The code works once.':(s.error||'Off. Your phone cannot reach this computer.')};
fetch(base+'/state').then(r=>r.json()).then(show);
allow.onchange=()=>fetch(base+(allow.checked?'/enable':'/disable'),{method:'POST'}).then(r=>r.json()).then(show);
</script>`;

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
    if (request.method !== 'POST' || (path !== '/enable' && path !== '/disable')) {
      return false;
    }
    if (!sameOrigin) {
      json(response, HTTP_FORBIDDEN, { error: 'Not from this page.' });
      return true;
    }
    if (path === '/disable') {
      await phone.disable();
      json(response, HTTP_OK, stateOf(phone));
      return true;
    }

    try {
      await phone.enable();
      json(response, HTTP_OK, stateOf(phone));
    } catch (error) {
      json(response, HTTP_UNAVAILABLE, { offer: null, error: (error as Error).message });
    }

    return true;
  };

  return { handle, close: () => phone.disable() };
}
