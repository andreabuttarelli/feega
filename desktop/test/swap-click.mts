import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type Page } from 'playwright';
import sharp from 'sharp';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = createRequire(DESKTOP + '/package.json')('electron');
const project = process.env.PROJECT!;
const WORK = mkdtempSync(join(tmpdir(), 'sc-'));
const PICTURES_WAIT_MS = 90_000;
const CLICK_DELAYS_MS = [0, 40, 90, 110, 160, 400];
const FLASH_WATCH_MS = 1200;
const FLASH_STEP_MS = 40;
const BLANK_STDDEV = 3;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

mkdirSync(join(WORK, 'user'), { recursive: true });
writeFileSync(join(WORK, 'user/settings.json'), JSON.stringify({ openDirs: [project], skipped: true, onboarded: true, createdProject: true, inviteDismissed: true }));
mkdirSync(join(WORK, 'home/.config/feega'), { recursive: true });
writeFileSync(join(WORK, 'home/.config/feega/onboarding.json'), JSON.stringify({ seen: 'seen' }));
const app = await _electron.launch({
  executablePath: electronPath,
  args: [DESKTOP, '--user-data-dir=' + join(WORK, 'user'), project],
  env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_HOME: join(WORK, 'home'), FEEGA_RUNS_DIR: join(WORK, 'r') }
});
try {
  let page: Page | undefined;
  for (let i = 0; i < 240 && !page; i++) {
    page = app.context().pages().find((one) => /^http:\/\/127\.0\.0\.1/.test(one.url()));
    page ?? (await sleep(250));
  }
  await page!.locator('[data-testid=design-mode]').click();
  const frames = page!.locator('[data-testid=pages-canvas] [data-testid=canvas-frame]');
  const started = Date.now();
  while (Date.now() - started < PICTURES_WAIT_MS && (await frames.evaluateAll((all) => all.slice(0, 2).filter((f) => f.getAttribute('data-snap') === 'true' && f.getAttribute('data-live') !== 'true').length)) < 1) {
    await sleep(250);
  }
  const phone = frames.nth(1);
  const phoneHit = phone.locator('[data-testid=canvas-open]');
  await page!.evaluate(() => {
    (window as unknown as { __clicks: string[] }).__clicks = [];
    document.addEventListener('click', (event) => (event.target as HTMLElement).closest('[data-testid=canvas-open]') && (window as unknown as { __clicks: string[] }).__clicks.push('hit'), true);
    const hit = document.querySelectorAll('[data-testid=pages-canvas] [data-testid=canvas-frame]')[1].querySelector('[data-testid=canvas-open]') as HTMLElement & { __same?: boolean };
    hit.__same = true;
  });
  const box = (await phone.boundingBox())!;
  const viewportH = await page!.evaluate(() => window.innerHeight);
  const centre = { x: box.x + box.width / 2, y: Math.min(box.y + box.height / 2, viewportH - 160) };
  console.log('POINT', JSON.stringify(await page!.evaluate(({ x, y }) => { const el = document.elementFromPoint(x, y) as HTMLElement | null; return { tag: el?.tagName, cls: el?.className?.toString().slice(0, 60), test: el?.getAttribute('data-testid'), disabled: (el as HTMLButtonElement | null)?.disabled }; }, centre)));
  const results: object[] = [];
  for (const delay of CLICK_DELAYS_MS) {
    await page!.mouse.move(centre.x, 20);
    await sleep(1500);
    await page!.evaluate(() => ((window as unknown as { __clicks: string[] }).__clicks.length = 0));
    await page!.mouse.move(centre.x, centre.y);
    await sleep(delay);
    await page!.mouse.down();
    await page!.mouse.up();
    await sleep(200);
    const seen = await page!.evaluate(() => ({ clicks: (window as unknown as { __clicks: string[] }).__clicks.length, sameButton: Boolean((document.querySelectorAll('[data-testid=pages-canvas] [data-testid=canvas-frame]')[1].querySelector('[data-testid=canvas-open]') as { __same?: boolean } | null)?.__same) }));
    results.push({ clickAfterHoverMs: delay, ...seen });
  }
  console.log('CLICKS', JSON.stringify(results));

  await page!.mouse.move(centre.x, 20);
  await sleep(1500);
  const clip = { x: box.x + 4, y: box.y + 40, width: Math.max(8, box.width - 8), height: Math.min(300, box.height - 80) };
  const cdp = await app.context().newCDPSession(page!);
  const shots: { at: number; data: string }[] = [];
  const first = { at: 0 };
  cdp.on('Page.screencastFrame', (frame: { data: string; sessionId: number }) => {
    shots.push({ at: Date.now(), data: frame.data });
    void cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => undefined);
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 70, everyNthFrame: 1 });
  await sleep(300);
  first.at = Date.now();
  await page!.mouse.move(centre.x, centre.y);
  await sleep(FLASH_WATCH_MS);
  await cdp.send('Page.stopScreencast');
  const shotSize = await sharp(Buffer.from(shots[shots.length - 1].data, 'base64')).metadata();
  const ratio = (shotSize.width ?? 1) / (await page!.evaluate(() => window.innerWidth));
  const blankAt: number[] = [];
  for (const shot of shots.filter((one) => one.at >= first.at)) {
    const region = { left: Math.round(clip.x * ratio), top: Math.round(clip.y * ratio), width: Math.round(clip.width * ratio), height: Math.round(clip.height * ratio) };
    const { channels } = await sharp(Buffer.from(shot.data, 'base64')).extract(region).stats();
    channels.slice(0, 3).every((c) => c.stdev < BLANK_STDDEV) && blankAt.push(shot.at - first.at);
  }
  console.log('FLASH', JSON.stringify({ frames: shots.filter((one) => one.at >= first.at).length, blankFrames: blankAt.length, blankAt, liveAt: (await phone.getAttribute('data-live')) }));
  void phoneHit;
  const lost = (results as { clicks: number }[]).filter((r) => r.clicks !== 1).length;
  process.exitCode = lost + blankAt.length > 0 ? 1 : 0;
} finally {
  await app.close().catch(() => undefined);
  rmSync(WORK, { recursive: true, force: true });
}
process.exit(process.exitCode ?? 0);
