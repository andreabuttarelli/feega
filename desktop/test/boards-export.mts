import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, chromium, type Page } from 'playwright';
import { isEditorUrl } from './editor-url.ts';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = createRequire(import.meta.url)('electron');
const project = process.env.PROJECT!;
const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-videos/boards');
const WIDTH = 1080;
const HEIGHT = 1350;
const TOLERANCE_CHANNEL = 40;
const TOLERANCE_SHARE = 0.01;
mkdirSync(SHOTS, { recursive: true });
const userData = process.env.USER_DATA ?? mkdtempSync(join(tmpdir(), 'boards-export-user-'));
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true }));

const failures: string[] = [];
const check = (ok: boolean, label: string) => {
  console.log(ok ? 'ok  ' : 'FAIL', label);
  ok || failures.push(label);
};

const POSTER = `export default function Poster() {
  return (
    <div style={{ width: ${WIDTH}, height: ${HEIGHT}, boxSizing: 'border-box', padding: 96, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: 'var(--background, #fbf7f0)', color: 'var(--foreground, #1b1a17)' }}>
      <p style={{ margin: 0, fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: 36, letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--accent, #e8590c)' }}>Lumen pricing</p>
      <h1 style={{ margin: 0, fontFamily: 'Fraunces, serif', fontSize: 148, lineHeight: 1, letterSpacing: '-0.03em', fontVariationSettings: "'opsz' 144, 'wght' 640" }}>Simple pricing for bright ideas</h1>
      <p style={{ margin: 0, fontFamily: 'Fraunces, serif', fontStyle: 'italic', fontSize: 44, fontVariationSettings: "'opsz' 9, 'wght' 380" }}>Pay monthly. Cancel any time, no questions asked.</p>
    </div>
  );
}
`;

const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--user-data-dir=' + userData, project], env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } });
console.log('pid', app.process().pid);
const browser = await chromium.launch();

const COMPARE = `async ({ a, b, channel }) => {
  const load = (data) => new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = 'data:image/png;base64,' + data;
  });
  const pixels = (image) => {
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    return context.getImageData(0, 0, canvas.width, canvas.height);
  };
  const one = pixels(await load(a));
  const two = pixels(await load(b));
  const sizes = one.width + 'x' + one.height + ' vs ' + two.width + 'x' + two.height;
  if (one.width !== two.width || one.height !== two.height) {
    return { share: 1, sizes };
  }
  let far = 0;
  for (let i = 0; i < one.data.length; i += 4) {
    const worst = Math.max(Math.abs(one.data[i] - two.data[i]), Math.abs(one.data[i + 1] - two.data[i + 1]), Math.abs(one.data[i + 2] - two.data[i + 2]));
    far += worst > channel ? 1 : 0;
  }
  return { share: far / (one.width * one.height), sizes };
}`;

const differences = (exported: Buffer, direct: Buffer, host: Page): Promise<{ share: number; sizes: string }> =>
  host.evaluate(`(${COMPARE})(${JSON.stringify({ a: exported.toString('base64'), b: direct.toString('base64'), channel: TOLERANCE_CHANNEL })})`) as Promise<{ share: number; sizes: string }>;

try {
  await app.firstWindow();
  let page: Page | undefined;
  for (let i = 0; i < 120 && !page; i++) {
    page = app.context().pages().find((one) => isEditorUrl(one.url()));
    page ?? (await new Promise((resolve) => setTimeout(resolve, 500)));
  }
  if (!page) {
    throw new Error('no editor page');
  }
  page.on('pageerror', (error) => console.log('pageerror', error.message));
  await page.waitForTimeout(6000);
  await page.getByText('skip', { exact: true }).click({ timeout: 2000 }).catch(() => undefined);
  await page.locator('[data-testid=agent-import-ask-later]').click({ timeout: 2000 }).catch(() => undefined);
  await page.locator('[data-testid=flows-mode]').click();
  await page.locator('[data-testid=boards-list]').waitFor();
  await page.locator('[data-testid=board-new]').click();
  await page.locator('[data-testid=board-canvas]').waitFor();
  await page.waitForTimeout(800);
  await page.locator('[data-testid=board-add-frame]').click();
  await page.locator('[data-testid=board-frame-preset][data-preset=post]').click();
  const frame = page.locator('[data-testid=canvas-frame]').first();
  await frame.locator('iframe').waitFor({ timeout: 30000 });

  const boardDir = join(project, '.feega/boards', readdirSync(join(project, '.feega/boards')).find((one) => existsSync(join(project, '.feega/boards', one, 'board.json')))!);
  const file = readdirSync(boardDir).find((one) => one.endsWith('.tsx'))!;
  writeFileSync(join(boardDir, file), POSTER);
  await page.waitForTimeout(4000);
  await page.locator('[data-testid=board-fit]').click();
  await page.waitForTimeout(800);
  const box = (await frame.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(500);
  await page.locator('[data-testid=board-export]').click();
  await page.locator('[data-testid=board-export-1]').click();
  await page.waitForTimeout(8000);
  await page.locator('[data-testid=board-export]').click();
  await page.locator('[data-testid=board-export-2]').click();
  await page.waitForTimeout(10000);

  const src = (await frame.locator('iframe').getAttribute('src'))!;
  const direct = new URL(src);
  direct.searchParams.delete('live');
  const results = join(boardDir, 'exports');
  const names = existsSync(results) ? readdirSync(results) : [];
  console.log('exports', names);
  const host = await browser.newPage();
  for (const scale of [1, 2]) {
    const name = names.find((one) => one.endsWith(`@${scale}x.png`));
    check(Boolean(name), `the ${scale}x export exists`);
    if (!name) {
      continue;
    }
    const exported = readFileSync(join(results, name));
    const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: scale });
    const shotPage = await context.newPage();
    await shotPage.goto(direct.toString());
    await shotPage.waitForFunction(() => document.querySelector('#root')?.children.length);
    await shotPage.evaluate(() => document.fonts.ready.then(() => undefined));
    await shotPage.waitForTimeout(500);
    const reference = await shotPage.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT } });
    await context.close();
    writeFileSync(join(SHOTS, `export-check-direct-${scale}x.png`), reference);
    writeFileSync(join(SHOTS, `export-check-export-${scale}x.png`), exported);
    const { share, sizes } = await differences(exported, reference, host);
    console.log(`${scale}x`, sizes, `differing pixels ${(share * 100).toFixed(2)}%`);
    check(share <= TOLERANCE_SHARE, `the ${scale}x export matches a direct browser screenshot (${(share * 100).toFixed(2)}% of pixels differ)`);
  }
} finally {
  await browser.close().catch(() => undefined);
  await app.close().catch(() => undefined);
}

console.log(failures.length ? `FAILED: ${failures.join(' | ')}` : 'ALL OK');
process.exit(failures.length ? 1 : 0);
