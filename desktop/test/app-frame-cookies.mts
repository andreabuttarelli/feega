import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type Frame, type Page } from 'playwright';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = createRequire(DESKTOP + '/package.json')('electron');
const project = process.env.PROJECT!;
const WORK = mkdtempSync(join(tmpdir(), 'afc-'));
const SETTLE_MS = 8000;
const COOKIE = 'feegaProbe';
const PROBE = `<!doctype html><title>probe</title><script>
document.cookie = '${COOKIE}=kept; path=/; max-age=3600';
document.cookie = '${COOKIE}Lax=kept; path=/; SameSite=Lax';
const probe = { plain: document.cookie.includes('${COOKIE}=kept'), lax: document.cookie.includes('${COOKIE}Lax=kept'), domainSettable: true, serviceWorker: false, clusterKeyed: window.originAgentCluster };
try { document.domain = location.hostname; } catch (error) { probe.domainSettable = false; }
window.__probe = probe;
navigator.serviceWorker.register('/feega-probe-sw.js').then(() => navigator.serviceWorker.ready).then(() => (probe.serviceWorker = true)).catch(() => undefined);
</script>`;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

mkdirSync(join(project, 'static'), { recursive: true });
writeFileSync(join(project, 'static/feega-cookie-probe.html'), PROBE);
writeFileSync(join(project, 'static/feega-probe-sw.js'), 'self.addEventListener("install", () => self.skipWaiting());');
mkdirSync(join(WORK, 'user'), { recursive: true });
writeFileSync(join(WORK, 'user/settings.json'), JSON.stringify({ openDirs: [project], skipped: true, onboarded: true, createdProject: true, inviteDismissed: true }));
mkdirSync(join(WORK, 'home/.config/feega'), { recursive: true });
writeFileSync(join(WORK, 'home/.config/feega/onboarding.json'), JSON.stringify({ seen: 'seen' }));
const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--user-data-dir=' + join(WORK, 'user'), project], env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_HOME: join(WORK, 'home'), FEEGA_RUNS_DIR: join(WORK, 'r') } });
let failed = true;
try {
  let page: Page | undefined;
  for (let i = 0; i < 240 && !page; i++) {
    page = app.context().pages().find((one) => /^http:\/\/(127\.0\.0\.1|localhost)/.test(one.url()));
    page ?? (await sleep(250));
  }
  await page!.locator('[data-testid=design-mode]').click();
  await page!.locator('[data-testid=layers-section] [role=treeitem]').first().waitFor({ timeout: 90_000 });
  await sleep(SETTLE_MS);
  const frame = page!.frames().find((one) => one !== page!.mainFrame() && one.url().startsWith('http://127.0.0.1')) as Frame;
  await frame.goto(`${new URL(frame.url()).origin}/feega-cookie-probe.html`);
  await sleep(SETTLE_MS);
  const probed = page!.frames().find((one) => one.url().endsWith('/feega-cookie-probe.html')) as Frame;
  const probe = await probed.evaluate(() => (window as unknown as { __probe: Record<string, unknown> }).__probe);
  console.log('cookies written by the app frame itself (domainSettable false is expected: the app runs in its own origin cluster)', JSON.stringify(probe), 'editor', new URL(page!.url()).origin);
  failed = !(probe.plain && probe.lax);
} finally {
  rmSync(join(project, 'static/feega-cookie-probe.html'), { force: true });
  rmSync(join(project, 'static/feega-probe-sw.js'), { force: true });
  await app.close().catch(() => undefined);
  rmSync(WORK, { recursive: true, force: true });
}
console.log(failed ? 'FAIL: document.cookie does not work in the app frame' : 'ok');
process.exit(failed ? 1 : 0);
