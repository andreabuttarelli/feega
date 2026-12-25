import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Frame, type Page } from 'playwright';
import { exercise, fixture, report } from './surface-probe.mts';

const OUT = process.env.SHOTS_DIR!;
const CODE = process.env.VSCODE_BIN!;
const PROFILE = process.env.VSCODE_PROFILE!;
const PORT = process.env.CDP_PORT ?? '9352';
mkdirSync(OUT, { recursive: true });

const fx = fixture();
const userDir = join(PROFILE, 'user');
mkdirSync(join(userDir, 'User'), { recursive: true });
writeFileSync(join(userDir, 'User', 'settings.json'), JSON.stringify({ 'feegaInspect.layout': 'chat', 'telemetry.telemetryLevel': 'off', 'workbench.startupEditor': 'none', 'security.workspace.trust.enabled': false, 'update.mode': 'none', 'window.restoreWindows': 'none' }));

const child = spawn(CODE, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${userDir}`, `--extensions-dir=${join(PROFILE, 'ext')}`, '--use-mock-keychain', '--password-store=basic', '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes', '--new-window', fx.project], { env: { ...process.env, ...fx.env, SHELL: '', VSCODE_CLI: '1' }, stdio: 'ignore' });
console.log('vscode pid', child.pid);
const finish = (code: number) => {
  child.kill();
  process.exit(code);
};

process.on('uncaughtException', (error) => {
  console.log(String(error).split('\n')[0]);
  finish(1);
});

let browser = null as Awaited<ReturnType<typeof chromium.connectOverCDP>> | null;
for (let i = 0; i < 60 && !browser; i++) {
  await new Promise((resolve) => setTimeout(resolve, 1000));
  browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`).catch(() => null);
}
if (!browser) {
  console.log('FAIL no CDP');
  finish(1);
}
const workbench = async (): Promise<Page | null> => {
  for (const page of browser!.contexts().flatMap((context) => context.pages())) {
    if ((await page.locator('.monaco-workbench').count()) > 0) {
      return page;
    }
  }

  return null;
};
let page = await workbench();
for (let i = 0; i < 60 && !page; i++) {
  await new Promise((resolve) => setTimeout(resolve, 1000));
  page = await workbench();
}
if (!page) {
  console.log('FAIL no workbench');
  finish(1);
}
await page!.waitForTimeout(4000);
console.log('pages', browser!.contexts().flatMap((context) => context.pages()).map((one) => one.url().slice(0, 60)));
await page!.screenshot({ path: join(OUT, 'vscode-0-start.png'), timeout: 90_000 });
await page!.keyboard.press('F1');
await page!.waitForTimeout(800);
await page!.keyboard.type('Feega: Open from current workspace');
await page!.waitForTimeout(1200);
await page!.screenshot({ path: join(OUT, 'vscode-0b-palette.png') });
await page!.keyboard.press('Enter');

const feegaFrame = async (): Promise<Frame | null> => {
  for (const frame of page!.frames()) {
    if ((await frame.locator('[data-testid=ai-input]').count().catch(() => 0)) > 0) {
      return frame;
    }
  }

  return null;
};
let frame: Frame | null = null;
for (let i = 0; i < 90 && !frame; i++) {
  await page!.waitForTimeout(1000);
  frame = await feegaFrame();
}
if (!frame) {
  await page!.screenshot({ path: join(OUT, 'vscode-fail-no-panel.png') });
  console.log('FAIL panel never showed the chat input; frames:', page!.frames().map((one) => one.url().slice(0, 80)));
  finish(1);
}
const view = {
  locator: (selector: string, options?: object) => frame!.locator(selector, options as never),
  getByText: (text: string | RegExp, options?: object) => frame!.getByText(text, options as never),
  evaluate: (...args: [never, never?]) => (frame!.evaluate as Function)(...args),
  waitForFunction: (...args: [never, never?, never?]) => (frame!.waitForFunction as Function)(...args),
  waitForTimeout: (ms: number) => page!.waitForTimeout(ms),
  keyboard: page!.keyboard
} as unknown as Page;
await view.waitForTimeout(1500);
await view.locator('[data-testid=ai-more]').click();
await view.locator('[data-testid=menu-row-provider]').click({ timeout: 10_000 });
await view.locator('[data-testid=menu-row-agent-opencode]').click({ timeout: 10_000 });
await view.waitForTimeout(800);
const rows = await exercise(view, async (name) => void (await page!.waitForTimeout(400), await page!.screenshot({ path: join(OUT, `vscode-${name}.png`) })));
report('vscode', rows);
finish(0);
