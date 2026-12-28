import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import type { Page } from 'playwright';
import { APP_DIR } from '../../src/lib/server/cloud-sandbox/bootstrap';
import { billedMinutes, spentUsd, COST_CAP_USD } from './agent37-world';
import { stopApp } from './app';
import { closeBrowsers, Device, editHeading, livePage, visit, watchOpening, type Bar, type Visit } from './browser';
import { imageOf } from './image';
import { secretNamed, serviceKey } from './keys';
import { exec, journeyBoxes, removeAllJourneyBoxes, type Box } from './machines';
import { Port, urlOf } from './paths';
import { sql } from './person';
import { stopAll, tailOf } from './proc';
import { machineOf, stopViaProduct } from './project';
import { rigUp, type Rig } from './run';
import { reapOnce, sandboxOf, type Stage } from './stage';
import { API_URL } from './stack';

const OLD = imageOf('k');
const NEW = imageOf('feega-base-0-12-0', '/vercel/feega-host-0.12.0.tgz');
const SHOTS = process.env.UPGRADE_SHOTS ?? join(homedir(), '.feega-lab/shots/cloud-012-fix');
const ORIGINAL_HEADING = 'Vite + React';
const SAVED_EDIT = 'Journey edit';
const UNSAVED_EDIT = 'Unsaved journey edit';
const UNSAVED_ID = 'journey-unsaved';
const ENV_LINE = 'VITE_FAKE_KEY=fake-journey-value';
const CHAT_ID = 'journeychat1';
const CHAT_TITLE = 'Journey chat about the hero';
const CHAT_TEXT = 'Journey chat message, never sent to a model';
const TEAMMATE = 'designer';
const FEEGO_FROM_BOTTOM = 56;
const NEW_TARBALL = '/vercel/feega-host-0.12.0.tgz';
const WAITING = /waiting for the page to load/i;
const SECOND_MS = 1000;
const SAVE_WAIT_MS = 180_000;
const SAVE_POLL_MS = 15_000;
const HEADING_WAIT_MS = 120_000;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const say = (name: string, value: unknown): void => console.log(`CHECK ${name}: ${typeof value === 'string' ? value : JSON.stringify(value)}`);

const spent = (stage: Stage): void => say('spent so far', `${billedMinutes(stage.ledger, Date.now())} min ${spentUsd(stage.ledger, Date.now()).toFixed(5)} USD`);

async function snap(page: Page, name: string): Promise<void> {
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
  say('shot', join(SHOTS, `${name}.png`));
}

async function headingShown(page: Page): Promise<string> {
  const deadline = Date.now() + HEADING_WAIT_MS;
  while (Date.now() < deadline) {
    const text = (await livePage(page)?.locator('h1').first().innerText({ timeout: 5000 }).catch(() => '')) ?? '';
    if (text) {
      return text;
    }
    await sleep(SECOND_MS);
  }

  return '(no heading in the preview)';
}

function stagesOf(bars: Bar[], endMs: number): string {
  const spent = new Map<string, number>();
  bars.forEach((bar, at) => spent.set(bar.label, (spent.get(bar.label) ?? 0) + (bars[at + 1]?.at ?? endMs) - bar.at));

  return [...spent].sort((a, b) => b[1] - a[1]).map(([label, ms]) => `${label || '(no label)'} ${(ms / SECOND_MS).toFixed(1)} s`).join(', ') || 'no boot bar seen';
}

async function lookAt(person: Visit, stage: Stage, name: string): Promise<void> {
  const opening = await watchOpening(person.page, stage.projectId);
  await person.page.getByRole('button', { name: /not now/i }).click({ timeout: 8000 }).catch(() => undefined);
  const heading = await headingShown(person.page);
  say(`${name} click to page visible`, `${((Date.now() - opening.startedMs) / SECOND_MS).toFixed(1)} s, editor after ${opening.seconds.toFixed(1)} s`);
  say(`${name} stages`, stagesOf(opening.bars, opening.seconds * SECOND_MS));
  await sleep(5 * SECOND_MS);
  say(`${name} heading in preview`, heading);
  say(`${name} unsaved paragraph in preview`, (await livePage(person.page)?.locator(`#${UNSAVED_ID}`).innerText({ timeout: 5000 }).catch(() => '')) || '(none)');
  say(`${name} layout`, await person.page.evaluate(() => document.documentElement.dataset.layout ?? '(none)'));
  say(`${name} waiting line visible`, await person.page.getByText(WAITING).first().isVisible().catch(() => false));
  await snap(person.page, name);
}

async function onDesktop(stage: Stage, work: (person: Visit) => Promise<void>): Promise<void> {
  const person = await visit(Device.Desktop, stage.api.cookies);
  try {
    await work(person);
  } finally {
    await person.close();
  }
}

const FACTS = [
  `cd ${APP_DIR}`,
  `echo "unsaved edit in source: $(grep -rlF '${UNSAVED_EDIT}' src | head -1)"`,
  `echo "saved edit in source: $(grep -rlF '>${SAVED_EDIT}<' src | head -1)"`,
  `echo "heading line: $(grep -m1 -A1 '<h1' src/App.jsx | tr -d '\\n')"`,
  'echo "env file: $(cat .env 2>/dev/null | grep VITE_FAKE_KEY)"',
  'echo "env sha256: $(sha256sum .env 2>/dev/null | cut -c1-16)"',
  'echo "env copies: $(ls -a | grep -F .env | tr "\\n" " ")"',
  'echo "env newer than baseline: $(find . -maxdepth 1 -name .env -newer /vercel/.feega-baseline)"',
  'echo "chat files: $(ls .feega/chats 2>/dev/null | tr "\\n" " ")"',
  `echo "chat text in files: $(grep -lF '${CHAT_TEXT}' .feega/chats/* 2>/dev/null | head -1)"`,
  `echo "chat in host state: $(find / -name state.json -path '*cache/feega/*' 2>/dev/null | xargs grep -lF '${CHAT_TITLE}' 2>/dev/null | head -1)"`,
  `echo "host: $(grep -m1 '"version"' /vercel/feegahost/node_modules/feega/package.json) $(cat /vercel/feegahost/.package)"`,
  'echo "image tarballs: $(ls /vercel/*.tgz 2>/dev/null | tr "\\n" " ")"'
].join('; ');

async function facts(box: Box, when: string): Promise<void> {
  const probed = await exec(box.id, FACTS);
  say(`${when} on ${box.name} (${box.id}, ${box.template ?? 'template unknown'})`, `\n${probed.stdout.trim()}`);
}

const chatRecord = (now: number) => {
  const item = { kind: 'user', text: CHAT_TEXT, context: null };

  return { id: CHAT_ID, agent: 'claude', slug: TEAMMATE, title: CHAT_TITLE, named: true, createdAt: now, updatedAt: now, sessionId: null, mode: null, modes: [], configs: [], chosen: {}, items: [item] };
};

const injectScript = (now: number): string => {
  const key = createHash('sha256').update(APP_DIR).digest('hex').slice(0, 16);

  return [
    'pid=$(cat /vercel/feega.pid)',
    "HOST_HOME=$(tr '\\0' '\\n' < /proc/$pid/environ | sed -n 's/^HOME=//p')",
    'kill -9 $pid',
    `cd ${APP_DIR}`,
    `printf '%s\\n' '${ENV_LINE}' > .env`,
    `dir="$HOST_HOME/.cache/feega/${key}"`,
    'mkdir -p "$dir"',
    `node -e 'const fs=require("fs"),f=process.argv[1];let s={};try{s=JSON.parse(fs.readFileSync(f,"utf8"))}catch{};const had=Object.keys(s).length;s["feegaInspect.aiChats"]=[${JSON.stringify(chatRecord(now))}];fs.writeFileSync(f,JSON.stringify(s));console.log("host home "+process.argv[2]+", state file "+f+", keys before "+had+", exec home "+require("os").homedir()+", FEEGA_HOME "+process.env.FEEGA_HOME)' "$dir/state.json" "$HOST_HOME"`
  ].join('; ');
};

const UNSAVED_SCRIPT = `cd ${APP_DIR}; sed -i '/<h1/i\\        <p id="${UNSAVED_ID}">${UNSAVED_EDIT}</p>' src/App.jsx; grep -c '${UNSAVED_EDIT}' src/App.jsx`;

const copyRow = (projectId: string): string => sql(`select o.bucket_id, o.name, o.updated_at from cloud_saved_work w join storage.objects o on o.name = w.archive_path where w.project_id='${projectId}'`);

async function copyHolds(projectId: string): Promise<string> {
  const [bucket, name] = copyRow(projectId).split('|');
  const reply = await fetch(`${API_URL}/storage/v1/object/${bucket}/${name}`, { headers: { apikey: serviceKey(), authorization: `Bearer ${serviceKey()}` } });
  const raw = gunzipSync(Buffer.from(await reply.arrayBuffer())).toString();
  const decoded = raw.replace(/"base64":"([A-Za-z0-9+/=]+)"/g, (_all, content: string) => Buffer.from(content, 'base64').toString());

  return `saved edit ${decoded.includes(SAVED_EDIT)}, unsaved edit ${decoded.includes(UNSAVED_EDIT)}, env value ${decoded.includes('fake-journey-value')}, chat ${decoded.includes(CHAT_TEXT)}`;
}

async function untilCopy(projectId: string): Promise<boolean> {
  const deadline = Date.now() + SAVE_WAIT_MS;
  while (Date.now() < deadline) {
    if (copyRow(projectId) && (await copyHolds(projectId)).startsWith('saved edit true')) {
      return true;
    }
    await sleep(SAVE_POLL_MS);
    await reapOnce();
  }

  return false;
}

const instance = (id: string, move: 'stop' | 'start') => fetch(`${urlOf(Port.World)}/api.agent37.com/v1/instances/${id}/${move}`, { method: 'POST', headers: { authorization: `Bearer ${secretNamed('AGENT37_API_KEY')}` } });

const boxById = async (id: string): Promise<Box | null> => (await journeyBoxes()).find((box) => box.id === id) ?? null;

async function until(id: string, status: string): Promise<void> {
  for (let attempt = 0; attempt < 60 && (await boxById(id))?.status !== status; attempt++) {
    await sleep(2 * SECOND_MS);
  }
}

const OK = '200';
const REACH_ATTEMPTS = 30;
const DOH = 'https://cloudflare-dns.com/dns-query';

const statusFromOutside = (url: string): string => {
  try {
    return execFileSync('curl', ['--doh-url', DOH, '-s', '-m', '10', '-o', '/dev/null', '-w', '%{http_code}', url], { encoding: 'utf8' });
  } catch {
    return 'unreachable';
  }
};

async function publiclyReachable(stage: Stage): Promise<void> {
  for (let attempt = 0; attempt < REACH_ATTEMPTS; attempt++) {
    if (statusFromOutside(`${stage.appTunnel}/login`) === OK) {
      return;
    }
    await sleep(5 * SECOND_MS);
  }

  raise('the app tunnel does not answer from outside, no machine opened');
}

async function fresh(stage: Stage): Promise<void> {
  await onDesktop(stage, (person) => lookAt(person, stage, 'a-desktop-1440'));
  const phone = await visit(Device.Phone, stage.api.cookies);
  try {
    await lookAt(phone, stage, 'a-phone-390');
  } finally {
    await phone.close();
  }
  const box = await machineOf(stage);
  box && (await facts(box, 'fresh 0.12.0'));
}

async function oldMachine(stage: Stage, id: string): Promise<void> {
  const left = await boxById(id);
  say('old k machine', left ? `kept, ${left.status}` : 'removed');
  if (!left || stage.ledger.tripped) {
    return;
  }

  say('old machine start', (await instance(id, 'start')).status);
  await until(id, 'running');
  await facts(left, 'old disk after the switch');
  await instance(id, 'stop');
}

function raise(message: string): never {
  throw new Error(message);
}

async function chatList(person: Visit, name: string): Promise<void> {
  const history = person.page.getByTestId('ai-history').first();
  const all = person.page.getByRole('button', { name: /all chats/i }).first();
  if ((await history.count()) === 0 && (await all.count()) === 0) {
    await person.page.getByRole('button', { name: /^(ask|designer)/i }).first().click({ timeout: 8000 }).catch(() => undefined);
    await sleep(3 * SECOND_MS);
  }
  await ((await history.count()) > 0 ? history : all).click({ timeout: 8000 }).catch((error) => say(`${name} could not open the chat list`, String(error).split('\n')[0]));
  await sleep(3 * SECOND_MS);
  say(`${name} chat LISTED on screen`, await person.page.getByText(CHAT_TITLE).first().isVisible().catch(() => false));
  await snap(person.page, name);
}

async function openAndList(stage: Stage, name: string): Promise<Box> {
  await onDesktop(stage, async (person) => {
    await lookAt(person, stage, `${name}-open`);
    await chatList(person, `${name}-chats`);
  });
  const box = (await machineOf(stage)) ?? raise('no machine');
  await facts(box, name);
  say(`${name} journey machines`, (await journeyBoxes()).map((one) => `${one.name} ${one.id} ${one.status}`).join(' | '));
  spent(stage);

  return box;
}

async function onPhone(stage: Stage, name: string): Promise<void> {
  const phone = await visit(Device.Phone, stage.api.cookies);
  try {
    await lookAt(phone, stage, name);
    const size = phone.page.viewportSize() ?? raise('no phone viewport');
    await phone.page.mouse.click(size.width / 2, size.height - FEEGO_FROM_BOTTOM);
    await sleep(3 * SECOND_MS);
    await snap(phone.page, `${name}-feego`);
    const chats = phone.page.getByRole('button', { name: /all chats/i }).first();
    (await chats.count()) > 0 && (await chats.click({ timeout: 5000 }).catch(() => undefined));
    await sleep(3 * SECOND_MS);
    say(`${name} chat on screen`, await phone.page.getByText(CHAT_TITLE).first().isVisible().catch(() => false));
    await snap(phone.page, `${name}-chats`);
  } finally {
    await phone.close();
  }
}

const reconciled = (stage: Stage): void => say('reconcile table', sql(`select action, provider_name, reason from cloud_sandbox_reconciles where project_id='${stage.projectId}'`) || 'empty');

const worldCalls = (id: string): string => tailOf('world', 3000).split('\n').filter((line) => line.includes(id) && /\/(exec|start|stop)$|DELETE/.test(line)).slice(-14).join('\n');

async function afterRebuild(stage: Stage, old: Box, name: string): Promise<Box> {
  const box = await openAndList(stage, name);
  say(`${name} rebuilt`, `${box.id !== old.id}, ${old.name} -> ${box.name}, template ${box.template}`);
  say(`${name} calls on the old machine`, `\n${worldCalls(old.id)}`);
  reconciled(stage);
  await oldMachine(stage, old.id);

  return box;
}

async function firstOnK(stage: Stage): Promise<Box> {
  await onDesktop(stage, async (person) => {
    await lookAt(person, stage, 'k-first-open');
    await editHeading(person.page, SAVED_EDIT);
    const edited = await headingShown(person.page);
    say('k edit on screen', edited);
    edited === SAVED_EDIT || raise('the edit on k did not take, stopping before spending more');
    say('k saved copy written', await untilCopy(stage.projectId));
    say('saved copy holds', await copyHolds(stage.projectId));
  });

  return (await machineOf(stage)) ?? raise('no k machine');
}

async function seed(stage: Stage, old: Box): Promise<void> {
  say('chat and env written on k', (await exec(old.id, injectScript(Date.now()))).stdout.trim());
  say('stop on k', await stopViaProduct(stage));
  await openAndList(stage, 'k-reopen');
}

async function directStop(stage: Stage, id: string): Promise<void> {
  say('external stop status', (await instance(id, 'stop')).status);
  await until(id, 'stopped');
  await reapOnce();
  say('row after external stop and one reaper tick', sandboxOf(stage.projectId)?.state ?? 'none');
  sql(`update cloud_sandboxes set state='stopped' where project_id='${stage.projectId}' and state <> 'stopped'`);
}

async function keep(stage: Stage): Promise<void> {
  const k = await firstOnK(stage);
  await seed(stage, k);

  say('unsaved edit lines', (await exec(k.id, UNSAVED_SCRIPT)).stdout.trim());
  await directStop(stage, k.id);
  say('saved copy holds before k to k', await copyHolds(stage.projectId));
  await openAndList(stage, 'k-to-k-after-direct-stop');
  await directStop(stage, k.id);
  say('saved copy holds before the switch', await copyHolds(stage.projectId));
  spent(stage);

  await stage.restart({ image: NEW });
  const second = await afterRebuild(stage, k, 'rebuild1-k-to-012');
  say('saved copy holds after rebuild 1', await copyHolds(stage.projectId));

  say('stop', await stopViaProduct(stage));
  await openAndList(stage, 'resume-012');

  say('image tarball removed to force a rebuild', (await exec(second.id, `rm -v ${NEW_TARBALL}`)).stdout.trim());
  say('stop', await stopViaProduct(stage));
  const third = await afterRebuild(stage, second, 'rebuild2-012-to-012');
  await onPhone(stage, 'phone-390-after-rebuild2');

  say('image tarball removed to force a rebuild', (await exec(third.id, `rm -v ${NEW_TARBALL}`)).stdout.trim());
  say('stop', await stopViaProduct(stage));
  stage.ledger.unreadable.add(third.id);
  say('SIMULATED in the fake world: disk reads fail for', third.id);
  await afterRebuild(stage, third, 'unreadable-old-disk');
  stage.ledger.unreadable.clear();
}

async function normal(stage: Stage): Promise<void> {
  const k = await firstOnK(stage);
  await seed(stage, k);
  say('unsaved edit lines', (await exec(k.id, UNSAVED_SCRIPT)).stdout.trim());
  say('normal stop', await stopViaProduct(stage));
  say('saved copy holds before the switch', await copyHolds(stage.projectId));

  await stage.restart({ image: NEW });
  await afterRebuild(stage, k, 'normal-stop-k-to-012');
  await onPhone(stage, 'phone-390-after-switch');
}

async function untouched(stage: Stage): Promise<void> {
  await onDesktop(stage, (person) => lookAt(person, stage, 'untouched-k-open'));
  const k = (await machineOf(stage)) ?? raise('no k machine');
  say('stop', await stopViaProduct(stage));

  await stage.restart({ image: NEW });
  await onDesktop(stage, (person) => lookAt(person, stage, 'untouched-012-open'));
  say('untouched journey machines', (await journeyBoxes()).map((one) => `${one.name} ${one.id} ${one.status}`).join(' | '));
  say('untouched calls on the old machine', `\n${worldCalls(k.id)}`);
  reconciled(stage);
  await oldMachine(stage, k.id);
  say('stop', await stopViaProduct(stage));
  say('after stop journey machines', (await journeyBoxes()).map((one) => `${one.name} ${one.id} ${one.status}`).join(' | '));
}

const SCENARIOS = { fresh: { image: NEW, run: fresh }, keep: { image: OLD, run: keep }, normal: { image: OLD, run: normal }, untouched: { image: OLD, run: untouched } };

const scenario = SCENARIOS[process.argv[2] as keyof typeof SCENARIOS] ?? raise('say fresh, keep, normal or untouched');
let rig: Rig | null = null;
let failed = false;

async function cleanUp(): Promise<void> {
  const ledger = rig?.stage.ledger;
  await closeBrowsers();
  await stopApp().catch(() => undefined);
  await stopAll();
  await rig?.closeWorld().catch(() => undefined);
  say('machines removed at the end', await removeAllJourneyBoxes());
  say('journey machines left', (await journeyBoxes()).length);
  ledger && ledger.machines.forEach((one) => say('machine', `${one.name} ${one.id}`));
  ledger && say('LEDGER', `${billedMinutes(ledger, Date.now())} min, ${spentUsd(ledger, Date.now()).toFixed(5)} USD of cap ${COST_CAP_USD}`);
}

['SIGINT', 'SIGTERM'].forEach((signal) => process.on(signal, () => void cleanUp().then(() => process.exit(1))));

try {
  rig = await rigUp(scenario.image);
  await publiclyReachable(rig.stage);
  await scenario.run(rig.stage);
} catch (error) {
  failed = true;
  console.log('SCENARIO FAILED', error instanceof Error ? error.stack : error);
  console.log(tailOf('app', 30));
} finally {
  await cleanUp();
}

process.exit(failed ? 1 : 0);
