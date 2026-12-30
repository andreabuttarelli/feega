import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { newSid } from '../../packages/share-protocol/src/sid';
import { Audience, signToken } from '../../packages/share-protocol/src/token';
import { HOUR_S, LOOPBACK, SECRET, bootRelay, freePort, nowS, sleep, token, type Relay } from '../../relay/e2e/rig';
import { MIRRORS, ROOT, SCRATCH } from './paths';
import { TOOL_PATH } from './proc';
import { TEST_REPO } from './repo';

const OFFLINE_DIR = join(SCRATCH, 'offline');
const STATE_FILE = join(OFFLINE_DIR, 'rig.json');
const CLI = join(ROOT, 'npx/dist/cli.cjs');
const BOOT_WAIT_MS = 120_000;
const TICKET_S = 60;

export type OfflineState = { relayPort: number; sid: string; project: string; home: string };

export type MemberClaims = { sub: string; name: string; role: 'editor' | 'viewer' };

export const MEMBER: MemberClaims = { sub: 'ada-1', name: 'Ada', role: 'editor' };

const mirrorOf = (repo: string): string => join(MIRRORS, `${repo.replace('/', '__')}.git`);

const run = (command: string, args: string[], cwd: string): void => {
  execFileSync(command, args, { cwd, stdio: 'inherit', env: { ...process.env, PATH: TOOL_PATH } });
};

const DEV_PORT = /--port \d+/g;
const AUTHOR = ['-c', 'user.name=journey', '-c', 'user.email=journey@localhost'];

async function ownPort(project: string): Promise<void> {
  const manifest = join(project, 'package.json');
  writeFileSync(manifest, readFileSync(manifest, 'utf8').replace(DEV_PORT, `--port ${await freePort()}`));
  run('git', [...AUTHOR, 'commit', '--quiet', '-am', 'Use a free port'], project);
}

async function freshProject(): Promise<string> {
  const project = join(OFFLINE_DIR, 'project');
  rmSync(project, { recursive: true, force: true });
  run('git', ['clone', '--quiet', mirrorOf(TEST_REPO), project], OFFLINE_DIR);
  await ownPort(project);
  run('npm', ['install', '--no-audit', '--no-fund', '--loglevel=error'], project);

  return project;
}

export const authUrl = (state: OfflineState, who: MemberClaims): Promise<string> =>
  signToken({ sid: state.sid, role: who.role, sub: who.sub, org: 'org-1', exp: nowS() + TICKET_S, sx: nowS() + HOUR_S, name: who.name, aud: Audience.Auth }, SECRET).then(
    (ticket) => `http://${state.sid}.localhost:${state.relayPort}/__feega/auth?${new URLSearchParams({ token: ticket, next: '/' })}`
  );

export type Host = { stop: () => void; log: () => string };

export async function startHost(state: OfflineState): Promise<Host> {
  const hostToken = await token(state.sid, 'host', 'host-1', 'Feega Cloud');
  const lines: string[] = [];
  const cli: ChildProcess = spawn(process.execPath, [CLI, '--no-open', state.project], {
    cwd: state.project,
    env: {
      ...process.env,
      PATH: TOOL_PATH,
      HOME: state.home,
      FEEGA_TELEMETRY: '0',
      DO_NOT_TRACK: '1',
      FEEGA_SHARE_SID: state.sid,
      FEEGA_SHARE_HOST_TOKEN: hostToken,
      FEEGA_SHARE_URL: `http://${state.sid}.localhost:${state.relayPort}`,
      FEEGA_SHARE_EXPIRES_AT: new Date(Date.now() + HOUR_S * 1000).toISOString(),
      FEEGA_CLOUD_PROJECT: 'proj-1',
      FEEGA_RELAY_URL: `ws://${LOOPBACK}:${state.relayPort}/host`,
      FEEGA_WEB_URL: process.env.RIG_WEB_URL ?? 'http://web.test'
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true
  });
  cli.stdout?.on('data', (chunk) => lines.push(String(chunk)));
  cli.stderr?.on('data', (chunk) => lines.push(String(chunk)));
  const deadline = Date.now() + BOOT_WAIT_MS;
  while (!lines.join('').includes('share') && Date.now() < deadline) {
    await sleep(300);
  }

  return { stop: () => void (cli.pid && cli.exitCode === null && process.kill(-cli.pid, 'SIGTERM')), log: () => lines.join('') };
}

export async function startRig(): Promise<{ state: OfflineState; relay: Relay; host: Host }> {
  mkdirSync(OFFLINE_DIR, { recursive: true });
  const relay = await bootRelay();
  const state: OfflineState = { relayPort: relay.port, sid: newSid(), project: await freshProject(), home: mkdtempSync(join(OFFLINE_DIR, 'home-')) };
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
  const host = await startHost(state);

  return { state, relay, host };
}

export const readState = (): OfflineState => JSON.parse(readFileSync(STATE_FILE, 'utf8')) as OfflineState;

export const hasRig = (): boolean => existsSync(STATE_FILE);

export const keepRigFor = async (minutes: number): Promise<void> => void (await sleep(minutes * 60_000));
