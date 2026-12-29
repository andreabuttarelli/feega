import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('./fixtures/shadcn-dashboard', import.meta.url));
const MODULES = join(SITE, 'node_modules');
const SETTLE_MS = 1500;
const STEP_PAUSE_MS = 1500;
const SNAP_TIMEOUT_MS = 180_000;
const DIFF_CHANNEL_DELTA = 24;
const results: Record<string, unknown> = {};
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'flows-dash-'));
cpSync(SITE, root, { recursive: true, filter: (from) => !/node_modules|\.next/.test(from) });
symlinkSync(MODULES, join(root, 'node_modules'));

const panel = await openPanel(root, DARK);
const { page } = panel;
await page.setViewportSize({ width: 1600, height: 1000 });
const app = page.frameLocator('[data-testid=app-frame]');
const flowsDir = join(root, '.feega/flows');
const pause = (ms = STEP_PAUSE_MS) => page.waitForTimeout(ms);

async function diffPercent(a: Buffer, b: Buffer): Promise<number> {
  const size = { width: 800, height: 500 };
  const left = await sharp(a).resize({ ...size, fit: 'fill' }).removeAlpha().raw().toBuffer();
  const right = await sharp(b).resize({ ...size, fit: 'fill' }).removeAlpha().raw().toBuffer();
  let differing = 0;
  for (let i = 0; i < left.length; i += 3) {
    const delta = Math.max(Math.abs(left[i] - right[i]), Math.abs(left[i + 1] - right[i + 1]), Math.abs(left[i + 2] - right[i + 2]));
    differing += delta > DIFF_CHANNEL_DELTA ? 1 : 0;
  }

  return (differing / (left.length / 3)) * 100;
}

const origin = () => new URL(page.frames().find((f) => f !== page.mainFrame() && /localhost|127\.0\.0\.1/.test(f.url()) && !f.url().includes(':5999') && !f.url().includes(`:${process.env.PANEL_PORT ?? 5999}`))!.url()).origin;

await page.waitForTimeout(8000);
await page.screenshot({ path: join(SHOTS, '00-start.png') });
await app.getByRole('heading', { name: 'Sign in' }).waitFor({ state: 'attached', timeout: 180_000 });
const ONLY = process.env.ONLY;
const record = async (name: string, startPath: string | null, play: () => Promise<void>, forkKey?: string) => {
  if (ONLY && !name.toLowerCase().includes(ONLY)) {
    return { count: 'skipped', saved: null };
  }
  if (forkKey) {
    await page.locator(`[data-testid=flow-snap][data-key="${forkKey}"] [data-testid=flow-branch-from]`).evaluate((el) => (el as HTMLElement).click());
  } else {
    const frame = page.frames().find((f) => f !== page.mainFrame() && f.url().startsWith(origin()))!;
    await frame.goto(`${origin()}${startPath}`);
    await pause(2500);
    await pause(3000);
    if ((await page.locator('[data-testid=canvas-record]').count()) === 0) {
      await page.locator('[data-testid=flows-mode]').click();
    }
    await page.locator('[data-testid=canvas-record]').click();
  }
  await page.locator('[data-testid=record-bar]').waitFor({ timeout: 120_000 });
  await pause();
  await play();
  const count = await page.locator('[data-testid=record-count]').innerText();
  await page.locator('[data-testid=record-stop]').click();
  await page.locator('[data-testid=record-name]').fill(name);
  await page.locator('[data-testid=record-save]').click();
  await page.locator('[data-testid=pages-canvas]').waitFor().catch(async (error) => {
    await page.screenshot({ path: join(SHOTS, `fail-${name}.png`) });
    console.log('record failed', name, count);
    throw error;
  });
  await pause(4000);
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const file = join(flowsDir, `${slug}.json`);
  const saved = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;

  return { count, saved };
};

const shotApp = async (name: string) => {
  const buffer = await page.locator('[data-testid=app-frame]').screenshot();
  writeFileSync(join(SHOTS, `live-${name}.png`), buffer);

  return buffer;
};

const live: Record<string, Buffer[]> = {};
const keep = (flow: string) => async () => {
  (live[flow] ??= []).push(await shotApp(`${flow}-${(live[flow]?.length ?? 0) + 1}`));
};

await page.context().clearCookies();
if (ONLY && ONLY !== 'login') {
  await page.context().addCookies([{ name: 'dash_session', value: 'ok', url: origin() }]);
}
const flows: Record<string, unknown> = {};

const loginShot = keep('login');
flows.login = await record('Login', '/login', async () => {
  await loginShot();
  await app.getByLabel('Email').fill('ada@example.test');
  await pause();
  await app.getByLabel('Password').fill('hunter2-fixture');
  await pause();
  await loginShot();
  await app.getByRole('button', { name: 'Sign in' }).click();
  await app.getByRole('heading', { name: 'Dashboard' }).waitFor({ timeout: 90_000 });
  await pause(3000);
  await loginShot();
});

const sideShot = keep('sidebar');
flows.sidebar = await record('Sidebar to Team', '/dashboard', async () => {
  await sideShot();
  await app.getByRole('button', { name: 'Settings' }).click();
  await pause();
  await sideShot();
  await app.getByRole('link', { name: 'Team' }).click();
  await app.getByRole('heading', { name: 'Team' }).waitFor({ timeout: 90_000 });
  await pause(3000);
  await sideShot();
});

const calShot = keep('calendar');
flows.calendar = await record('Calendar event', '/calendar', async () => {
  await calShot();
  await app.getByRole('button', { name: 'Design review' }).click();
  await pause();
  await calShot();
  await app.getByRole('button', { name: 'Close' }).click();
  await pause();
  await calShot();
});

const menuShot = keep('usermenu');
flows.usermenu = await record('User menu logout', '/dashboard', async () => {
  await menuShot();
  await app.getByRole('button', { name: 'User menu' }).click();
  await pause();
  await menuShot();
  await app.getByRole('menuitem', { name: 'Log out' }).click();
  await app.getByRole('heading', { name: 'Sign in' }).waitFor({ timeout: 90_000 });
  await pause(3000);
  await menuShot();
});

const forgotShot = keep('forgot');
flows.forgot = await record(
  'Forgot password',
  null,
  async () => {
    await forgotShot();
    await app.getByRole('link', { name: 'Forgot password?' }).click();
    await app.getByRole('heading', { name: 'Reset your password' }).waitFor({ timeout: 90_000 });
    await pause(3000);
    await forgotShot();
  },
  'login#0'
);
await page.keyboard.press('0');
await pause(1500);
await page.screenshot({ path: join(SHOTS, '01-branch-canvas.png') });

results.flows = flows;

const diffs: Record<string, number[]> = {};
for (const [slug, shots] of Object.entries(live)) {
  const slugName = { login: 'login', sidebar: 'sidebar-to-team', calendar: 'calendar-event', usermenu: 'user-menu-logout', forgot: 'forgot-password' }[slug]!;
  const saved = (flows[slug] as { saved: { steps: { image: string }[] } | null }).saved;
  diffs[slug] = [];
  for (let i = 0; i < (saved?.steps.length ?? 0); i++) {
    const path = join(flowsDir, saved!.steps[i].image);
    const stepFile = existsSync(path) ? readFileSync(path) : null;
    if (stepFile && shots[i]) {
      diffs[slug].push(await diffPercent(stepFile, shots[i]));
    }
  }
}
results.diffs = diffs;
await page.keyboard.press('0');
await pause(1500);
await page.screenshot({ path: join(SHOTS, '02-canvas-four-flows.png') });

const replay = async () => {
  const buttons = await page.locator('[data-testid=flow-replay]').count();
  const out: { broken: number; failed: string[] }[] = [];
  for (let i = 0; i < buttons; i++) {
    await page.locator('[data-testid=flow-replay]').nth(i).evaluate((el) => (el as HTMLElement).click());
    await page.waitForFunction((n) => document.querySelectorAll('[data-testid=flow-replay]')[n]?.textContent === 'Check again', i, { timeout: 120_000 }).catch(() => undefined);
    out.push({ broken: await page.locator('[data-testid=flow-broken]').count(), failed: await page.locator('[data-testid=flow-broken]').allInnerTexts() });
  }

  return out;
};
results.replayOne = await replay();
results.replayTwo = await replay();
await page.screenshot({ path: join(SHOTS, '03-canvas-after-replay.png') });

writeFileSync(join(SHOTS, 'results.json'), JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));

process.exit(0);
