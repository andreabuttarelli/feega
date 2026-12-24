import { spawn } from 'node:child_process';
import { closeSync, existsSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, SCRATCH, type Port, urlOf } from './paths';
import { logOf, TOOL_PATH, waitFor } from './proc';

const QUICK_TUNNEL_URL = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/;
const TUNNEL_TIMEOUT_MS = 90_000;
const TUNNELS_FILE = join(SCRATCH, 'tunnels.json');

interface KeptTunnel {
  url: string;
  pid: number;
}

type Kept = Record<string, KeptTunnel>;

const readKept = (): Kept => {
  if (!existsSync(TUNNELS_FILE)) {
    return {};
  }

  return JSON.parse(readFileSync(TUNNELS_FILE, 'utf8')) as Kept;
};

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);

    return true;
  } catch {
    return false;
  }
};

function spawnTunnel(name: string, port: Port): number {
  const out = openSync(logOf(name), 'w');
  const child = spawn('cloudflared', ['tunnel', '--no-autoupdate', '--metrics', '127.0.0.1:0', '--url', urlOf(port)], {
    cwd: ROOT,
    env: { ...process.env, PATH: TOOL_PATH },
    stdio: ['ignore', out, out],
    detached: true,
  });
  closeSync(out);
  child.unref();

  return child.pid ?? 0;
}

async function createTunnel(name: string, port: Port): Promise<KeptTunnel> {
  const pid = spawnTunnel(name, port);
  let url = '';
  try {
    await waitFor(name, async () => {
      url = readFileSync(logOf(name), 'utf8').match(QUICK_TUNNEL_URL)?.[0] ?? '';

      return url !== '';
    }, TUNNEL_TIMEOUT_MS);
  } catch (error) {
    alive(pid) && process.kill(pid, 'SIGTERM');
    throw error;
  }

  return { url, pid };
}

export async function openTunnel(name: string, port: Port): Promise<string> {
  const known = readKept()[name];
  if (known && alive(known.pid)) {
    return known.url;
  }

  const created = await createTunnel(name, port);
  writeFileSync(TUNNELS_FILE, JSON.stringify({ ...readKept(), [name]: created }, null, 2));

  return created.url;
}

export function closeTunnels(): string[] {
  const kept = Object.entries(readKept()).filter(([, tunnel]) => alive(tunnel.pid));
  kept.forEach(([, tunnel]) => process.kill(tunnel.pid, 'SIGTERM'));
  writeFileSync(TUNNELS_FILE, '{}');

  return kept.map(([name]) => name);
}

export const wssOf = (httpsUrl: string): string => httpsUrl.replace(/^https:/, 'wss:');
