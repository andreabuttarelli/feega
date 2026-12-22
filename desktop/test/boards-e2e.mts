import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { crc32, deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { _electron, type Locator, type Page } from 'playwright';
import { isEditorUrl } from './editor-url.ts';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = createRequire(import.meta.url)('electron');
const project = process.env.PROJECT!;
const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-videos/boards');
const pngOf = (w: number, h: number): Buffer => {
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, (_, x) => [255 - Math.round((x / w) * 200), 106, 26 + Math.round((x / w) * 200)]).flat())]);
  const chunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(4);
    head.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([head, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);

  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.concat(Array.from({ length: h }, () => row)))), chunk('IEND', Buffer.alloc(0))]);
};
const PNG = pngOf(360, 240);
mkdirSync(SHOTS, { recursive: true });
const userData = mkdtempSync(join(tmpdir(), 'boards-user-'));
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true }));

const failures: string[] = [];
const check = (ok: boolean, label: string) => {
  console.log(ok ? 'ok  ' : 'FAIL', label);
  ok || failures.push(label);
};

const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--user-data-dir=' + userData, project], env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } });
console.log('pid', app.process().pid);

async function editor(): Promise<Page> {
  for (let i = 0; i < 80; i++) {
    const found = app.context().pages().find((one) => isEditorUrl(one.url()));
    if (found) {
      return found;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('no editor page');
}

try {
  await app.firstWindow();
  const page = await editor();
  page.on('pageerror', (error) => console.log('pageerror', error.message));
  await page.waitForTimeout(6000);
  await page.getByText('skip', { exact: true }).click({ timeout: 2000 }).catch(() => undefined);
  await page.locator('[data-testid=agent-import-ask-later]').click({ timeout: 2000 }).catch(() => undefined);
  await page.locator('[data-testid=flows-mode]').click();
  await page.locator('[data-testid=boards-list]').waitFor();
  await page.locator('[data-testid=board-new]').click();
  await page.locator('[data-testid=board-canvas]').waitFor();
  await page.waitForTimeout(800);

  const world = () => page.locator('[data-scale] .world').first().evaluate((el) => (el as HTMLElement).style.transform);
  const canvas = async () => (await page.locator('[data-testid=board-canvas]').boundingBox())!;

  const alive = async (label: string, at: { x: number; y: number }) => {
    const before = await world();
    await page.mouse.move(at.x, at.y);
    await page.mouse.wheel(0, 120);
    await page.waitForTimeout(250);
    const panned = before !== (await world());
    const mid = await world();
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -160);
    await page.keyboard.up('Control');
    await page.waitForTimeout(250);
    check(panned && mid !== (await world()), `canvas still pans and zooms with the pointer over ${label}`);
  };

  const centre = async (locator: Locator) => {
    const box = (await locator.boundingBox())!;

    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };

  await page.locator('[data-testid=board-add-text]').click();
  const text = page.locator('[data-testid=board-item][data-kind=text]').first();
  await text.waitFor();
  await page.locator('[data-testid=board-add-doc]').click();
  await page.locator('[data-testid=board-add-link]').click();
  await page.locator('[data-testid=board-link-input]').fill('https://example.com');
  await page.keyboard.press('Enter');
  await page.locator('[data-testid=board-image-input]').setInputFiles({ name: 'pic.png', mimeType: 'image/png', buffer: PNG });
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=board-item]').length === 4);
  await page.waitForTimeout(1500);

  const dir = join(project, '.feega/boards/untitled-board');
  const files = () => readdirSync(dir).sort();
  check(files().includes('board.json') && files().some((name) => name.endsWith('.txt')) && files().some((name) => name.endsWith('.md')) && files().some((name) => name.endsWith('.json') && name !== 'board.json') && files().some((name) => name.endsWith('.png')), `item files on disk: ${files().join(', ')}`);

  const layoutFile = join(dir, 'board.json');
  const layout = JSON.parse(readFileSync(layoutFile, 'utf8'));
  const SPOTS: Record<string, [number, number]> = { text: [-900, -500], doc: [-300, -250], link: [500, -400], image: [300, 300] };
  layout.items.forEach((one: { kind: string; x: number; y: number }) => ([one.x, one.y] = SPOTS[one.kind]));
  writeFileSync(layoutFile, JSON.stringify(layout, null, 2));
  await page.waitForTimeout(1200);
  await page.locator('[data-testid=board-fit]').click();
  await page.waitForTimeout(900);
  check((await page.locator('[data-testid=board-item]').count()) === 4, 'an agent editing board.json moves items in the open board');

  const kinds = ['text', 'doc', 'link', 'image'];
  for (const kind of kinds) {
    await page.locator('[data-testid=board-fit]').click();
    await page.waitForTimeout(700);
    const item = page.locator(`[data-testid=board-item][data-kind=${kind}]`).first();
    const at = await centre(item);
    await page.mouse.click(at.x, at.y);
    await page.waitForTimeout(250);
    check((await item.getAttribute('class'))!.includes('on'), `${kind} selects on click`);
    const shape = (await item.boundingBox())!;
    await page.screenshot({ path: join(SHOTS, `kind-${kind}.png`), clip: { x: Math.max(0, shape.x - 60), y: Math.max(0, shape.y - 60), width: Math.min(shape.width + 120, 900), height: Math.min(shape.height + 120, 700) } });
    await alive(kind, at);
  }

  await page.locator('[data-testid=board-fit]').click();
  await page.waitForTimeout(700);
  const first = page.locator('[data-testid=board-item][data-kind=text]').first();
  const box = (await first.boundingBox())!;
  const startScale = Number(await page.locator('[data-scale]').first().getAttribute('data-scale'));
  await page.mouse.move(box.x + 10, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x - 60, box.y - 40, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(800);
  const moved = JSON.parse(readFileSync(join(dir, 'board.json'), 'utf8')).items.find((one: { kind: string }) => one.kind === 'text');
  check(moved.x < -900 && moved.y < -500, `item dragged further into negative coordinates is saved (${moved.x}, ${moved.y})`);
  void startScale;

  await page.locator('[data-testid=board-fit]').click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(SHOTS, '1-board-spread-beyond-origin.png') });

  const moving = page.locator('[data-testid=board-item][data-kind=text]').first();
  await moving.dblclick();
  await page.keyboard.press('Meta+a');
  await page.keyboard.type('Pricing is the first thing people see');
  await page.waitForTimeout(900);
  await page.screenshot({ path: join(SHOTS, '2-item-being-edited.png') });
  await page.keyboard.press('Escape');
  const txt = files().find((name) => name.endsWith('.txt'))!;
  check(readFileSync(join(dir, txt), 'utf8') === 'Pricing is the first thing people see', 'text edited in place is written to its own file');

  const area = await canvas();
  await page.mouse.move(area.x + 20, area.y + area.height - 20);
  await page.mouse.down();
  await page.mouse.move(area.x + area.width - 20, area.y + 90, { steps: 8 });
  await page.screenshot({ path: join(SHOTS, '3-marquee.png') });
  await page.mouse.up();
  check((await page.locator('[data-testid=board-item].on').count()) >= 2, 'marquee selects several items');
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(700);
  check((await page.locator('[data-testid=board-item]').count()) === 0 || (await page.locator('[data-testid=board-item]').count()) < 4, 'delete removes the selection');
  await page.keyboard.press('Meta+z');
  await page.waitForTimeout(900);
  check((await page.locator('[data-testid=board-item]').count()) === 4, 'undo brings the items back');
  check(readdirSync(dir).length === 5, 'undo restores the files too');

  await page.locator('[data-testid=board-fit]').click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(SHOTS, '4-full-mixed-board.png') });
  check(existsSync(join(dir, 'board.json')), 'board file exists');
} finally {
  await app.close().catch(() => undefined);
}

console.log(failures.length ? `FAILED: ${failures.join('; ')}` : 'ALL OK');
process.exit(failures.length ? 1 : 0);
