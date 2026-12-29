import { loadavg } from 'node:os';
import { appendFileSync } from 'node:fs';
import { agent37World, capGuard, newLedger, spentUsd, COST_CAP_USD } from './agent37-world';
import { buildApp, restartApp, sourceStamp, startApp, stopApp, type AppSettings } from './app';
import { closeBrowsers, skipIntro, visit, Device } from './browser';
import { githubWebWorld, codeloadWorld, githubWorld } from './github-world';
import type { Image } from './image';
import { JOURNEYS, type Journey } from './journeys';
import { boxNamed, exec, removeAllJourneyBoxes } from './machines';
import { ensureDirs, LOGS, Port, urlOf } from './paths';
import { apiOf, connectGithub, createPerson, putOnPaidPlan, registerProject, signIn, startTeam } from './person';
import { stopAll, tailOf, logOf } from './proc';
import { startRelay } from './relay';
import { githubWithRepo, TEST_BRANCH, TEST_REPO } from './repo';
import { REGISTRY } from './registry';
import { sandboxOf, type Stage } from './stage';
import type { Ledger } from './agent37-world';
import { ensureDatabase } from './stack';
import { Verdict, tableOf, type Result } from './table';
import { closeTunnels, openTunnel, wssOf } from './tunnels';
import { startWorld } from './world';

const MACHINE_LOGS = ['/vercel/feega.log', '/vercel/boot.log'];
const TAIL_FOR_MACHINE = 30;

const causeOf = (error: Error): string => {
  const cause = error.cause;

  return cause instanceof Error ? ` (${cause.message})` : '';
};

const messageOf = (error: unknown): string => (error instanceof Error ? `${error.message}${causeOf(error)}` : String(error));

async function machineLogs(stage: Stage): Promise<string> {
  const row = sandboxOf(stage.projectId);
  const box = row ? await boxNamed(row.providerName).catch(() => null) : null;
  if (!box) {
    return '(no machine to read logs from)';
  }

  const parts = await Promise.all(MACHINE_LOGS.map(async (file) => `-- ${file}\n${(await exec(box.id, `tail -n ${TAIL_FOR_MACHINE} ${file}`).catch(() => ({ stdout: '(unreadable)' }))).stdout}`));

  return parts.join('\n');
}

const HOST_VERSION_COMMAND = 'cat /vercel/feegahost/node_modules/feega/package.json | grep -m1 version; cat /vercel/feegahost/.package';

async function hostLine(stage: Stage): Promise<string> {
  const row = sandboxOf(stage.projectId);
  const box = row ? await boxNamed(row.providerName).catch(() => null) : null;
  const version = box ? await exec(box.id, HOST_VERSION_COMMAND).catch(() => ({ stdout: '(unreadable)' })) : { stdout: '(no machine)' };

  return `served app ${sourceStamp()}; machine host ${version.stdout.replace(/\s+/g, ' ').trim()}`;
}

async function logsOnFailure(stage: Stage): Promise<string> {
  const lines = ['app', 'relay', 'world'].map((name) => `-- ${name}\n${tailOf(name)}`);

  return [...lines, `-- machine\n${await machineLogs(stage)}`].join('\n');
}

async function runOne(journey: Journey, stage: Stage, failures: string[]): Promise<Result> {
  const step = REGISTRY[journey.id];
  if (!step) {
    return { id: journey.id, name: journey.name, verdict: Verdict.NotRun, ms: 0, shot: null, note: 'no steps written yet' };
  }

  const startedMs = Date.now();
  try {
    const done = await step(stage);

    return { id: journey.id, name: journey.name, verdict: done.complete === false ? Verdict.NotRun : Verdict.Pass, ms: Date.now() - startedMs, shot: done.shot, note: done.note };
  } catch (error) {
    failures.push(`journey ${journey.id}: ${messageOf(error)}\n${await logsOnFailure(stage)}`);

    return { id: journey.id, name: journey.name, verdict: Verdict.Fail, ms: Date.now() - startedMs, shot: null, note: messageOf(error).slice(0, 300) };
  }
}

export type Rig = { stage: Stage; settings: AppSettings; closeWorld: () => Promise<void> };

const CAP_CHECK_MS = 5000;

function watchCap(ledger: Ledger): () => void {
  const tick = capGuard({ ledger, capUsd: COST_CAP_USD, nowMs: Date.now, removeAll: removeAllJourneyBoxes });
  const timer = setInterval(() => void tick().then((tripped) => tripped && (console.log(`cost cap of ${COST_CAP_USD} USD reached, machines removed`), clearInterval(timer))), CAP_CHECK_MS);

  return () => clearInterval(timer);
}

export async function rigUp(image: Image): Promise<Rig> {
  ensureDirs();
  ensureDatabase();
  await removeAllJourneyBoxes();

  const github = await githubWithRepo(TEST_REPO);
  const ledger = newLedger();
  const relayTunnel = await (async () => {
    await startRelay();

    return openTunnel('tunnel-relay', Port.Relay);
  })();
  const appTunnel = await openTunnel('tunnel-app', Port.App);
  const supabaseTunnel = await openTunnel('tunnel-storage', Port.Storage);

  const edges = { relayUrl: `${wssOf(relayTunnel)}/host`, webUrl: appTunnel };
  const worldLog = (line: string) => appendFileSync(logOf('world'), `${new Date().toISOString()} ${line}\n`);
  const world = await startWorld(
    Port.World,
    {
      'api.agent37.com': agent37World(ledger, 'https://api.agent37.com', edges, Date.now),
      'sandbox.agent37.app': agent37World(ledger, 'https://sandbox.agent37.app', edges, Date.now),
      'api.github.com': githubWorld(github),
      'codeload.github.com': codeloadWorld(github),
      'github.com': githubWebWorld()
    },
    worldLog
  );

  const settings: AppSettings = { orgId: '', archiveOrigin: appTunnel, supabaseOrigin: supabaseTunnel, worldUrl: urlOf(Port.World), image, extra: {} };
  buildApp();
  await startApp(settings);

  const person = await createPerson();
  const api = apiOf(await signIn(person), supabaseTunnel);
  const orgId = await startTeam(api);
  putOnPaidPlan(orgId);
  settings.orgId = orgId;
  await restartApp(settings);
  await connectGithub(api);
  const projectId = await registerProject(api, TEST_REPO, TEST_BRANCH);

  const intro = await visit(Device.Desktop, api.cookies);
  await intro.page.goto(`${urlOf(Port.App)}/app`);
  await skipIntro(intro.page);
  await intro.close();

  const stage: Stage = {
    person, api, orgId, projectId, repo: TEST_REPO, settings, ledger, github, appTunnel, relayTunnel,
    restart: async (change) => {
      settings.extra = change.extra ?? settings.extra;
      settings.image = change.image ?? settings.image;
      await restartApp(settings);
    }
  };

  const unwatch = watchCap(ledger);
  const closeWorld = async (): Promise<void> => (unwatch(), world.close());

  return { stage, settings, closeWorld };
}

const CLOSE_TUNNELS = 'yes';

const HOLD_MIN = Number(process.env.JOURNEY_HOLD_MIN ?? 0);

const holdIfAsked = async (): Promise<void> => {
  HOLD_MIN > 0 && console.log(`holding the rig for ${HOLD_MIN} min`);
  await new Promise((resolve) => setTimeout(resolve, HOLD_MIN * 60_000));
};

const STOP_ON_SETUP = process.env.JOURNEY_STOP_ON_SETUP === 'yes';

const ONLY = (process.env.JOURNEY_ONLY ?? '').split(',').filter(Boolean).map(Number);

const ORDER = [1, 2, 4, 24, 25, 26, 27, 28, 30, 21, 23, 22, 18, 20, 8, 3, 6, 16, 10, 11, 9, 29, 7, 17, 19, 5, 12, 13, 14, 15];

const inOrder = (): Journey[] => (ONLY.length > 0 ? ONLY : ORDER).map((id) => JOURNEYS.find((journey) => journey.id === id) as Journey);

const SETUP_FAILURE = /nothing tested|no editor after|could not start|is held by another program|no sandbox row|no machine/i;

const loadLine = (): string => `load average ${loadavg().map((value) => value.toFixed(1)).join(' ')}`;

const selected = (id: number): boolean => ONLY.length === 0 || ONLY.includes(id);

export async function run(image: Image): Promise<number> {
  const failures: string[] = [];
  const results: Result[] = [];
  let rig: Rig | null = null;
  let stage: Stage | null = null;
  let header = `served app ${sourceStamp()}`;
  try {
    rig = await rigUp(image);
    stage = rig.stage;
    console.log(loadLine());
    console.log(`template ${image.template}, repo ${TEST_REPO}, relay build 15/12/2026, tunnels ${stage.appTunnel} ${stage.relayTunnel}`);
    for (const journey of inOrder()) {
      if (!selected(journey.id)) {
        results.push({ id: journey.id, name: journey.name, verdict: Verdict.NotRun, ms: 0, shot: null, note: 'not selected for this run' });
        continue;
      }
      results.push(await runOne(journey, stage, failures));
      const last = results[results.length - 1];
      last.verdict === Verdict.Pass && header.endsWith(sourceStamp()) && (header = await hostLine(stage), console.log(header));
      console.log(`journey ${journey.id}: ${last.verdict} ${(last.ms / 1000).toFixed(0)} s :: ${last.note.replace(/\s+/g, ' ')}`);
      last.verdict === Verdict.Fail && console.log(`FAILURE-LOGS ${journey.id}\n${failures[failures.length - 1]}\nEND-FAILURE-LOGS ${journey.id}`);
      if (STOP_ON_SETUP && last.verdict === Verdict.Fail && SETUP_FAILURE.test(last.note)) {
        console.log(`stopping at the first setup failure (journey ${journey.id})`);
        break;
      }
    }
  } catch (error) {
    failures.push(`setup: ${messageOf(error)}\n${error instanceof Error ? error.stack : ''}\n${tailOf('app')}\n${LOGS}`);
    JOURNEYS.filter((journey) => !results.some((done) => done.id === journey.id)).forEach((journey) => results.push({ id: journey.id, name: journey.name, verdict: Verdict.NotRun, ms: 0, shot: null, note: `setup failed: ${messageOf(error).slice(0, 160)}` }));
  } finally {
    JOURNEYS.filter((journey) => !results.some((done) => done.id === journey.id)).forEach((journey) => results.push({ id: journey.id, name: journey.name, verdict: Verdict.NotRun, ms: 0, shot: null, note: 'not run in this run' }));
    const cost = rig ? spentUsd(rig.stage.ledger, Date.now()) : 0;
    rig && (await holdIfAsked());
    await closeBrowsers();
    await stopApp().catch(() => undefined);
    process.env.JOURNEY_CLOSE_TUNNELS === CLOSE_TUNNELS && console.log('tunnels closed', closeTunnels());
    await stopAll();
    await rig?.closeWorld().catch(() => undefined);
    const removed = await removeAllJourneyBoxes().catch(() => -1);
    console.log(`\n${header}\n${loadLine()}\n${tableOf([...results].sort((a, b) => a.id - b.id), cost, COST_CAP_USD)}\nmachines removed at the end: ${removed}`);
    failures.forEach((failure) => console.log(`\nFAILURE ${failure}`));
  }

  return results.every((result) => result.verdict === Verdict.Pass) ? 0 : 1;
}
