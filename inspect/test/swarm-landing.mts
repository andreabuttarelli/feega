import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Picture } from '../../npx/src/mcp/tools.ts';
import { swarmTools } from '../../npx/src/mcp/swarm-tools.ts';
import { stubPilot } from '../src/swarm/stub-pilot.ts';
import { DARK, openPanel } from './harness.mts';
import { chromium } from 'playwright';
import { factsFinder, notesOf, type Facts } from './landing-facts.mts';
import { ActionKind } from '../src/swarm/types.ts';
import { Buy, Price } from '../src/swarm/verdict.ts';

const OUT = process.env.OUT_DIR!;
const VIA_AGENT = true;
const MODE = process.env.MODE === 'tour' ? 'tour' : 'download';
const RECORD = process.env.RECORD === '1';
const ORIGIN = process.env.LANDING_URL ?? 'http://localhost:5290';
const LANDING = fileURLToPath(new URL('../../landing', import.meta.url));
const WIDTH = 1920;
const HEIGHT = 1080;
const FPS = 30;
const SNAP_TIMEOUT_MS = 240_000;
const RUN_TIMEOUT_MS = 600_000;
const root = LANDING;
const frameDir = mkdtempSync(join(tmpdir(), 'swarm-landing-frames-'));
mkdirSync(OUT, { recursive: true });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const failures: string[] = [];
const expect = (ok: boolean, what: string) => (ok ? console.log('ok  ', what) : (failures.push(what), console.log('FAIL', what)));

const panel = await openPanel(root, DARK, undefined, undefined, { attach: ORIGIN });
const browser = panel.page;
await browser.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => undefined);
const probe = await chromium.launch();
const factsOf = factsFinder(probe, ORIGIN);
const allFacts: Facts[] = [];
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
const GOALS: [string, boolean][] = MODE === 'download'
  ? [['Check pricing and docs first, then find where to download or install it', false], ['Find the download or install link fast', false], ['Find the download or install link', true]]
  : [['Tour the site and leave a note on every page', false], ['Tour the site on a phone and leave a note on every page', true]];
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
const START_DELAY_MS: Record<string, number> = MODE === 'download' ? { ada: 0, bo: 10000, cleo: 4000 } : { ada: 0, bo: 25000 };
type Memory = { visited: string[]; noted: Set<string>; queue: string[] };
const memory = new Map<string, Memory>();
const TOUR = ['/', '/features', '/pricing', '/templates', '/download', '/changelog', '/integrations', '/for', '/alternatives'];
const TOUR_PHONE = ['/', '/pricing', '/download', '/features', '/templates', '/integrations', '/for'];
const recall = (id: string) => memory.get(id) ?? (memory.set(id, { visited: [], noted: new Set(), queue: [...(id === 'ada' ? TOUR : TOUR_PHONE)] }), memory.get(id)!);
const DOWNLOAD = /download|install|npx feega|marketplace/i;
const isExternal = (href: string | undefined) => !!href && /^https?:\/\//i.test(href) && !href.startsWith(ORIGIN);
const hostOf = (href: string) => new URL(href).host;
const withHref = (turn: Turn) => turn.elements as (Turn['elements'][number] & { href?: string })[];
const phoneOf = (id: string) => (MODE === 'download' ? id === 'cleo' : id === 'bo');
const done = (success: boolean, summary: string, v: Record<string, unknown>): Move => finish(success, summary, v);

async function observeFacts(turn: Turn, say: Say, limit: number): Promise<Facts> {
  const path = pathOf(turn);
  const facts = await factsOf(path, phoneOf(turn.persona.id));
  allFacts.push(facts);
  const me = recall(turn.persona.id);
  if (!me.noted.has(path)) {
    me.noted.add(path);
    const notes = notesOf(facts).slice(0, limit);
    for (const note of notes) {
      await say(note, 'friction');
    }
    if (notes.length === 0 && MODE === 'tour') {
      await say(`Nothing flagged on ${path}: no tiny taps, missing alt text, broken links, slow load or low contrast found`, 'friction');
    }
  }

  return facts;
}

async function brain(turn: Turn, say: Say): Promise<Move> {
  const id = turn.persona.id;
  const me = recall(id);
  const path = pathOf(turn);
  me.visited.push(path);
  if (MODE === 'tour') {
    const facts = await observeFacts(turn, say, 2);
    const next = me.queue.shift() === path ? me.queue.shift() : undefined;
    const target = next ?? me.queue.find((route) => !me.visited.includes(route));
    if (!target) {
      const issues = allFacts.filter((f) => f.phone === phoneOf(id) && notesOf(f).length > 0).length;
      const pages = new Set(allFacts.filter((f) => f.phone === phoneOf(id)).map((f) => f.path)).size;
      return done(issues === 0, `Visited ${pages} pages, ${issues} with detected issues`, { wouldBuy: issues === 0 ? Buy.Yes : Buy.Maybe, wouldSignUp: issues === 0, needFit: 4, trust: issues === 0 ? 5 : 3, nps: issues === 0 ? 9 : 6, topObjection: issues === 0 ? 'None' : `${issues} of ${pages} pages have detected issues`, quote: `Toured ${pages} pages. ${issues} had detected issues.` });
    }
    me.queue = [target, ...me.queue.filter((route) => route !== target)];
    void facts;
    return { kind: ActionKind.Go, url: target };
  }
  const found = DOWNLOAD;
  if (id === 'ada' && me.visited.length === 1) {
    await observeFacts(turn, say, 1);
    return click(turn, /^pricing$/i);
  }
  if (id === 'ada' && path === '/pricing') {
    await observeFacts(turn, say, 1);
    const docs = withHref(turn).find((e) => /^docs$/i.test(e.text));
    docs && isExternal(docs.href) && (await say(`Docs link goes off-site to ${hostOf(docs.href!)}, not followed`, 'friction'));
    me.queue = ['/download'];
    return { kind: ActionKind.Go, url: '/download' };
  }
  if (path !== '/download') {
    const facts = await observeFacts(turn, say, 1);
    if (id === 'cleo' && facts.phone) {
      await say('Downloading a desktop app makes less sense on a phone', 'friction');
    }
    const link = withHref(turn).find((e) => e.role === 'link' && !isExternal(e.href) && found.test(`${e.text} ${e.href ?? ''}`));
    return link ? { kind: ActionKind.Click, ref: link.ref } : { kind: ActionKind.Scroll, dy: 500 };
  }
  await observeFacts(turn, say, 2);
  const store = withHref(turn).find((e) => isExternal(e.href) && /marketplace\.visualstudio/.test(e.href!));
  const target = store ?? withHref(turn).find((e) => /thanks\?target=/.test(e.href ?? ''));
  if (!target) {
    return done(false, 'Found no download link on /download', { topObjection: 'No download link found', quote: 'I could not find where to download it.', nps: 3 });
  }
  const where = isExternal(target.href) ? hostOf(target.href!) : `${new URL(target.href!, 'http://x').pathname}${new URL(target.href!, 'http://x').search}`;
  const phone = id === 'cleo';
  return done(true, `Reached download link → ${where}`, { wouldBuy: phone ? Buy.Maybe : Buy.Yes, wouldSignUp: !phone, needFit: phone ? 3 : 5, trust: 4, nps: phone ? 6 : 9, topObjection: phone ? 'A desktop download makes little sense on a phone' : 'None', quote: phone ? `I found the link (${where}) but would download it on a laptop, not here.` : `Found the download link: ${where}.` });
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
const personaCount = GOALS.length;
expect(rows.length === personaCount, `${personaCount} personas reported`);
if (MODE === 'download') {
  expect(rows.every((r) => r.success === 'true' && /Reached download link/.test(r.text)), 'every persona reached a download link');
}
expect(trailsSeen >= 2, 'trails were drawn between cards');
expect(crumbsSeen, 'a persona showed a breadcrumb of routes');
await browser.locator('[data-testid=swarm-copy]').click();
expect((await browser.locator('[data-testid=swarm-copy]').textContent()) === 'Copied', 'Copy report answers');
const copied = await browser.evaluate(() => navigator.clipboard.readText()).catch(() => '');
const unique = [...new Map(allFacts.map((f) => [`${f.path}|${f.phone}`, f])).values()];
const factLines = unique.flatMap((f) => notesOf(f).map((n) => `- ${f.path} (${f.phone ? 'phone' : 'desktop'}): ${n}`));
const title = MODE === 'download' ? 'Landing test: download' : 'Landing test: site tour';
const report = [`# ${title}`, '', `Real landing page (landing/), served locally. External links were not followed.`, '', copied.replace(/^# UX test report\n*/, '## Result\n\n'), '## Detected facts behind the notes', '', ...(factLines.length > 0 ? factLines : ['- None']), '', '## Pages scanned', '', ...unique.map((f) => `- ${f.path} (${f.phone ? 'phone' : 'desktop'}): load ${f.loadMs}ms`), ''].join('\n');
writeFileSync(join(OUT, MODE === 'download' ? 'landing-download.md' : 'landing-tour.md'), report);
await probe.close();
expect(asked.length >= 5, 'the agent loop answered turns through the MCP tools');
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
  spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(frameDir, 'list.txt'), '-vf', `fps=${FPS},scale=1920:1080:flags=lanczos,format=yuv420p`, '-c:v', 'libx264', '-crf', '16', '-preset', 'slow', '-movflags', '+faststart', join(OUT, process.env.VIDEO_NAME ?? (MODE === 'download' ? 'landing-download.mp4' : 'landing-tour.mp4'))], { stdio: 'inherit' });
  console.log('frames', kept.length, 'seconds', (endedAt - startedAt).toFixed(1));
}
rmSync(frameDir, { recursive: true, force: true });
console.log(failures.length === 0 ? 'ALL OK' : `FAILED: ${failures.join(' | ')}`);
process.exit(failures.length === 0 ? 0 : 1);
