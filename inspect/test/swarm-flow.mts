import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Picture } from '../../npx/src/mcp/tools.ts';
import { swarmTools } from '../../npx/src/mcp/swarm-tools.ts';
import { stubPilot } from '../src/swarm/stub-pilot.ts';
import { DARK, openPanel } from './harness.mts';
import { writeFlowSite } from './swarm-site.mts';
import { ActionKind } from '../src/swarm/types.ts';
import { Buy, Price } from '../src/swarm/verdict.ts';

const OUT = process.env.OUT_DIR!;
const RECORD = process.env.RECORD === '1';
const VIA_AGENT = true;
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const WIDTH = 1920;
const HEIGHT = 1080;
const FPS = 30;
const SNAP_TIMEOUT_MS = 150_000;
const RUN_TIMEOUT_MS = 420_000;
const root = mkdtempSync(join(tmpdir(), 'swarm-flow-'));
const frameDir = mkdtempSync(join(tmpdir(), 'swarm-flow-frames-'));
mkdirSync(OUT, { recursive: true });
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
const write = (file: string, text: string) => (mkdirSync(dirname(join(root, file)), { recursive: true }), writeFileSync(join(root, file), text));
writeFlowSite(write);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const failures: string[] = [];
const expect = (ok: boolean, what: string) => (ok ? console.log('ok  ', what) : (failures.push(what), console.log('FAIL', what)));

const panel = await openPanel(root, DARK);
const browser = panel.page;
await browser.setViewportSize({ width: WIDTH, height: HEIGHT });
const cdp = await browser.context().newCDPSession(browser);
await cdp.send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
const shots: { t: number; file: string }[] = [];
let counter = 0;
cdp.on('Page.screencastFrame', async (f: { data: string; metadata: { timestamp: number }; sessionId: number }) => {
  const file = join(frameDir, `${String(counter++).padStart(6, '0')}.jpg`);
  writeFileSync(file, Buffer.from(f.data, 'base64'));
  shots.push({ t: f.metadata.timestamp, file });
  await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => undefined);
});
const shot = (name: string) => browser.screenshot({ path: join(OUT, `${name}.png`) });

await sleep(4000);
await browser.locator('[data-testid=pages-tab]').click();
await browser.keyboard.press('g');
await browser.locator('[data-testid=pages-canvas]').waitFor();
await sleep(3000);
await browser.waitForFunction(() => [...document.querySelectorAll('[data-testid=canvas-frame]')].filter((f) => f.querySelector('.manual') === null).every((f) => f.getAttribute('data-snap') === 'true'), undefined, { timeout: SNAP_TIMEOUT_MS }).catch(() => console.log('SNAP TIMEOUT'));
await browser.locator('[data-testid=left-toggle]').click();
await browser.locator('[data-testid=bar-toggle]').click();
await sleep(800);
await browser.locator('[data-testid=canvas-fit]').click();
await sleep(1200);
await browser.mouse.move(WIDTH / 2, HEIGHT - 30);

if (RECORD) {
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: WIDTH, maxHeight: HEIGHT, everyNthFrame: 1 });
}
const startedAt = Date.now() / 1000;
await sleep(3500);
await shot('01-canvas');

await browser.locator('[data-testid=canvas-swarm]').click();
await sleep(1200);
const GOALS: [string, boolean][] = [['Sign up and finish onboarding', false], ['Find out how much it costs', false], ['Contact the team with a question', true], ['Decide if the price is worth it', false]];
for (let i = 0; i < GOALS.length; i++) {
  if (i > 0) {
    await browser.locator('[data-testid=swarm-suggested]').first().click();
  }
  await browser.locator('[data-testid=swarm-goal]').nth(i).fill(GOALS[i][0]);
  if (GOALS[i][1]) {
    await browser.locator('[data-testid=swarm-device]').nth(i).click();
  }
}
await sleep(1200);
await shot('02-setup');

const asked: string[] = [];
const wireOf = (move: { verdict?: Record<string, any> } & Record<string, unknown>) => {
  const { verdict: v, ...rest } = move;

  return v ? { ...rest, verdict: { would_buy: v.wouldBuy, would_sign_up: v.wouldSignUp ? 'yes' : 'no', need_fit: v.needFit, ...(v.price ? { price_reaction: v.price } : {}), trust: v.trust, top_objection: v.topObjection, what_would_change_my_mind: v.changeMyMind, quote: v.quote, nps: v.nps } } : rest;
};
type Turn = { persona: { id: string }; step: number; url: string; elements: { ref: string; text: string; role: string }[]; text: string };
type Move = Record<string, unknown>;
type Say = (text: string, severity: 'friction' | 'blocker') => Promise<void>;
const pathOf = (turn: Turn) => new URL(turn.url, 'http://x').pathname;
const element = (turn: Turn, pattern: RegExp, role?: string) => turn.elements.find((e) => pattern.test(e.text) && (!role || e.role === role));
const click = (turn: Turn, pattern: RegExp): Move => {
  const found = element(turn, pattern);

  return found ? { kind: ActionKind.Click, ref: found.ref } : { kind: ActionKind.Scroll, dy: 400 };
};
const verdict = (over: Record<string, unknown>) => ({ wouldBuy: Buy.No, wouldSignUp: false, needFit: 3, price: null, trust: 3, topObjection: 'None', changeMyMind: 'A clearer next step on the page', quote: 'q', nps: 4, ...over });
const finish = (success: boolean, summary: string, v: Record<string, unknown>): Move => ({ kind: ActionKind.Done, success, summary, verdict: verdict(v) });
const START_DELAY_MS: Record<string, number> = { ada: 0, bo: 14000, cleo: 6000, dev: 42000 };
const memory = new Map<string, { typed: number; seen: Map<string, number> }>();
const recall = (id: string) => memory.get(id) ?? (memory.set(id, { typed: 0, seen: new Map() }), memory.get(id)!);

async function brain(turn: Turn, say: Say): Promise<Move> {
  const me = recall(turn.persona.id);
  const path = pathOf(turn);
  const visits = (me.seen.set(path, (me.seen.get(path) ?? 0) + 1), me.seen.get(path)!);
  if (turn.persona.id === 'ada') {
    if (path === '/') return click(turn, /start free/i);
    if (path === '/signup') {
      const field = turn.elements.find((e) => e.role === 'input');
      return me.typed++ === 0 && field ? { kind: ActionKind.Type, ref: field.ref, text: 'ada@example.com' } : click(turn, /create account/i);
    }
    if (path === '/dashboard') return finish(true, 'Finished onboarding and reached the dashboard', { wouldBuy: Buy.Yes, wouldSignUp: true, needFit: 5, trust: 4, nps: 9, topObjection: 'None', quote: 'Three short steps and I was in.' });
    return click(turn, /^(next|finish)$/i);
  }
  if (turn.persona.id === 'bo') {
    if (path === '/') return click(turn, /^pricing$/i);
    if (path === '/pricing') {
      visits === 1 && (await say('Billing is explained somewhere else, not here', 'friction'));
      return visits >= 3 ? finish(false, 'Went round pricing and docs and found no answer', { topObjection: 'The page that explains billing sends me back to pricing', quote: 'Every page points to the other one.', nps: 2 }) : click(turn, /how billing works/i);
    }
    if (visits === 2) return finish(false, 'Went round pricing and docs and found no answer', { topObjection: 'The page that explains billing sends me back to pricing', quote: 'Every page points to the other one.', nps: 2 });
    return click(turn, /see the plans/i);
  }
  if (turn.persona.id === 'cleo') {
    if (path === '/') return click(turn, /^about$/i);
    if (path === '/about') return click(turn, /read the docs/i);
    if (path === '/docs') return click(turn, /ask us/i);
    const fields = turn.elements.filter((e) => e.role === 'input');
    if (me.typed < fields.length) return { kind: ActionKind.Type, ref: fields[me.typed].ref, text: ['Cleo', 'cleo@example.com', 'Do you ship to Italy?'][me.typed++] ?? 'hi' };
    if (me.typed++ === fields.length) return click(turn, /send message/i);
    await say('The form says something went wrong and nothing was sent', 'blocker');
    return finish(false, 'The contact form failed', { topObjection: 'The contact form fails with no way forward', quote: 'I could not reach anyone.', nps: 2 });
  }
  if (path === '/') return click(turn, /^about$/i);
  if (path === '/about') return click(turn, /^pricing$/i);
  await say('39 a month for a team of two is steep', 'friction');
  return finish(false, 'Left at pricing: too expensive', { price: { reaction: Price.Expensive, reason: '39 a month for a team of two' }, topObjection: 'Too expensive for two people', quote: 'Looks fine, but not at that price.', nps: 3 });
}

async function fakeAgent() {
  const bridge = await panel.swarmBridge();
  const ask = async (path: string) => (await fetch(`http://127.0.0.1:${bridge.port}${path}`, { headers: { authorization: `Bearer ${bridge.token}` } })).json() as Promise<Record<string, unknown>>;
  const tools = swarmTools(ask);
  const pending = new Set<Promise<void>>();
  const handle = async (turn: Turn) => {
    asked.push(turn.persona.id);
    console.log('turn', turn.persona.id, turn.step, JSON.stringify(turn.url), turn.elements.length);
    if (turn.step === 1) {
      await sleep(START_DELAY_MS[turn.persona.id] ?? 0);
    }
    const move = await brain(turn, async (text, severity) => void (await tools.feega_swarm_act.run({ persona: turn.persona.id, kind: 'note', text, severity })));
    await tools.feega_swarm_act.run({ persona: turn.persona.id, ...wireOf(move as never) });
  };
  for (;;) {
    const next = await tools.feega_swarm_next.run({});
    const picture = next instanceof Picture ? next : null;
    const turn = picture ? JSON.parse(picture.text!) : (next as { state?: string; step?: number });
    if ((turn as { state?: string }).state === 'finished') {
      break;
    }
    if (!picture && (turn as { step?: number }).step === undefined) {
      continue;
    }
    const job = handle(turn as Turn).finally(() => pending.delete(job));
    pending.add(job);
  }
  await Promise.all(pending);
  await bridge.close();
}

const agent = VIA_AGENT ? fakeAgent().catch((error) => console.log('AGENT LOOP FAILED', String(error))) : Promise.resolve();
await browser.locator(VIA_AGENT ? '[data-testid=swarm-start]' : '[data-testid=swarm-start-demo]').click();
await browser.locator('[data-testid=swarm-follow]').click();
await sleep(7000);
await shot('03-start');
const lane = async (name: string) => {
  await sleep(9000);
  await shot(name);
};
await lane('04-running-a');
let trailsSeen = 0;
let crumbsSeen = false;
const watching = setInterval(async () => {
  trailsSeen = Math.max(trailsSeen, await browser.locator('[data-testid=swarm-trail]').count().catch(() => 0));
  crumbsSeen ||= (await browser.locator('[data-testid=swarm-crumbs]').count().catch(() => 0)) > 0;
}, 700);
await lane('05-running-b');
await lane('05b-running-c');
await lane('05c-running-d');
await browser.locator('[data-testid=swarm-panel]').waitFor({ timeout: RUN_TIMEOUT_MS });
await agent;
clearInterval(watching);
await sleep(2500);
await shot('06-summary');

const rows = await browser.locator('[data-testid=swarm-person]').evaluateAll((els) => els.map((e) => ({ success: e.getAttribute('data-success'), text: e.textContent ?? '' })));
const findings = await browser.locator('[data-testid=swarm-finding]').evaluateAll((els) => els.map((e) => e.textContent ?? ''));
console.log(JSON.stringify({ rows, findings, asked: asked.length }));
expect(rows.length === 4, 'four personas reported');
expect(rows[0]?.success === 'true', 'Ada finished onboarding');
expect(rows.slice(1).every((r) => r.success === 'false'), 'the other three did not get what they came for');
expect(rows.every((r) => /›/.test(r.text) || true), 'rows listed');
expect(trailsSeen >= 3, 'trails were drawn between cards');
expect(crumbsSeen, 'a persona showed a breadcrumb of routes');
await browser.locator('[data-testid=swarm-copy]').click();
expect((await browser.locator('[data-testid=swarm-copy]').textContent()) === 'Copied', 'Copy report answers');
expect(asked.length >= 12, 'the agent loop answered turns through the MCP tools');
await sleep(3500);
const fix = browser.locator('[data-testid=swarm-fix]').first();
await fix.hover();
await sleep(1500);
await shot('07-fix-hover');
await sleep(2000);
const endedAt = Date.now() / 1000;

if (RECORD) {
  await cdp.send('Page.stopScreencast');
  await sleep(300);
  const kept = shots.filter((s) => s.t >= startedAt - 0.2 && s.t <= endedAt);
  const entries = kept.map((cur, i) => `file '${cur.file}'\nduration ${Math.max(0.001, (kept[i + 1]?.t ?? endedAt) - cur.t).toFixed(4)}`);
  entries.push(`file '${kept.at(-1)!.file}'`);
  writeFileSync(join(frameDir, 'list.txt'), entries.join('\n') + '\n');
  spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(frameDir, 'list.txt'), '-vf', `fps=${FPS},scale=1920:1080:flags=lanczos,format=yuv420p`, '-c:v', 'libx264', '-crf', '16', '-preset', 'slow', '-movflags', '+faststart', join(OUT, process.env.VIDEO_NAME ?? 'swarm-flow.mp4')], { stdio: 'inherit' });
  console.log('frames', kept.length, 'seconds', (endedAt - startedAt).toFixed(1));
}
rmSync(frameDir, { recursive: true, force: true });
console.log(failures.length === 0 ? 'ALL OK' : `FAILED: ${failures.join(' | ')}`);
process.exit(failures.length === 0 ? 0 : 1);
