import { mkdirSync, mkdtempSync, realpathSync, writeFileSync, cpSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { DARK, openPanel } from './harness.mts';

const HOME = realpathSync(mkdtempSync(join(tmpdir(), 'chat-lat-home-')));
process.env.HOME = HOME;
process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';
process.env.PATH = `${fileURLToPath(new URL('./stubs', import.meta.url))}:${process.env.PATH}`;

const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const TURNS = Number(process.env.TURNS ?? 14);
const TURN_MS = 60_000;
const TYPED = 'the quick brown fox jumps over the lazy dog again and again, then once more for luck';

const fence = (lang: string, body: string) => `\`\`\`${lang}\n${body}\n\`\`\``;
const ts = Array.from({ length: 16 }, (_, at) => `export const step${at}: number = ${at} * 2;`).join('\n');
const REPLY = Array.from({ length: 3 }, (_, at) => [`Part ${at + 1}. Checked #12 and \`feat/x\`, the fix is in place and **tested**.`, '', '- first point about the layout', '- second point about the copy', '', fence('ts', ts), '', 'A closing paragraph that wraps over a few lines so the message has real height in the thread.', ''].join('\n')).join('\n');
const reply = join(HOME, 'reply.md');
writeFileSync(reply, REPLY);
process.env.FAKE_REPLY_FILE = reply;
const data = join(HOME, 'gh.json');
writeFileSync(data, JSON.stringify({ items: {} }));
process.env.STUB_GH_DATA = data;

const root = mkdtempSync(join(tmpdir(), 'chat-lat-site-'));
cpSync(SITE, root, { recursive: true });
symlinkSync(fileURLToPath(new URL('../../node_modules', import.meta.url)), join(root, 'node_modules'));

const panel = await openPanel(root, DARK, undefined, {
  env: () => ({ path: ['/bin'], home: '/none', exists: (p: string) => p === '/bin/opencode', appName: '', extensions: [] }),
  open: (_l: unknown, deps: Parameters<typeof openAcpAgent>[1]) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps)
} as never);
const { page } = panel;
await page.setViewportSize({ width: 1100, height: 800 });
await page.waitForTimeout(800);
await page.evaluate(() => window.postMessage({ kind: 'agent-defs', agents: [{ slug: 'copy-editor', name: 'Copy Editor', role: 'Tightens the words', provider: 'opencode', instructions: 'Cut filler.' }] }, '*'));
await panel.pickAt('h1');
await page.waitForTimeout(600);
await page.locator('[data-testid=rail-agent][data-slug=copy-editor]').click();
await page.locator('[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: 15_000 });

const field = page.locator('[data-testid=ai-input]');
const ready = () => page.locator('[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: TURN_MS });

for (let turn = 0; turn < TURNS; turn++) {
  await field.fill(`turn ${turn}\nstream 1`);
  await field.press('Enter');
  await page.waitForTimeout(150);
  await ready();
}
await page.waitForTimeout(1500);

const stats = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);

  return { n: sorted.length, mean: +(sorted.reduce((a, b) => a + b, 0) / (sorted.length || 1)).toFixed(1), p50: sorted[Math.floor(sorted.length * 0.5)] ?? 0, p95: sorted[Math.floor(sorted.length * 0.95)] ?? 0, max: sorted.at(-1) ?? 0 };
};

await page.evaluate(() => {
  const w = window as unknown as { __lat: number[]; __frames: number[]; __long: number[]; __watch: () => void };
  w.__lat = [];
  w.__frames = [];
  w.__long = [];
  const area = document.querySelector('[data-testid=ai-input]') as HTMLTextAreaElement;
  area.addEventListener('input', () => {
    const start = performance.now();
    requestAnimationFrame(() => setTimeout(() => w.__lat.push(performance.now() - start), 0));
  });
  let last = performance.now();
  const tick = () => {
    const now = performance.now();
    w.__frames.push(now - last);
    last = now;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  new PerformanceObserver((list) => list.getEntries().forEach((e) => w.__long.push(e.duration))).observe({ entryTypes: ['longtask'] });
});

const read = () => page.evaluate(() => {
  const w = window as unknown as { __lat: number[]; __frames: number[]; __long: number[] };
  const out = { lat: [...w.__lat], frames: [...w.__frames], long: [...w.__long] };
  w.__lat = [];
  w.__frames = [];
  w.__long = [];

  return out;
});

const idleType = async () => {
  await field.click();
  await read();
  await page.keyboard.type(TYPED, { delay: 40 });
  const idle = await read();
  await field.fill('');

  return idle;
};

const idle = await idleType();

await field.fill('long\nstream 12');
await field.press('Enter');
await page.waitForTimeout(400);
await read();
await field.click();
await page.keyboard.type(TYPED, { delay: 40 });
const streaming = await read();
await ready();

const frameRows = (values: number[]) => stats(values.slice(2));
const long = (values: number[]) => ({ count: values.length, totalMs: Math.round(values.reduce((a, b) => a + b, 0)) });
const items = await page.locator('[data-testid=ai-thread] .reply').count();

console.log(JSON.stringify({ label: process.env.LABEL, messages: items, idleTypingMs: stats(idle.lat), streamTypingMs: stats(streaming.lat), streamFrameMs: frameRows(streaming.frames), streamLongTasks: long(streaming.long), idleLongTasks: long(idle.long) }));

await panel.close();
process.exit(0);
