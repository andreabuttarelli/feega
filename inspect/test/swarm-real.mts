import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Picture } from '../../npx/src/mcp/tools.ts';
import { swarmTools } from '../../npx/src/mcp/swarm-tools.ts';
import { stubPilot } from '../src/swarm/stub-pilot.ts';
import { DARK, openPanel } from './harness.mts';
import { writeSite } from './swarm-site.mts';

const OUT = process.env.OUT_DIR!;
const RECORD = process.env.RECORD === '1';
const VIA_AGENT = process.env.VIA === 'agent';
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const WIDTH = 1920;
const HEIGHT = 1080;
const FPS = 30;
const SNAP_TIMEOUT_MS = 150_000;
const RUN_TIMEOUT_MS = 240_000;
const root = mkdtempSync(join(tmpdir(), 'swarm-real-'));
const frameDir = mkdtempSync(join(tmpdir(), 'swarm-real-frames-'));
mkdirSync(OUT, { recursive: true });
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
const write = (file: string, text: string) => (mkdirSync(dirname(join(root, file)), { recursive: true }), writeFileSync(join(root, file), text));
writeSite(write);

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
const goals = browser.locator('[data-testid=swarm-goal]');
await goals.first().pressSequentially('Sign up for the product', { delay: 60 });
await browser.locator('[data-testid=swarm-suggested]').nth(2).click();
await browser.locator('[data-testid=swarm-device]').nth(1).click();
await sleep(1200);
await shot('02-setup');

const asked: string[] = [];
const wireOf = (move: { verdict?: Record<string, any> } & Record<string, unknown>) => {
  const { verdict: v, ...rest } = move;

  return v ? { ...rest, verdict: { would_buy: v.wouldBuy, would_sign_up: v.wouldSignUp ? 'yes' : 'no', need_fit: v.needFit, ...(v.price ? { price_reaction: v.price } : {}), trust: v.trust, top_objection: v.topObjection, what_would_change_my_mind: v.changeMyMind, quote: v.quote, nps: v.nps } } : rest;
};
async function fakeAgent() {
  const bridge = await panel.swarmBridge();
  const ask = async (path: string) => (await fetch(`http://127.0.0.1:${bridge.port}${path}`, { headers: { authorization: `Bearer ${bridge.token}` } })).json() as Promise<Record<string, unknown>>;
  const tools = swarmTools(ask);
  const brain = stubPilot();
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
    asked.push(turn.persona.id);
    const move = await brain.decide(turn, async (text, severity) => void (await tools.feega_swarm_act.run({ persona: turn.persona.id, kind: 'note', text, severity })));
    await tools.feega_swarm_act.run({ persona: turn.persona.id, ...wireOf(move as never) });
  }
  await bridge.close();
}

const agent = VIA_AGENT ? fakeAgent().catch((error) => console.log('AGENT LOOP FAILED', String(error))) : Promise.resolve();
await browser.locator(VIA_AGENT ? '[data-testid=swarm-start]' : '[data-testid=swarm-start-demo]').click();
await sleep(7000);
await shot('03-start');
const lane = async (name: string) => {
  await sleep(9000);
  await shot(name);
};
await lane('04-running-a');
const meters = await browser.locator('[data-testid=swarm-meters]').count();
await lane('05-running-b');
await browser.locator('[data-testid=swarm-panel]').waitFor({ timeout: RUN_TIMEOUT_MS });
await agent;
await sleep(2500);
await shot('06-summary');

const rows = await browser.locator('[data-testid=swarm-person]').evaluateAll((els) => els.map((e) => ({ success: e.getAttribute('data-success'), text: e.textContent ?? '' })));
const findings = await browser.locator('[data-testid=swarm-finding]').evaluateAll((els) => els.map((e) => e.textContent ?? ''));
console.log(JSON.stringify({ rows, findings, asked: asked.length }));
expect(rows.length === 2, 'two personas reported');
expect(rows[0]?.success === 'true' && /\/signup/.test(rows[0].text), 'Ada reached /signup and submitted');
expect(rows[1]?.success === 'false', 'Bo got stuck on the contact form');
expect(findings.length >= 1 && findings.some((f) => /error/i.test(f)), 'a note names the error the page showed');
expect(meters >= 1, 'a persona cursor shows its mood meters');
expect((await browser.locator('[data-testid=swarm-aggregate]').textContent())?.includes('would buy') === true, 'the summary shows the aggregate of the verdicts');
expect((await browser.locator('[data-testid=swarm-quote]').count()) === 2, 'each persona closes with a quote');
expect((await browser.locator('[data-testid=swarm-sparks] polyline').count()) === 8, 'each persona has a mood sparkline');
await browser.locator('[data-testid=swarm-copy]').click();
expect((await browser.locator('[data-testid=swarm-copy]').textContent()) === 'Copied', 'Copy report answers');
if (VIA_AGENT) {
  expect(asked.length >= 6, 'the agent loop answered turns through the MCP tools');
}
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
  spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(frameDir, 'list.txt'), '-vf', `fps=${FPS},scale=1920:1080:flags=lanczos,format=yuv420p`, '-c:v', 'libx264', '-crf', '16', '-preset', 'slow', '-movflags', '+faststart', join(OUT, process.env.VIDEO_NAME ?? 'swarm-real-stub.mp4')], { stdio: 'inherit' });
  console.log('frames', kept.length, 'seconds', (endedAt - startedAt).toFixed(1));
}
rmSync(frameDir, { recursive: true, force: true });
console.log(failures.length === 0 ? 'ALL OK' : `FAILED: ${failures.join(' | ')}`);
process.exit(failures.length === 0 ? 0 : 1);
