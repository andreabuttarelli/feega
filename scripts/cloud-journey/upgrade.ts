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
import { closeBrowsers, Device, editHeading, livePage, visit, watchOpening, type Visit } from './browser';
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
const SHOTS = process.env.UPGRADE_SHOTS ?? join(homedir(), '.feega-lab/shots/cloud-012');
const ORIGINAL_HEADING = 'Vite + React';
const SAVED_EDIT = 'Journey edit';
const UNSAVED_EDIT = 'Unsaved journey edit';
const ENV_LINE = 'VITE_FAKE_KEY=fake-journey-value';
const CHAT_ID = 'journeychat1';
const CHAT_TITLE = 'Journey chat about the hero';
const CHAT_TEXT = 'Journey chat message, never sent to a model';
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

async function lookAt(person: Visit, stage: Stage, name: string): Promise<void> {
  const opening = await watchOpening(person.page, stage.projectId);
  await person.page.getByRole('button', { name: /not now/i }).click({ timeout: 8000 }).catch(() => undefined);
  const heading = await headingShown(person.page);
  await sleep(5 * SECOND_MS);
  say(`${name} editor opened`, `${opening.seconds.toFixed(0)} s`);
  say(`${name} heading in preview`, heading);
  say(`${name} layout`, await person.page.evaluate(() => document.documentElement.dataset.layout ?? '(none)'));
  say(`${name} waiting line visible`, await person.page.getByText(WAITING).first().isVisible().catch(() => false));
  say(`${name} chat title visible`, await person.page.getByText(CHAT_TITLE).first().isVisible().catch(() => false));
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

enum Drop {
  ChatAndEnv = 'chat and env',
  Chat = 'chat'
}

const injectScript = (now: number, drop: Drop = Drop.ChatAndEnv): string => {
  const item = { kind: 'user', text: CHAT_TEXT };
  const meta = { id: CHAT_ID, agent: 'claude', slug: null, title: CHAT_TITLE, createdAt: now, updatedAt: now };
  const record = { ...meta, sessionId: null, mode: null, modes: [], configs: [], chosen: {}, items: [item] };
  const key = createHash('sha256').update(APP_DIR).digest('hex').slice(0, 16);

  return [
    'pid=$(cat /vercel/feega.pid)',
    "HOST_HOME=$(tr '\\0' '\\n' < /proc/$pid/environ | sed -n 's/^HOME=//p')",
    'kill -9 $pid',
    `cd ${APP_DIR}`,
    'mkdir -p .feega/chats',
    `echo '*' > .feega/chats/.gitignore`,
    `echo '${JSON.stringify(item)}' > .feega/chats/${CHAT_ID}.jsonl`,
    `echo '${JSON.stringify({ [CHAT_ID]: { ...meta, archived: false } })}' > .feega/chats/index.json`,
    ...(drop === Drop.ChatAndEnv ? [`printf '%s\\n' '${ENV_LINE}' > .env`] : []),
    `dir="$HOST_HOME/.cache/feega/${key}"`,
    'mkdir -p "$dir"',
    `node -e 'const fs=require("fs"),f=process.argv[1];let s={};try{s=JSON.parse(fs.readFileSync(f,"utf8"))}catch{};const had=Object.keys(s).length;s["feegaInspect.aiChats"]=[${JSON.stringify(record)}];fs.writeFileSync(f,JSON.stringify(s));console.log("state file "+f+", keys before "+had)' "$dir/state.json"`
  ].join('; ');
};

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

async function carry(stage: Stage): Promise<void> {
  await onDesktop(stage, async (person) => {
    await lookAt(person, stage, 'b1-k-first-open');
    await editHeading(person.page, SAVED_EDIT);
    const edited = await headingShown(person.page);
    say('k edit on screen', edited);
    edited === SAVED_EDIT || raise('the edit on k did not take, stopping before spending more');
    say('k saved copy written', await untilCopy(stage.projectId));
    await snap(person.page, 'b2-k-saved-edit');
  });
  const old = (await machineOf(stage)) ?? raise('no k machine');
  say('files dropped on k', (await exec(old.id, injectScript(Date.now()))).stdout.trim());
  say('stop on k', await stopViaProduct(stage));
  spent(stage);

  await onDesktop(stage, async (person) => {
    await lookAt(person, stage, 'b3-k-to-k-reopen');
    const box = (await machineOf(stage)) ?? raise('no machine');
    say('k to k kept the same machine', box.id === old.id);
    await facts(box, 'k to k');
    await editHeading(person.page, UNSAVED_EDIT);
    say('unsaved edit on screen', await headingShown(person.page));
    await snap(person.page, 'b4-k-unsaved-edit');
    await facts(box, 'before the external stop');
  });
  const before = copyRow(stage.projectId);
  say('external stop status', (await instance(old.id, 'stop')).status);
  await until(old.id, 'stopped');
  await reapOnce();
  say('row after external stop and one reaper tick', sandboxOf(stage.projectId)?.state ?? 'none');
  sql(`update cloud_sandboxes set state='stopped' where project_id='${stage.projectId}' and state <> 'stopped'`);
  say('saved copy unchanged by the stop', copyRow(stage.projectId) === before);
  say('saved copy holds', await copyHolds(stage.projectId));
  say('saved row', sql(`select to_jsonb(w) - 'held' from cloud_saved_work w where project_id='${stage.projectId}'`));
  spent(stage);

  await stage.restart({ image: NEW });
  await onDesktop(stage, async (person) => {
    await lookAt(person, stage, 'b5-012-reopen');
    await sleep(15 * SECOND_MS);
    await snap(person.page, 'b6-012-reopen-later');
    say('chat title visible later', await person.page.getByText(CHAT_TITLE).first().isVisible().catch(() => false));
    const box = (await machineOf(stage)) ?? raise('no machine after the switch');
    say('new machine', `${box.id !== old.id}, template ${box.template}`);
    await facts(box, 'after the switch to 0.12.0');
    const chats = person.page.getByRole('button', { name: /chats|history|all chats/i }).first();
    (await chats.count()) > 0 && (await chats.click({ timeout: 5000 }).catch(() => undefined));
    await sleep(3 * SECOND_MS);
    say('chat title visible in chat list', await person.page.getByText(CHAT_TITLE).first().isVisible().catch(() => false));
    say('buttons', (await person.page.getByRole('button').evaluateAll((all) => all.map((one) => one.getAttribute('aria-label') || one.textContent?.trim()).filter(Boolean))).join(' / '));
    await snap(person.page, 'b7-012-chats');
  });
  const phone = await visit(Device.Phone, stage.api.cookies);
  try {
    await lookAt(phone, stage, 'c-phone-390-after-switch');
  } finally {
    await phone.close();
  }
  say('reconcile lines', tailOf('app', 4000).split('\n').filter((line) => /sandbox_(reconcile|create_failed)/.test(line)).join('\n') || 'none');
  say('reconcile table', sql(`select action, provider_name, reason from cloud_sandbox_reconciles where project_id='${stage.projectId}'`));
  await oldMachine(stage, old.id);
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
  const all = person.page.getByRole('button', { name: /all chats/i }).first();
  if ((await all.count()) === 0) {
    await person.page.getByRole('button', { name: /^ask/i }).first().click({ timeout: 8000 }).catch(() => undefined);
    await sleep(3 * SECOND_MS);
  }
  await person.page.getByRole('button', { name: /all chats|chat history|^chats$/i }).first().click({ timeout: 8000 }).catch(() => undefined);
  await sleep(3 * SECOND_MS);
  say(`${name} chat title visible in chat list`, await person.page.getByText(CHAT_TITLE).first().isVisible().catch(() => false));
  await snap(person.page, name);
}

async function openAndList(stage: Stage, name: string): Promise<Box> {
  await onDesktop(stage, async (person) => {
    await lookAt(person, stage, `${name}-open`);
    await chatList(person, `${name}-chats`);
  });
  const box = (await machineOf(stage)) ?? raise('no machine');
  await facts(box, name);

  return box;
}

async function again(stage: Stage): Promise<void> {
  await onDesktop(stage, (person) => lookAt(person, stage, 'd1-k-open'));
  const first = (await machineOf(stage)) ?? raise('no k machine');
  say('files dropped on k', (await exec(first.id, injectScript(Date.now()))).stdout.trim());
  say('stop', await stopViaProduct(stage));
  await openAndList(stage, 'd2-k-reopened');
  say('stop', await stopViaProduct(stage));
  spent(stage);

  await stage.restart({ image: NEW });
  const second = await openAndList(stage, 'd3-012-first-rebuild');
  say('chat injected again on 0.12.0', (await exec(second.id, injectScript(Date.now(), Drop.Chat))).stdout.trim());
  say('stop', await stopViaProduct(stage));
  await openAndList(stage, 'd4-012-same-image-reopen');
  say('stop', await stopViaProduct(stage));
  spent(stage);

  await stage.restart({ image: OLD });
  await openAndList(stage, 'd5-second-rebuild');
}

const SCENARIOS = { again: { image: OLD, run: again }, fresh: { image: NEW, run: fresh }, carry: { image: OLD, run: carry } };

const scenario = SCENARIOS[process.argv[2] as keyof typeof SCENARIOS] ?? raise('say fresh, carry or again');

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
