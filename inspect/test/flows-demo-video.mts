import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CloudComment } from '../src/host/cloud-api.ts';
import type { CommentsCloud } from '../src/host/comments.ts';
import { DARK, openPanel } from './harness.mts';

const OUT = process.env.VIDEO_DIR!;
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SNAP_TIMEOUT_MS = 150_000;
const WIDTH = 1920;
const HEIGHT = 1080;
const SCALE = 2;
const FPS = 60;
const root = mkdtempSync(join(tmpdir(), 'flows-video-'));
const frameDir = mkdtempSync(join(tmpdir(), 'flows-frames-'));
mkdirSync(OUT, { recursive: true });
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
const write = (file: string, text: string) => (mkdirSync(dirname(join(root, file)), { recursive: true }), writeFileSync(join(root, file), text));

const BASE = `
:global(body){margin:0;font-family:Inter,system-ui,sans-serif;background:#0b1020;color:#e8ecf7}
:global(a){color:inherit;text-decoration:none}
:global(button){font-family:inherit}
:global(.bar){display:flex;align-items:center;gap:28px;padding:26px 56px;border-bottom:1px solid #222a44;font-size:22px}
:global(.bar b){font-size:28px;margin-right:auto}
:global(.btn){background:#ff6a1a;color:#fff;padding:12px 26px;border-radius:12px;border:0;font-size:20px;cursor:pointer}
:global(.ghost){background:#151c36;color:#e8ecf7}
:global(.panel){background:#151c36;border:1px solid #2a3358;border-radius:16px;box-shadow:0 18px 40px #0008}
`;

const LAYOUT = `<script>\n  let { children } = $props();\n</script>\n{@render children()}\n<style>${BASE}</style>`;
write('src/routes/+layout.svelte', LAYOUT);

write('src/routes/+page.svelte', `<script>
  let docs = $state(false);
  let company = $state(false);
</script>
<header class="bar">
  <b>Northwind</b>
  <ul class="nav">
    <li class="has"><a href="/pricing">Products</a>
      <div class="menu panel"><a href="/pricing">Analytics</a><a href="/pricing">Automations</a><a href="/pricing">Integrations</a></div>
    </li>
    <li onmouseenter={() => (docs = true)} onmouseleave={() => (docs = false)}><a href="/pricing">Resources</a>
      {#if docs}<div class="menu panel shown"><a href="/pricing">Guides</a><a href="/pricing">API reference</a><a href="/pricing">Changelog</a></div>{/if}
    </li>
    <li><button class="plain" type="button" aria-haspopup="true" aria-expanded={company} onclick={() => (company = !company)}>Company</button>
      {#if company}<div class="menu panel shown"><a href="/pricing">About</a><a href="/pricing">Careers</a><a href="/pricing">Press</a></div>{/if}
    </li>
    <li><a href="/pricing">Pricing</a></li>
  </ul>
  <a class="btn" href="/calendar">Start free</a>
</header>
<section class="hero"><h1>Run your whole team from one place</h1><p>Plan, ship and report without the tab soup.</p><a class="btn" href="/signup">Get started</a></section>
<div class="cards"><div class="card">Plan</div><div class="card">Ship</div><div class="card">Report</div></div>
<style>
  :global(.nav){display:flex;gap:36px;list-style:none;margin:0 24px 0 0;padding:0}
  :global(.nav li){position:relative}
  :global(.menu){position:absolute;top:44px;left:-16px;width:260px;padding:14px;display:flex;flex-direction:column;gap:4px;z-index:5}
  :global(.menu a){padding:10px 12px;border-radius:8px;font-size:20px}
  :global(.nav .has .menu){display:none}
  :global(.nav .has:hover .menu){display:flex}
  :global(.plain){background:none;border:0;color:inherit;font-size:22px;padding:0;cursor:pointer}
  .hero{padding:110px 56px 70px;font-size:28px}
  .hero h1{font-size:84px;margin:0 0 20px;letter-spacing:-3px;max-width:1000px}
  .cards{display:flex;gap:28px;padding:0 56px}
  .card{flex:1;background:#151c36;border-radius:20px;padding:36px;font-size:24px;height:190px}
</style>`);

write('src/routes/pricing/+page.svelte', `<header class="bar"><b>Northwind</b><a href="/">Home</a></header><section style="padding:100px 56px"><h1 style="font-size:72px;margin:0">One plan</h1></section>`);
write('src/routes/contacts/+page.svelte', `<header class="bar"><b>Northwind</b><a href="/calendar">Calendar</a></header><section style="padding:100px 56px"><h1 style="font-size:72px;margin:0">Contacts</h1></section>`);

write('src/routes/calendar/+page.svelte', `<script>
  let open = $state(false);
  let dlg;
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  const events = { Tue: 'Design review', Thu: 'Planning', Fri: 'Demo day' };
  function newEvent() {
    open = false;
    dlg.showModal();
  }
</script>
<header class="bar">
  <b>Calendar</b>
  <span class="month">June 2026</span>
  <div class="addwrap">
    <button class="btn" type="button" aria-haspopup="true" aria-expanded={open} onclick={() => (open = !open)}>Add</button>
    {#if open}
      <div class="menu panel" role="menu">
        <button role="menuitem" type="button" onclick={newEvent}>New event</button>
        <button role="menuitem" type="button" onclick={() => (open = false)}>All-day event</button>
        <a role="menuitem" href="/contacts">New contact</a>
      </div>
    {/if}
  </div>
</header>
<div class="grid">
  {#each days as day}
    <div class="day"><span>{day}</span>{#if events[day]}<em>{events[day]}</em>{/if}</div>
  {/each}
</div>
<dialog bind:this={dlg} class="panel">
  <h2>New event</h2>
  <form method="dialog">
    <label>Title<input name="title" placeholder="Team sync" /></label>
    <label>Date<input name="date" value="June 12" /></label>
    <div class="row"><button class="btn ghost" value="cancel">Cancel</button><button class="btn" value="save">Save event</button></div>
  </form>
</dialog>
<style>
  .month{font-size:24px;color:#98a2c8;margin-right:auto}
  .addwrap{position:relative}
  .menu{position:absolute;top:56px;right:0;width:240px;padding:12px;display:flex;flex-direction:column;gap:4px;z-index:5}
  .menu :global(button),.menu :global(a){background:none;border:0;color:#e8ecf7;text-align:left;padding:12px 14px;border-radius:8px;font-size:20px;cursor:pointer}
  .grid{display:grid;grid-template-columns:repeat(5,1fr);gap:20px;padding:48px 56px}
  .day{background:#151c36;border-radius:16px;height:300px;padding:20px;font-size:22px;display:flex;flex-direction:column;gap:12px}
  .day em{font-style:normal;background:#1f3a8a;border-radius:10px;padding:10px 14px;font-size:20px}
  dialog{width:520px;padding:40px;color:#e8ecf7}
  dialog h2{margin:0 0 24px;font-size:36px}
  label{display:flex;flex-direction:column;gap:8px;font-size:20px;margin-bottom:20px}
  input{background:#0b1020;border:1px solid #2a3358;border-radius:10px;padding:14px;font-size:20px;color:#e8ecf7}
  .row{display:flex;gap:12px;justify-content:flex-end}
  dialog::backdrop{background:#000a}
</style>`);


write('src/routes/signup/+page.svelte', `<script>
  import { goto } from '$app/navigation';
</script>
<header class="bar"><b>Northwind</b><a href="/">Home</a></header>
<section style="padding:90px 56px 40px"><h1 style="font-size:84px;margin:0;letter-spacing:-3px">Create your account</h1></section>
<form style="display:grid;gap:20px;max-width:560px;padding:0 56px" onsubmit={(e) => { e.preventDefault(); goto('/welcome'); }}>
  <input name="company" aria-label="Company" placeholder="Company" style="padding:16px;border-radius:12px;border:1px solid #2c3558;background:#151c36;color:#fff;font-size:22px" />
  <button class="btn" type="submit">Create account</button>
</form>`);
write('src/routes/welcome/+page.svelte', `<header class="bar"><b>Northwind</b><a href="/">Home</a></header><section style="padding:90px 56px"><h1 style="font-size:84px;margin:0;letter-spacing:-3px">Welcome aboard</h1><p style="font-size:28px">Your workspace is ready.</p></section>`);

const stored: CloudComment[] = [];
const cloud: CommentsCloud = {
  sessionId: () => 's1',
  api: {
    comments: async () => [...stored],
    addComment: async (id, draft) => {
      const made: CloudComment = { id: `c${stored.length + 1}`, sessionId: id, authorId: 'u1', authorName: 'Ada', createdAt: new Date(Date.now() + stored.length * 1000).toISOString(), resolvedAt: null, resolvedBy: null, ...draft, parentId: draft.parentId ?? null };
      stored.push(made);
      return made;
    },
    resolve: async (_id, commentId) => {
      const found = stored.find((c) => c.id === commentId)!;
      found.resolvedAt = new Date().toISOString();
      return found;
    }
  }
};

const panel = await openPanel(root, DARK, cloud);
const { page } = panel;
await page.setViewportSize({ width: WIDTH, height: HEIGHT });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: SCALE, mobile: false });
await page.evaluate(() => window.postMessage({ kind: 'share', state: 'live', available: true, name: 'Ada', visibility: 'link', orgSharing: false, teamUrl: '', url: 'https://x.test/s1', visitors: [], notice: false }, '*'));
const app = page.frameLocator('[data-testid=app-frame]');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const frameOf = (key: string) => page.locator(`[data-testid=canvas-frame][data-key="${key}"]`);

type Shot = { t: number; file: string };
const shots: Shot[] = [];
const cuts: { from: number; to: number }[] = [];
let recording = false;
let counter = 0;
cdp.on('Page.screencastFrame', async (f: { data: string; metadata: { timestamp: number }; sessionId: number }) => {
  const file = join(frameDir, `${String(counter++).padStart(6, '0')}.jpg`);
  writeFileSync(file, Buffer.from(f.data, 'base64'));
  shots.push({ t: f.metadata.timestamp, file });
  await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => undefined);
});
const now = () => Date.now() / 1000;
async function cut<T>(work: () => Promise<T>): Promise<T> {
  const from = now();
  const out = await work();
  cuts.push({ from, to: now() });
  return out;
}

await page.evaluate(() => {
  document.documentElement.style.overflow = 'hidden';
  document.documentElement.style.background = '#000';
  const cur = document.createElement('div');
  cur.id = 'demo-cursor';
  cur.style.cssText = 'position:fixed;left:0;top:0;width:34px;height:34px;z-index:2147483646;pointer-events:none;transform:translate(-100px,-100px);transition:transform 800ms cubic-bezier(.77,0,.18,1);filter:drop-shadow(0 3px 6px #0008)';
  cur.innerHTML = '<svg width="34" height="34" viewBox="0 0 24 24"><path d="M3 2l7.5 19 2.6-7.9L21 10.5z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  document.documentElement.appendChild(cur);
  const title = document.createElement('div');
  title.id = 'demo-title';
  title.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#000;color:#fff;display:grid;place-items:center;font:600 230px/1 -apple-system,"SF Pro Display",Inter,system-ui,sans-serif;letter-spacing:-0.05em;opacity:1;transition:opacity 900ms cubic-bezier(.87,0,.13,1);pointer-events:none';
  document.documentElement.appendChild(title);
});

const showTitle = async (text: string | null, hold: number) => {
  await page.evaluate((t) => {
    const el = document.getElementById('demo-title')!;
    if (t !== null) {
      el.textContent = t;
    }
    el.style.opacity = t === null ? '0' : '1';
  }, text);
  await sleep(hold);
};

let cam = { s: 1, tx: 0, ty: 0 };
async function camera(s: number, tx: number, ty: number, ms = 950) {
  cam = { s, tx, ty };
  await page.evaluate(([scale, x, y, dur]) => {
    const b = document.body;
    b.style.transformOrigin = '0 0';
    b.style.transition = `transform ${dur}ms cubic-bezier(.87,0,.13,1.03)`;
    b.style.transform = `translate(${x}px,${y}px) scale(${scale})`;
  }, [s, tx, ty, ms] as const);
  await sleep(ms + 200);
}
type Box = { x: number; y: number; width: number; height: number };
async function focus(box: Box, fill = 0.55, max = 2.4, ms = 950) {
  const px = (box.x - cam.tx) / cam.s;
  const py = (box.y - cam.ty) / cam.s;
  const w = box.width / cam.s;
  const h = box.height / cam.s;
  const s = Math.max(1, Math.min(max, (WIDTH * fill) / w, (HEIGHT * fill) / h));
  const tx = Math.min(0, Math.max(WIDTH * (1 - s), WIDTH / 2 - (px + w / 2) * s));
  const ty = Math.min(0, Math.max(HEIGHT * (1 - s), HEIGHT / 2 - (py + h / 2) * s));
  await camera(s, tx, ty, ms);
}
const wide = (ms = 950) => camera(1, 0, 0, ms);

let at = { x: 960, y: 700 };
const eased = (t: number) => (t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2);
async function moveTo(x: number, y: number, ms = 650) {
  await page.evaluate(([cx, cy, dur]) => {
    const c = document.getElementById('demo-cursor')!;
    c.style.transition = `transform ${dur}ms cubic-bezier(.77,0,.18,1)`;
    c.style.transform = `translate(${cx - 6}px,${cy - 4}px)`;
  }, [x, y, ms] as const);
  const steps = Math.max(6, Math.round(ms / 60));
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(at.x + (x - at.x) * eased(i / steps), at.y + (y - at.y) * eased(i / steps));
    await sleep(ms / steps);
  }
  at = { x, y };
}
async function ripple() {
  await page.evaluate(([x, y]) => {
    const r = document.createElement('div');
    r.style.cssText = `position:fixed;left:${x - 30}px;top:${y - 30}px;width:60px;height:60px;border-radius:50%;border:4px solid #ff6a1a;z-index:2147483645;pointer-events:none;opacity:.9;transform:scale(.3);transition:transform 520ms cubic-bezier(.16,1,.3,1),opacity 520ms`;
    document.documentElement.appendChild(r);
    requestAnimationFrame(() => requestAnimationFrame(() => ((r.style.transform = 'scale(1.5)'), (r.style.opacity = '0'))));
    setTimeout(() => r.remove(), 700);
  }, [at.x, at.y]);
}
type Target = ReturnType<typeof page.locator>;
const centerOf = async (loc: Target): Promise<Box> => (await loc.boundingBox())!;
async function click(loc: Target, dx = 0.5, dy = 0.5, ms = 650) {
  const b = await centerOf(loc);
  await moveTo(b.x + b.width * dx, b.y + b.height * dy, ms);
  await sleep(180);
  await ripple();
  await page.mouse.down();
  await sleep(70);
  await page.mouse.up();
  await sleep(400);
}
async function hover(loc: Target, dx = 0.5, dy = 0.5) {
  const b = await centerOf(loc);
  await moveTo(b.x + b.width * dx, b.y + b.height * dy);
}
async function drag(from: { x: number; y: number }, to: { x: number; y: number }) {
  await moveTo(from.x, from.y);
  await sleep(150);
  await page.mouse.down();
  const steps = 24;
  for (let i = 1; i <= steps; i++) {
    const t = eased(i / steps);
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t;
    await page.mouse.move(x, y);
    await page.evaluate(([cx, cy]) => {
      const c = document.getElementById('demo-cursor')!;
      c.style.transition = 'none';
      c.style.transform = `translate(${cx - 6}px,${cy - 4}px)`;
    }, [x, y] as const);
    await sleep(28);
  }
  await page.mouse.up();
  at = to;
}
const HUMAN_MS = 80;
const HOLD = 0.3;
const percentNow = async () => parseInt(await page.locator('[data-testid=canvas-percent]').innerText());
async function canvasZoom(target: number, around: { x: number; y: number }) {
  await moveTo(around.x, around.y);
  await page.keyboard.down('Control');
  for (let i = 0; i < 120 && Math.abs((await percentNow()) - target) > 3; i++) {
    await page.mouse.wheel(0, (await percentNow()) < target ? -12 : 12);
    await sleep(34);
  }
  await page.keyboard.up('Control');
  await sleep(500);
}
const type = (loc: Target, text: string) => loc.pressSequentially(text, { delay: HUMAN_MS });

const routeFor = (route: string) => page.locator('[data-testid=canvas-row]').filter({ hasText: route });
const chipsReady = (route: string) => page.waitForFunction((r) => {
  const row = [...document.querySelectorAll('[data-testid=canvas-row]')].find((el) => (el.textContent ?? '').replace(el.querySelector('[data-testid=canvas-chip]')?.textContent ?? '', '').trim() === r);

  return Boolean(row?.querySelector('[data-testid=canvas-chip]')?.textContent?.includes('branch'));
}, route, { timeout: SNAP_TIMEOUT_MS });
const chipOf = (route: string) => page.locator('[data-testid=canvas-row]').filter({ hasText: route }).locator('[data-testid=canvas-chip]');
const framesSnapped = (prefix: string, n: number) => page.waitForFunction(([p, count]) => {
  const frames = [...document.querySelectorAll(`[data-testid=canvas-frame][data-key^="${p}::branch:"]`)];

  return frames.length >= Number(count) && frames.every((f) => f.getAttribute('data-snap') === 'true');
}, [prefix, String(n)] as const, { timeout: SNAP_TIMEOUT_MS });
const openCanvas = async () => {
  await page.locator('[data-testid=flows-mode]').click();
  await page.locator('[data-testid=pages-canvas]').waitFor();
};

await page.locator('[data-testid=flows-mode]').click();
await page.locator('[data-testid=pages-canvas]').waitFor();
await page.waitForFunction(() => [...document.querySelectorAll('[data-testid=canvas-frame]')].filter((f) => f.querySelector('.manual') === null).every((f) => f.getAttribute('data-snap') === 'true'), undefined, { timeout: SNAP_TIMEOUT_MS });
await chipsReady('/calendar');
await chipsReady('/');
await page.keyboard.press('Escape');
await page.locator('[data-testid=pages-canvas]').waitFor({ state: 'detached' });

recording = true;
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: WIDTH, maxHeight: HEIGHT, everyNthFrame: 1 });
const startedAt = now();
await sleep(600);

await showTitle('flows', 2600);
await showTitle(null, 1400);

await click(page.locator('[data-testid=flows-mode]'));
await cut(async () => {
  await page.locator('[data-testid=pages-canvas]').waitFor();
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid=canvas-frame]')].filter((f) => f.querySelector('.manual') === null).every((f) => f.getAttribute('data-snap') === 'true'), undefined, { timeout: SNAP_TIMEOUT_MS });
  await chipsReady('/calendar');
  await chipsReady('/');
  await sleep(800);
});
await sleep(Math.round(2800 * HOLD));

const dot = page.locator('[data-testid=flow-dot]').first();
await focus(await centerOf(dot), 0.3, 1.9);
await hover(dot);
await sleep(Math.round(3200 * HOLD));
await wide();
await sleep(600);

await click(chipOf('/calendar'));
await cut(() => framesSnapped('/calendar', 2));
await sleep(Math.round(3000 * HOLD));
const calendarKeys = await page.evaluate(() => [...document.querySelectorAll('[data-testid=canvas-frame][data-key^="/calendar::branch:"]')].map((f) => f.getAttribute('data-key')!));
const rowBox = await centerOf(frameOf(calendarKeys[0]));
const rowBox2 = await centerOf(frameOf(calendarKeys[1]));
await focus({ x: rowBox.x, y: rowBox.y - 40, width: rowBox2.x + rowBox2.width - rowBox.x, height: rowBox.height + 40 }, 0.9, 2.2);
await sleep(Math.round(3600 * HOLD));
await wide();

await click(frameOf(calendarKeys[0]).locator('[data-testid=canvas-open]'));
await cut(async () => {
  await app.locator('.menu[role=menu]').waitFor({ state: 'visible', timeout: 60_000 });
  await sleep(1200);
});
await sleep(Math.round(1800 * HOLD));
const item = app.getByRole('menuitem', { name: 'New event' });
await focus(await centerOf(item), 0.35, 2.0);
await click(item);
await sleep(Math.round(1500 * HOLD));
await wide();
await sleep(500);
await item.dblclick({ position: { x: 20, y: 10 } });
await page.keyboard.press('Meta+a');
await type(page.locator('body'), 'New meeting');
await page.keyboard.press('Enter');
await sleep(Math.round(1800 * HOLD));
const fillHex = page.locator('[data-testid=properties]').getByLabel('Fill hex').first();
await click(fillHex);
await page.keyboard.press('Meta+a');
await type(page.locator('body'), '#ff6a1a');
await page.keyboard.press('Enter');
await sleep(500);
console.log('item colour', await app.getByRole('menuitem').first().evaluate((el) => getComputedStyle(el).color).catch(() => 'n/a'));
await sleep(Math.round(2800 * HOLD));

await page.locator('[data-testid=address]').fill('/');
await page.keyboard.press('Enter');
await cut(() => sleep(2500));
await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
await page.keyboard.press('g');
await page.locator('[data-testid=pages-canvas]').waitFor({ timeout: 2500 }).catch(() => click(page.locator('[data-testid=flows-mode]')));
await cut(async () => {
  await page.locator('[data-testid=pages-canvas]').waitFor();
  await sleep(2500);
});
await sleep(Math.round(1400 * HOLD));

await click(page.locator('[data-testid=canvas-record-first]'));
await page.locator('[data-testid=record-bar]').waitFor();
await sleep(Math.round(1500 * HOLD));
await click(app.getByText('Get started'));
await sleep(Math.round(2200 * HOLD));
await click(app.getByLabel('Company'));
await type(app.getByLabel('Company'), 'Acme');
await sleep(Math.round(1200 * HOLD));
await click(app.getByRole('button', { name: 'Create account' }));
await sleep(Math.round(2400 * HOLD));
await click(page.locator('[data-testid=record-stop]'));
await sleep(700);
await type(page.locator('[data-testid=record-name]'), 'Onboarding');
await sleep(800);
await click(page.locator('[data-testid=record-save]'));
await cut(async () => {
  await page.locator('[data-testid=pages-canvas]').waitFor();
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=flow-snap]').length === 4, undefined, { timeout: SNAP_TIMEOUT_MS });
  await sleep(1000);
});
const snaps = page.locator('[data-testid=flow-snap]');
{
  const mid = await centerOf(snaps.nth(1));
  await canvasZoom(46, { x: mid.x + mid.width, y: mid.y + mid.height / 2 });
  await page.mouse.wheel(0, 0);
}
const firstSnap = await centerOf(snaps.first());
const lastSnap = await centerOf(snaps.last());
await focus({ x: firstSnap.x, y: firstSnap.y - 70, width: lastSnap.x + lastSnap.width - firstSnap.x, height: firstSnap.height + 70 }, 0.92, 2.0);
await sleep(Math.round(3600 * HOLD));

await page.keyboard.press('n');
await page.locator('[data-testid=sticky-note]').waitFor();
await sleep(900);
await type(page.locator('[data-testid=note-text]'), 'validate on blur?');
await click(page.locator('[data-testid=note-tone]'));
await sleep(Math.round(2200 * HOLD));

await page.locator('[data-testid=canvas-snap-comment]').waitFor();
await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
await page.keyboard.press('c');
await focus(await centerOf(snaps.nth(1)), 0.62, 2.4);
const second = await centerOf(snaps.nth(1));
const unit = second.width / 1280;
const fieldY = second.y + second.height * 0.56;
await drag({ x: second.x + second.width * 0.08, y: fieldY }, { x: second.x + second.width * 0.66, y: fieldY + second.height * 0.065 });
await page.locator('[data-testid=comment-composer]').waitFor({ timeout: 15_000 });
await wide(900);
await type(page.locator('[data-testid=comment-input]'), 'Make this field taller');
await sleep(600);
await click(page.locator('[data-testid=comment-send]'));
await page.locator('[data-testid=snap-pin]').first().waitFor({ timeout: 15_000 }).catch(async (e) => {
  console.log('stored', stored.length, JSON.stringify(stored[0]?.selector));
  await page.screenshot({ path: '/tmp/x/pinfail.png' });
  throw e;
});
await focus(await centerOf(snaps.nth(1)), 0.62, 2.4);
await sleep(Math.round(3200 * HOLD));
await wide();
void unit;

write('src/routes/signup/+page.svelte', `<header class="bar"><b>Northwind</b><a href="/">Home</a></header><section style="padding:90px 56px 40px"><h1 style="font-size:84px;margin:0">Create your account</h1></section><form style="display:grid;gap:20px;max-width:560px;padding:0 56px"><input name="firm" aria-label="Firm" placeholder="Firm" /><div class="btn">Create account</div></form>`);
await cut(() => sleep(4500));
await wide();
await hover(page.locator('[data-testid=flow-replay]'));
await sleep(200);
await ripple();
await page.locator('[data-testid=flow-replay]').evaluate((el) => (el as HTMLElement).click());
await cut(async () => {
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=flow-broken]').length > 0, undefined, { timeout: 120_000 });
  await page.waitForFunction(() => document.querySelector('[data-testid=flow-replay]')?.textContent === 'Replay', undefined, { timeout: 60_000 });
  await sleep(800);
});
const failed = await centerOf(page.locator('[data-testid=flow-snap][data-failed=true]'));
await focus({ x: failed.x, y: failed.y - 70, width: failed.width, height: failed.height + 70 }, 0.75, 2.0);
await sleep(Math.round(3600 * HOLD));
await wide();
await sleep(600);

await page.evaluate(() => {
  const el = document.getElementById('demo-title')!;
  el.style.transition = 'opacity 900ms cubic-bezier(.87,0,.13,1)';
});
await showTitle('flows · feega.app', 3000);
await page.evaluate(() => (document.getElementById('demo-title')!.style.opacity = '0'));
await showTitle(null, 0);
await page.evaluate(() => ((document.getElementById('demo-title')!.style.opacity = '1'), (document.getElementById('demo-title')!.textContent = 'flows')));
await sleep(Math.round(1200 * HOLD));
const endedAt = now();
await cdp.send('Page.stopScreencast');
await sleep(300);

const kept: Shot[] = [];
let removed = 0;
const sortedCuts = cuts.filter((c) => c.to - c.from > 0.4);
for (const s of shots) {
  if (s.t < startedAt - 1 || s.t > endedAt + 5) {
    continue;
  }
  const inCut = sortedCuts.some((c) => s.t >= c.from && s.t <= c.to);
  if (inCut) {
    continue;
  }
  kept.push({ t: s.t - sortedCuts.filter((c) => c.to <= s.t).reduce((sum, c) => sum + (c.to - c.from), 0), file: s.file });
  removed++;
}
void removed;
const list = kept.map((s, i) => `file '${s.file}'\nduration ${Math.max(1 / FPS, (kept[i + 1]?.t ?? s.t + 0.5) - s.t).toFixed(4)}`).join('\n') + `\nfile '${kept.at(-1)!.file}'\n`;
writeFileSync(join(frameDir, 'list.txt'), list);
const base = join(OUT, 'flows-demo-16x9.mp4');
const ff = (args: string[]) => spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' });
ff(['-f', 'concat', '-safe', '0', '-i', join(frameDir, 'list.txt'), '-vf', `fps=${FPS},scale=${WIDTH}:${HEIGHT}:flags=lanczos,format=yuv420p`, '-c:v', 'libx264', '-crf', '14', '-preset', 'slow', '-movflags', '+faststart', base]);
ff(['-i', base, '-filter_complex', '[0:v]split[a][b];[a]scale=1080:1350:force_original_aspect_ratio=increase,crop=1080:1350,boxblur=40:10,eq=brightness=-0.25[bg];[b]scale=1080:-2[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,format=yuv420p', '-c:v', 'libx264', '-crf', '15', '-preset', 'slow', '-movflags', '+faststart', join(OUT, 'flows-demo-4x5.mp4')]);
rmSync(frameDir, { recursive: true, force: true });
console.log('done', kept.length, 'frames');
process.exit(0);
