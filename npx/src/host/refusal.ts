import { randomBytes } from 'node:crypto';
import { request as plain } from 'node:http';
import { request as secure } from 'node:https';

const KEY_BYTES = 16;
const PROBE_MS = 5000;
const RUNS_ON_BUN = 'Bun' in globalThis;

const httpOf = (relay: string) => relay.replace(/^ws/, 'http');

const upgradeHeaders = (token: string) => ({
  authorization: `Bearer ${token}`,
  connection: 'Upgrade',
  upgrade: 'websocket',
  'sec-websocket-version': '13',
  'sec-websocket-key': randomBytes(KEY_BYTES).toString('base64')
});

const askFetch = async (url: string, token: string): Promise<number | undefined> => (await fetch(url, { headers: upgradeHeaders(token), signal: AbortSignal.timeout(PROBE_MS) })).status;

const askNode = (url: string, token: string): Promise<number | undefined> =>
  new Promise((resolve, reject) => {
    const probe = (url.startsWith('https:') ? secure : plain)(url, { headers: upgradeHeaders(token), timeout: PROBE_MS });
    probe.on('response', (response) => (response.resume(), resolve(response.statusCode)));
    probe.on('upgrade', (response, socket) => (socket.destroy(), resolve(response.statusCode)));
    probe.on('timeout', () => probe.destroy(new Error('timeout')));
    probe.on('error', reject);
    probe.end();
  });

export const refusalStatus = (relay: string, token: string): Promise<number | undefined> => (RUNS_ON_BUN ? askFetch : askNode)(httpOf(relay), token).catch(() => undefined);
