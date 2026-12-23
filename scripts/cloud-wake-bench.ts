import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { Agent37Region, agent37Provider } from '../src/lib/server/cloud-sandbox/agent37-provider';
import { ENV_PRINT_ENV, REJOIN_BODY_ENV, appHintOf, bootstrapScript, hostRestart, lastRunWipe, rejoinScript } from '../src/lib/server/cloud-sandbox/bootstrap';
import { networkPolicyOf } from '../src/lib/server/cloud-sandbox/policy';
import { RunState } from '../src/lib/server/cloud-sandbox/provider';

const KEY = process.env.AGENT37_API_KEY ?? '';
const TEMPLATE = process.env.BENCH_TEMPLATE ?? 'feega-base-0-9-1-e';
const HOST_BUNDLE = process.env.BENCH_HOST_BUNDLE ?? '';
const HOST_FILE = '/vercel/feegahost/node_modules/feega/cli.cjs';
const TAG_APP = 'feega-bench';
const POLL_MS = 250;
const SPEND_LIMIT_MS = 20 * 60_000;
const SECOND_MS = 1000;
const HOUR_MS = 3_600_000;
const PRINT = 'bench-env-print';

const started = Date.now();
const lap = (since: number) => Date.now() - since;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const provider = agent37Provider({
  key: KEY,
  region: Agent37Region.Eu,
  template: TEMPLATE,
  nowMs: Date.now,
  http: async (url, init) => {
    const reply = await fetch(url, init);

    return { status: reply.status, json: () => reply.json() };
  }
});

const hostEnv = { FEEGA_DEBUG: '1', FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_NO_UPDATE: '1', [ENV_PRINT_ENV]: PRINT };

const sh = async (name: string, script: string) => (await provider.run(name, { cmd: 'bash', args: ['-c', script] })).stdout.trim();

async function until(label: string, done: () => Promise<boolean>): Promise<number> {
  const begun = Date.now();
  while (!(await done())) {
    if (Date.now() - started > SPEND_LIMIT_MS) {
      throw new Error(`spend limit reached while waiting for ${label}`);
    }
    await sleep(POLL_MS);
  }

  return lap(begun);
}

const stateIs = (name: string, state: RunState) => async () => (await provider.view(name)).state === state;

const siteUp = (name: string) => async () => Number(await sh(name, "grep -c 'feega: site settled' /vercel/feega.log 2>/dev/null || true")) > 0;

const pageProbe = "port=$(grep -o 'app on http://[^ ]*' /vercel/feega.log | grep -oE '[0-9]+/?$' | tr -d / | head -n 1); curl -s -o /dev/null -w '%{time_total} %{http_code}' --max-time 60 http://127.0.0.1:$port/";

const pageMs = async (name: string) => Math.round(Number.parseFloat((await sh(name, pageProbe)).split(' ')[0]) * SECOND_MS);

const report = (label: string, data: Record<string, unknown>) => console.log(JSON.stringify({ event: 'bench', label, ...data }));

async function firstOpen(name: string, repo: string, sha: string, appDir: string | null, slug: string): Promise<void> {
  await provider.create({ name, tags: { app: TAG_APP }, timeoutMs: HOUR_MS, networkPolicy: networkPolicyOf({ github: null }) });
  await until('running', stateIs(name, RunState.Running));

  const script = bootstrapScript({ repo, sha, hostPackage: 'feega@0.9.1', appDir, appHint: appHintOf(slug) }).replaceAll('feega: share live', 'Open Feega');
  await provider.run(name, { cmd: 'bash', args: ['-c', script], env: hostEnv, detached: true });
  await until('site settled', siteUp(name));
}

async function swapHost(name: string, appDir: string | null, slug: string): Promise<void> {
  await provider.write(name, `${HOST_FILE}.gz`, gzipSync(readFileSync(HOST_BUNDLE)));
  await sh(name, `gunzip -f ${HOST_FILE}.gz`);
  await provider.run(name, { cmd: 'bash', args: ['-c', hostRestart(appDir, appHintOf(slug))], env: hostEnv, detached: true });
  await until('site settled', siteUp(name));
}

async function today(name: string, appDir: string | null, slug: string): Promise<void> {
  const left = Date.now();
  await provider.stop(name);
  await until('stopped', stateIs(name, RunState.Stopped));
  const stoppedMs = lap(left);

  const back = Date.now();
  await provider.start(name);
  await until('running', stateIs(name, RunState.Running));
  const wokeMs = lap(back);
  await sh(name, lastRunWipe());
  await provider.run(name, { cmd: 'bash', args: ['-c', hostRestart(appDir, appHintOf(slug))], env: hostEnv, detached: true });
  const siteMs = await until('site settled', siteUp(name));

  report('stop and restart (today)', { stoppedMs, wokeMs, hostToSiteMs: siteMs, pageMs: await pageMs(name), totalMs: lap(back) });
}

async function sleeps(name: string): Promise<void> {
  const pidBefore = await sh(name, 'cat /vercel/feega.pid');
  const left = Date.now();
  await provider.sleep(name);
  await until('asleep', async () => (await provider.view(name)).asleepSinceMs != null);
  const sleptMs = lap(left);

  const back = Date.now();
  await provider.start(name);
  await until('running', stateIs(name, RunState.Running));
  const wokeMs = lap(back);

  const rejoinAt = Date.now();
  const done = await provider.run(name, { cmd: 'bash', args: ['-c', `${rejoinScript()}`], env: { [REJOIN_BODY_ENV]: JSON.stringify({ sid: 's', hostToken: 't', url: 'http://127.0.0.1:1/s/s', expiresAt: '2030-01-01T00:00:00.000Z' }), [ENV_PRINT_ENV]: PRINT } });
  const rejoinMs = lap(rejoinAt);
  const pidAfter = await sh(name, 'cat /vercel/feega.pid');
  const alive = await sh(name, `kill -0 ${pidAfter} && echo alive || echo dead`);

  report('sleep and wake (new)', { sleptMs, wokeMs, rejoinMs, rejoinExit: done.exitCode, hostPidSame: pidBefore === pidAfter, hostProcess: alive, pageMs: await pageMs(name), totalMs: lap(back) });
}

const [slug, repo, appDir, sha] = process.argv.slice(2);

if (!KEY || !HOST_BUNDLE || !slug || !repo || !sha) {
  throw new Error('usage: AGENT37_API_KEY=... BENCH_HOST_BUNDLE=cli.cjs vite-node scripts/cloud-wake-bench.ts <slug> <repo> <appDir or -> <sha>');
}

const dir = appDir === '-' ? null : appDir;
const name = `bench-wake-${slug}`;

try {
  await firstOpen(name, repo, sha, dir, slug);
  await swapHost(name, dir, slug);
  await today(name, dir, slug);
  await sleeps(name);
} finally {
  await provider.remove(name).catch(() => undefined);
  report('removed', { totalMs: lap(started) });
}
