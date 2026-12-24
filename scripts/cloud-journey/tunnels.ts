import { readFileSync } from 'node:fs';
import { ROOT, type Port, urlOf } from './paths';
import { logOf, startOwned, waitFor } from './proc';

const QUICK_TUNNEL_URL = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/;
const TUNNEL_TIMEOUT_MS = 60_000;

export async function openTunnel(name: string, port: Port): Promise<string> {
  startOwned(name, 'cloudflared', ['tunnel', '--no-autoupdate', '--metrics', '127.0.0.1:0', '--url', urlOf(port)], { cwd: ROOT });
  let found = '';
  await waitFor(name, async () => {
    found = readFileSync(logOf(name), 'utf8').match(QUICK_TUNNEL_URL)?.[0] ?? '';

    return found !== '';
  }, TUNNEL_TIMEOUT_MS);

  return found;
}

export const wssOf = (httpsUrl: string): string => httpsUrl.replace(/^https:/, 'wss:');
