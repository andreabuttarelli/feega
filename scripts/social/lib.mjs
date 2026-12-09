import { _electron } from '/Users/andreabuttarelli/Documents/GitHub/dazero/node_modules/playwright/index.mjs';
import { writeFileSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const REPO = process.env.FEEGA_REPO || '/Users/andreabuttarelli/Documents/GitHub/dazero';
const CODE = '/Applications/Visual Studio Code.app/Contents/MacOS/Code';
export const W = Number(process.env.WIN_W || 1440);
export const H = 1250;

export async function launch(workspace) {
  const profile = mkdtempSync(join(tmpdir(), 'soc-profile-'));
  mkdirSync(`${profile}/u/User`, { recursive: true });
  writeFileSync(`${profile}/u/User/settings.json`, JSON.stringify({
    'git.openRepositoryInParentFolders': 'never', 'chat.disableAIFeatures': true, 'workbench.secondarySideBar.defaultVisibility': 'hidden',
    'workbench.colorTheme': 'Default Dark Modern', 'window.titleBarStyle': 'custom', 'update.mode': 'none', 'extensions.autoCheckUpdates': false, 'telemetry.telemetryLevel': 'off',
    'workbench.startupEditor': 'none', 'window.commandCenter': false, 'workbench.layoutControl.enabled': false
  }));
  const app = await _electron.launch({
    executablePath: CODE,
    args: [workspace, `--extensionDevelopmentPath=${REPO}/inspect`, `--user-data-dir=${profile}/u`, `--extensions-dir=${profile}/x`, '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes', '--new-window', '--disable-gpu', '--force-device-scale-factor=2', '--disable-extensions'],
    env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' },
    timeout: 60000
  });
  const page = await app.firstWindow();
  await app.evaluate(({ BrowserWindow }, [w, h]) => { const win = BrowserWindow.getAllWindows()[0]; win.setBounds({ x: 20, y: 20, width: w, height: h }); }, [W, H]);
  await page.waitForTimeout(4000);
  return { app, page, profile };
}

export async function runCommand(page, title) {
  await page.keyboard.press('Meta+Shift+P');
  await page.waitForTimeout(500);
  await page.keyboard.type(title);
  await page.waitForTimeout(800);
  await page.keyboard.press('Enter');
}

export async function cleanChrome(page, wv) {
  if (wv) {
    for (let i = 0; i < 4 && (await wv.locator('[role=status] [data-testid=close]').count()); i++) {
      await wv.locator('[role=status] [data-testid=close]').first().click({ timeout: 2000 }).catch(() => {});
      await page.waitForTimeout(500);
    }
  }
  const open = await page.locator('.part.auxiliarybar').evaluate((el) => el.getBoundingClientRect().width > 0).catch(() => false);
  if (open) {
    await runCommand(page, 'View: Toggle Secondary Side Bar Visibility');
    await page.waitForTimeout(800);
  }
  await runCommand(page, 'Notifications: Clear All Notifications');
  await page.waitForTimeout(400);
}

export const webviewFrame = async (page, selector, ms = 90000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    for (const f of page.frames()) {
      if (f === page.mainFrame()) continue;
      try { if (await f.locator(selector).count()) return f; } catch {}
    }
    await page.waitForTimeout(1000);
  }
  return null;
};

export async function openReal(root, readySel = '[data-testid=top-bar], .tb-right') {
  const { app, page, profile } = await launch(root);
  await page.keyboard.press('Meta+B');
  await runCommand(page, 'Feega: Open from current workspace');
  const wv = await webviewFrame(page, readySel, 150000);
  if (!wv) throw new Error('no webview');
  await page.waitForTimeout(3000);
  await cleanChrome(page, wv);
  const preview = () => page.frames().find((f) => /^https?:\/\/(127\.0\.0\.1|localhost)/.test(f.url()) && f !== wv);
  const frame = new Proxy({}, { get: (_, k) => { const f = preview(); const v = f[k]; return typeof v === 'function' ? v.bind(f) : v; } });
  const waitPreview = async (sel) => { for (let i = 0; i < 120 && !(preview() && await preview().locator(sel).count()); i++) await page.waitForTimeout(1000); await page.waitForTimeout(1200); };
  const tidy = () => cleanChrome(page, wv);
  return { app, page, wv, frame, preview, waitPreview, profile, tidy };
}

export class Take {
  constructor(page, dir, o = {}) { this.o = { w: W, h: H, scale: 2, ...o }; this.page = page; this.dir = dir; this.frames = []; this.t0 = 0; this.events = []; this.pos = { x: 700, y: 500 }; }
  async start() {
    rmSync(this.dir, { recursive: true, force: true }); mkdirSync(this.dir, { recursive: true });
    this.t0 = Date.now();
    this.cdp = await this.page.context().newCDPSession(this.page);
    this.n = 0;
    this.cdp.on('Page.screencastFrame', async (f) => {
      const i = this.n++;
      writeFileSync(`${this.dir}/${String(i).padStart(5, '0')}.jpg`, Buffer.from(f.data, 'base64'));
      this.frames.push({ i, t: Date.now() - this.t0 });
      this.cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
    });
    await this.cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: Math.round(this.o.w * this.o.scale), maxHeight: Math.round(this.o.h * this.o.scale), everyNthFrame: 1 });
    this.mark = () => Date.now() - this.t0;
    await this.page.waitForTimeout(300);
    this.log('cur', { x: this.pos.x, y: this.pos.y });
  }
  log(kind, data = {}) { this.events.push({ t: Date.now() - this.t0, kind, ...data }); }
  async stop() {
    await this.cdp.send('Page.stopScreencast');
    return { frames: this.frames, events: this.events, dir: this.dir, end: Date.now() - this.t0 };
  }
  async move(x, y, ms = 700) {
    const { x: sx, y: sy } = this.pos; const steps = Math.max(8, Math.round(ms / 16));
    const ease = (p) => (p < 0.5 ? (p === 0 ? 0 : Math.pow(2, 20 * p - 10) / 2) : (p === 1 ? 1 : (2 - Math.pow(2, -20 * p + 10)) / 2));
    for (let s = 1; s <= steps; s++) {
      const e = ease(s / steps);
      const px = sx + (x - sx) * e, py = sy + (y - sy) * e;
      await this.page.mouse.move(px, py);
      this.log('cur', { x: px, y: py });
      await this.page.waitForTimeout(ms / steps);
    }
    this.pos = { x, y };
  }
  async click(x, y, ms = 700) {
    await this.move(x, y, ms);
    this.log('down', { x, y });
    await this.page.mouse.down(); await this.page.waitForTimeout(90); await this.page.mouse.up();
    this.log('up', { x, y });
  }
  cam(x, y, zoom, ms = 1100) { this.log('cam', { x, y, zoom, ms }); }
  async type(loc, text, delay = 90) { await loc.pressSequentially(text, { delay }); }
  async hold(ms) { await this.page.waitForTimeout(ms); }
  async at(frameLoc, dx = 0.5, dy = 0.5) { const b = await frameLoc.boundingBox(); return { x: b.x + b.width * dx, y: b.y + b.height * dy, b }; }
}
