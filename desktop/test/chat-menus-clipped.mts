import { cpSync, mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron, type Page } from 'playwright';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const ROOT = join(DESKTOP, '..');
const SHOTS = process.env.SHOTS_DIR ?? '';
const electronPath: string = createRequire(process.env.ELECTRON_FROM ?? import.meta.url)('electron');
const MARGIN_PX = 8;
const SLACK_PX = 0.5;
const CORNER_INSET_PX = 14;
const CENTRE_SLACK_PX = 1;
const FLOAT_TARGETS = { middle: [0.5, 0.4], right: [0.82, 0.3], bottom: [0.5, 0.88], overRightBar: [0.97, 0.45] } as const;
const MENUS = [
  { label: 'history', trigger: 'ai-history', menu: 'history-card' },
  { label: 'agent', trigger: 'ai-agent-chip', menu: 'ai-agent-chip-menu' },
  { label: 'plus', trigger: 'ai-plus', menu: 'ai-plus-menu' },
  { label: 'provider', trigger: 'ai-agent', menu: 'ai-agent-menu' },
  { label: 'model', trigger: 'ai-model-chip', menu: 'ai-model-menu' }
];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const failures: string[] = [];
const check = (ok: boolean, label: string, detail = '') => {
  console.log(ok ? 'ok  ' : 'FAIL', label, ok ? '' : detail);
  ok || failures.push(label);
};

const tmp = realpathSync(mkdtempSync('/private/tmp/cm-'));
const project = join(tmp, 'landing');
const userData = join(tmp, 'u');
[userData, join(tmp, 'r'), join(tmp, 'h')].forEach((dir) => mkdirSync(dir));
cpSync(join(ROOT, 'landing'), project, { recursive: true, filter: (path) => !path.includes('node_modules') && !path.includes('.svelte-kit') });
symlinkSync(join(ROOT, 'packages'), join(tmp, 'packages'));
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true }));

const app = await _electron.launch({
  executablePath: electronPath,
  args: [DESKTOP, `--user-data-dir=${userData}`, project],
  env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_RUNS_DIR: join(tmp, 'r'), FEEGA_HOME: join(tmp, 'h') }
});

async function editor(): Promise<Page> {
  for (let i = 0; i < 400; i++) {
    const found = app.context().pages().find((one) => /^http:\/\/(127\.0\.0\.1|localhost)/.test(one.url()));
    if (found) {
      return found;
    }
    await sleep(500);
  }
  throw new Error('no editor page');
}

const resize = (w: number, h: number) => app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0].setSize(size[0], size[1]), [w, h]);

try {
  await app.firstWindow();
  const page = await editor();
  await sleep(5000);
  for (const one of app.context().pages()) {
    await one.getByText('Skip for now').click({ timeout: 30_000 }).catch(() => undefined);
    await one.getByText('Skip', { exact: true }).first().click({ timeout: 2000 }).catch(() => undefined);
  }
  await page.locator('[data-testid=rail-agent]').first().click({ timeout: 30_000 });
  await page.locator('[data-testid=ai-panel]').waitFor({ timeout: 60_000 });
  await sleep(1500);

  const dragTo = async (x: number, y: number) => {
    const box = (await page.locator('[data-testid=window-drag]').first().boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.3, box.y + 6);
    await page.mouse.down();
    await page.mouse.move(x, y, { steps: 12 });
    await page.mouse.up();
    await sleep(500);
  };
  const state = () => page.locator('[data-testid=chat-window]').first().getAttribute('data-state');

  const wholeMenu = async (scene: string, entry: (typeof MENUS)[number]) => {
    const trigger = page.locator(`[data-testid=${entry.trigger}]`).first();
    if ((await trigger.count()) === 0) {
      return;
    }
    if ((await trigger.evaluate((node) => node.tagName)) === 'DIV') {
      return;
    }
    await trigger.click();
    await sleep(500);
    const seen = await page.evaluate(
      ({ menu, inset }) => {
        const node = document.querySelector(`[data-testid=${menu}]`);
        if (!node) {
          return null;
        }
        const r = node.getBoundingClientRect();
        const corners = [[r.left + inset, r.top + inset], [r.right - inset, r.top + inset], [r.left + inset, r.bottom - inset], [r.right - inset, r.bottom - inset]];
        const hit = corners.every(([x, y]) => node.contains(document.elementFromPoint(x, y)));
        return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: innerWidth, h: innerHeight, hit };
      },
      { menu: entry.menu, inset: CORNER_INSET_PX }
    );
    const inside = seen !== null && seen.l >= MARGIN_PX - SLACK_PX && seen.r <= seen.w - MARGIN_PX + SLACK_PX && seen.t >= MARGIN_PX - SLACK_PX && seen.b <= seen.h - MARGIN_PX + SLACK_PX;
    check(inside && seen!.hit, `${scene} / ${entry.label}`, JSON.stringify(seen));
    SHOTS && (await page.screenshot({ path: join(SHOTS, `${entry.label}-${scene}.png`) }));
    await page.keyboard.press('Escape');
    await sleep(200);
    (await page.locator(`[data-testid=${entry.menu}]`).count()) > 0 && (await trigger.click());
    await sleep(200);
  };
  const centred = async (scene: string) => {
    const gap = await page.evaluate(() => {
      const chip = document.querySelector('[data-testid=ai-agent-chip]')!.getBoundingClientRect();
      const chat = document.querySelector('[data-testid=ai-panel]')!.getBoundingClientRect();
      return Math.abs((chip.left + chip.right) / 2 - (chat.left + chat.right) / 2);
    });
    check(gap <= CENTRE_SLACK_PX, `${scene} / agent chip centred on the chat`, `off by ${gap}`);
  };
  const allMenus = async (scene: string) => {
    await centred(scene);
    for (const entry of MENUS) {
      await wholeMenu(scene, entry);
    }
  };

  for (const [w, h] of [[1440, 900], [1100, 800]]) {
    await resize(w, h);
    await sleep(800);
    for (const [name, [fx, fy]] of Object.entries(FLOAT_TARGETS)) {
      await dragTo(w * fx, h * fy);
      const box = (await page.locator('[data-testid=chat-window]').first().boundingBox())!;
      check((await state()) === 'floating' && box.x > 0 && box.x + box.width <= w, `${w} ${name} is floating`, `${await state()} ${JSON.stringify(box)}`);
      await allMenus(`${name}-${w}`);
    }
    await dragTo(w - 4, h / 2);
    check((await state()) === 'docked-right', `${w} docked right`);
    await allMenus(`dock-right-${w}`);
    await dragTo(w / 2, h / 2);
    await dragTo(4, h / 2);
    check((await state()) === 'docked-left', `${w} docked left`);
    await allMenus(`dock-left-${w}`);
    await dragTo(w / 2, h / 2);
    await page.locator('[data-testid=window-expand]').click();
    await sleep(600);
    check((await page.locator('[data-testid=expanded-chats]').count()) === 1, `${w} full screen`);
    await allMenus(`fullscreen-${w}`);
    await page.locator('[data-testid=window-expand]').click();
    await sleep(500);
  }
} finally {
  console.log(failures.length === 0 ? 'ALL OK' : `${failures.length} FAILED`);
  await app.close().catch(() => undefined);
  process.exitCode = failures.length === 0 ? 0 : 1;
}
