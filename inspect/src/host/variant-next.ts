import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, symlink } from 'node:fs/promises';
import { connect } from 'node:net';
import { dirname, join } from 'node:path';
import { corepackWanted } from './corepack-bin';
import { childEnvOf } from './child-env';
import { LAUNCHER_DIR, freePort, stopGroup } from './dev-server';
import { endWithEngine } from './process-tree';
import { launchableOf } from './manager-run';
import { readyBudgetMs } from './ready-budget';
import { syncOverlay, removeOverlay } from './variant-overlay';
import { realPorts } from '@feega/dev-run/tool-path';
import { Framework, type RunPlan } from '@feega/dev-run/run-plan';

const HOST = '127.0.0.1';
const NEXT_PRELOAD = 'next-preload.cjs';
const PORT_FLAG = '-p';
const SCRIPT_SEPARATOR = '--';
const RUN_VERB = 'run';
const POLL_MS = 250;
const TAIL_CHARS = 2000;

export type NextPreview = { url: string; sync: () => Promise<void>; close: () => void };

export function portedDev(dev: string[], port: number): string[] {
  const at = dev.indexOf(PORT_FLAG);
  if (at >= 0) {
    return dev.map((part, i) => (i === at + 1 ? String(port) : part));
  }
  const viaScript = dev.includes(RUN_VERB) && !dev.includes(SCRIPT_SEPARATOR);

  return [...dev, ...(viaScript ? [SCRIPT_SEPARATOR] : []), PORT_FLAG, String(port)];
}

const listening = (port: number): Promise<boolean> =>
  new Promise((resolve) => {
    const socket = connect(port, HOST);
    socket.once('connect', () => (socket.destroy(), resolve(true)));
    socket.once('error', () => resolve(false));
  });

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function linkModules(root: string, plan: RunPlan, overlay: string): Promise<void> {
  const source = join(root, plan.appDir, 'node_modules');
  if (plan.appDir === '' || !existsSync(source)) {
    return;
  }
  const target = join(overlay, plan.appDir, 'node_modules');
  await mkdir(dirname(target), { recursive: true });
  await symlink(source, target, 'dir').catch(() => undefined);
}

type Child = ReturnType<typeof spawn>;

async function listeningWithin(port: number, child: Child, budgetMs: number, tail: () => string): Promise<void> {
  const until = Date.now() + budgetMs;
  while (Date.now() < until) {
    if (child.exitCode !== null) {
      throw new Error(`The variant preview stopped: ${tail().trim().split('\n').slice(-3).join(' ')}`);
    }
    if (await listening(port)) {
      return;
    }
    await pause(POLL_MS);
  }
  throw new Error('The variant preview did not start in time');
}

export async function nextPreview(root: string, plan: RunPlan, id: string): Promise<NextPreview> {
  const overlay = await syncOverlay(root, id);
  await linkModules(root, plan, overlay);
  const port = await freePort();
  const preload = join(root, plan.appDir, LAUNCHER_DIR, NEXT_PRELOAD);
  const base: NodeJS.ProcessEnv = { ...childEnvOf(process.env), ...plan.env, PORT: String(port) };
  const run = launchableOf(portedDev(plan.dev, port), base, realPorts, corepackWanted(join(overlay, plan.appDir)));
  if ('absent' in run) {
    throw new Error(`The variant preview needs ${run.absent}`);
  }
  const [bin, ...args] = run.argv;
  const child = spawn(bin, args, { cwd: join(overlay, plan.appDir), env: { ...base, ...run.env, NODE_OPTIONS: `${base.NODE_OPTIONS ?? ''} --require ${preload}`.trim() }, shell: process.platform === 'win32', detached: process.platform !== 'win32' });
  endWithEngine(child);
  let tail = '';
  const keep = (chunk: Buffer) => void (tail = (tail + String(chunk)).slice(-TAIL_CHARS));
  child.stdout?.on('data', keep);
  child.stderr?.on('data', keep);
  child.once('exit', () => void removeOverlay(root, id));
  const close = () => stopGroup(child);
  try {
    await listeningWithin(port, child, readyBudgetMs(Framework.Next), () => tail);
  } catch (error) {
    close();
    throw error;
  }

  return { url: `http://${HOST}:${port}/`, sync: async () => void (await syncOverlay(root, id)), close };
}
