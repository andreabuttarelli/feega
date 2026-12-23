import { agent37Provider, Agent37Region } from '../src/lib/server/cloud-sandbox/agent37-provider';
import { appHintOf, bootstrapScript, fetchLine, hostRestart, lastRunWipe } from '../src/lib/server/cloud-sandbox/bootstrap';
import { networkPolicyOf } from '../src/lib/server/cloud-sandbox/policy';
import { RunState, type SandboxProvider } from '../src/lib/server/cloud-sandbox/provider';
import { UPDATE_NEW_ARCHIVE, UPDATE_OLD_ARCHIVE, reinstallScript, reportOf, updateScript } from '../src/lib/server/cloud-sandbox/update-in-place';

const KEY = process.env.AGENT37_API_KEY ?? '';
const HOST_SPEC = process.env.BENCH_HOST ?? 'feega@0.9.1';
const TEMPLATE = process.env.BENCH_TEMPLATE ?? 'feega-base-0-9-1-e';
const TAG_APP = 'feega-bench';
const NAME_PREFIX = 'bench-';
const SPEND_LIMIT_MS = 45 * 60_000;
const POLL_MS = 250;
const SECOND_MS = 1000;
const HOUR_MS = 3_600_000;

type Target = { slug: string; repo: string; appDir: string | null; oldSha: string; newSha: string };

const started = Date.now();
const lap = (since: number) => Math.round(Date.now() - since);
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

async function waitFor(name: string, state: RunState): Promise<void> {
  while ((await provider.view(name)).state !== state) {
    if (Date.now() - started > SPEND_LIMIT_MS) {
      throw new Error('spend limit reached');
    }
    await sleep(POLL_MS);
  }
}

async function sh(name: string, script: string): Promise<string> {
  return (await provider.run(name, { cmd: 'bash', args: ['-c', script] })).stdout;
}

const EVENTS: Record<string, string> = {
  tarball: "grep -c 'boot: tarball' /vercel/boot.log",
  host: "grep -c 'boot: host' /vercel/boot.log",
  start: "grep -c 'boot: start' /vercel/boot.log",
  hostListening: "grep -c 'feega: editing' /vercel/feega.log",
  installing: "grep -c 'Installing dependencies' /vercel/feega.log",
  installed: "grep -c 'dependencies installed' /vercel/feega.log",
  siteStarted: "grep -c 'started the dev server' /vercel/feega.log",
  editorReady: "grep -c 'Open Feega' /vercel/feega.log"
};

const PROBE = Object.entries(EVENTS).map(([key, probe]) => `echo "${key}=$(${probe} 2>/dev/null | head -n 1)"`).join('\n');

async function marks(name: string, since: number, until: string, label: string): Promise<Record<string, number>> {
  const seen: Record<string, number> = {};

  for (;;) {
    const out = await sh(name, `${PROBE}\ncat /vercel/.feega-stage 2>/dev/null | sed 's/^/stage=/'`);
    for (const line of out.split('\n')) {
      const [key, value] = line.split('=');
      if (key && value && value !== '0' && !(key in seen) && key !== 'stage') {
        seen[key] = lap(since);
      }
    }
    if (until in seen) {
      return seen;
    }
    if (out.includes('stage=failed')) {
      throw new Error(`${label} failed: ${out}`);
    }
    if (Date.now() - started > SPEND_LIMIT_MS) {
      throw new Error('spend limit reached');
    }
    await sleep(POLL_MS);
  }
}

async function firstPage(name: string): Promise<number> {
  const out = await sh(name, "port=$(grep -o 'app on http://[^ ]*' /vercel/feega.log | grep -oE '[0-9]+/?$' | tr -d / | head -n 1); curl -s -o /dev/null -w '%{time_total} %{http_code}' --max-time 120 http://127.0.0.1:$port/");

  return Math.round(Number.parseFloat(out.split(' ')[0]) * SECOND_MS);
}

const hostEnv = { FEEGA_DEBUG: '1', FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_NO_UPDATE: '1' };

function report(label: string, data: Record<string, unknown>): void {
  console.log(JSON.stringify({ event: 'bench', label, ...data }));
}

async function firstOpen(name: string, target: Target): Promise<void> {
  const begun = Date.now();
  await provider.create({ name, tags: { app: TAG_APP }, timeoutMs: HOUR_MS, networkPolicy: networkPolicyOf({ github: null }) });
  await waitFor(name, RunState.Running);
  const created = lap(begun);

  const script = bootstrapScript({ repo: target.repo, sha: target.oldSha, hostPackage: HOST_SPEC, appDir: target.appDir, appHint: appHintOf(target.slug) }).replaceAll('feega: share live', 'Open Feega');
  const scriptAt = Date.now();
  await provider.run(name, { cmd: 'bash', args: ['-c', script], env: hostEnv, detached: true });
  const seen = await marks(name, scriptAt, 'editorReady', 'first open');
  const page = await firstPage(name);
  const timeline = await sh(name, "grep -h 'feega timeline' /vercel/feega.log | tail -n 1");

  report(`${target.slug} first open`, { createMs: created, ...seen, firstPageMs: page, totalMs: lap(begun), timeline: timeline.trim() });
}

async function reopen(name: string, target: Target, sha: string | null): Promise<void> {
  const stopAt = Date.now();
  await provider.stop(name);
  await waitFor(name, RunState.Stopped);
  const stopped = lap(stopAt);

  const begun = Date.now();
  await provider.start(name);
  await waitFor(name, RunState.Running);
  const woke = lap(begun);

  await sh(name, lastRunWipe());
  let update: Record<string, unknown> = {};
  if (sha) {
    const updateAt = Date.now();
    const done = await provider.run(name, { cmd: 'bash', args: ['-c', updateScript({ fetchOld: fetchLine(target.repo, target.oldSha, null, UPDATE_OLD_ARCHIVE), fetchNew: fetchLine(target.repo, sha, null, UPDATE_NEW_ARCHIVE) })] });
    const parsed = reportOf(done.stdout);
    update = { updateMs: lap(updateAt), updateExit: done.exitCode, written: parsed?.written.length, installDirs: parsed?.installDirs };
    if (parsed?.installDirs.length) {
      const installAt = Date.now();
      await sh(name, reinstallScript(parsed.installDirs));
      update = { ...update, reinstallMs: lap(installAt) };
    }
  }

  const hostAt = Date.now();
  await provider.run(name, { cmd: 'bash', args: ['-c', hostRestart(target.appDir, appHintOf(target.slug))], env: hostEnv, detached: true });
  const seen = await marks(name, hostAt, 'siteStarted', 'reopen');
  const page = await firstPage(name);

  report(`${target.slug} reopen${sha ? ' after new commits' : ''}`, { stopMs: stopped, wakeMs: woke, ...update, ...seen, firstPageMs: page, totalMs: lap(begun) });
}

async function run(target: Target): Promise<void> {
  const name = `${NAME_PREFIX}${target.slug}`;
  try {
    await firstOpen(name, target);
    await reopen(name, target, null);
    await reopen(name, target, target.newSha);
  } finally {
    await provider.remove(name).catch(() => undefined);
    report(`${target.slug} removed`, { totalMs: lap(started) });
  }
}

const [slug, repo, appDir, oldSha, newSha] = process.argv.slice(2);

if (!KEY || !slug || !repo || !oldSha || !newSha) {
  throw new Error('usage: AGENT37_API_KEY=... vite-node scripts/cloud-bench.ts <slug> <repo> <appDir or -> <oldSha> <newSha>');
}

await run({ slug, repo, appDir: appDir === '-' ? null : appDir, oldSha, newSha });
