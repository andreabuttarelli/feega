import { mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';

const ROOT = process.env.APP_ROOT ?? fileURLToPath(new URL('../..', import.meta.url));
const SHOTS = process.env.SHOTS_DIR!;
const LABEL = process.env.SHOT_LABEL ?? 'after';
const at = (path: string) => join(ROOT, path);
const STYLES = ['packages/desktop-ui/tokens.css', 'desktop/src/renderer/fonts.css', 'inspect/src/webview/tab-bar.css', 'desktop/src/renderer/style.css'];

mkdirSync(SHOTS, { recursive: true });

const libraryItems = {
  name: 'library-items',
  setup(plugin: any) {
    plugin.onResolve({ filter: /^feega:library-items$/ }, (args: any) => ({ path: args.path, namespace: 'library-items' }));
    plugin.onLoad({ filter: /.*/, namespace: 'library-items' }, () => ({ contents: JSON.stringify({ items: [], pages: [] }), loader: 'json' }));
  }
};

const bundle = await build({ entryPoints: [at('desktop/src/renderer/renderer.ts')], bundle: true, write: false, format: 'iife', platform: 'browser', target: 'chrome130', plugins: [libraryItems] });
const script = bundle.outputFiles[0].text;
const css = STYLES.map((file) => readFileSync(at(file), 'utf8')).join('\n').replace(/url\(['"]?fonts\//g, `url(file://${at('desktop/src/renderer')}/fonts/`);

const prefs = { editorPort: 0, reopenOnLaunch: true, automaticUpdates: true, cloud: false };
const home = [
  { name: 'marketing-site', framework: 'Next', dir: '/Users/marta/code/marketing-site', at: Date.now() - 3600_000, projectId: null, action: 'open-local', browserUrl: null, cloneUrl: null, lines: [], active: false },
  { name: 'docs', framework: 'Astro', dir: '/Users/marta/code/docs', at: Date.now() - 86400_000 * 2, projectId: null, action: 'open-local', browserUrl: null, cloneUrl: null, lines: [], active: false }
];
const base = { tabs: [], active: null, github: null, signingIn: false, skipped: false, recents: [], home, preferences: prefs, update: { state: 'idle', version: '', message: '' }, node: { status: 'ready', message: '' }, project: null, invite: false, documents: '/Users/marta/Documents', onboarded: true, editor: {} };
const teams = [
  { id: 'o1', name: 'Acme Design', slug: 'acme', role: 'owner', active: true },
  { id: 'o2', name: 'Side Project', slug: 'side', role: 'viewer', active: false }
];
const detail = {
  orgId: 'o1',
  role: 'owner',
  members: [
    { userId: 'u1', email: 'marta@acme.co', name: 'Marta Rossi', role: 'owner' },
    { userId: 'u2', email: 'luca@acme.co', name: 'Luca Bianchi', role: 'developer' },
    { userId: 'u3', email: 'ana@acme.co', name: null, role: 'viewer' }
  ],
  invites: [{ id: 'i1', email: 'giulia@acme.co', role: 'content_editor', status: 'pending' }]
};

const STATES: Record<string, object> = {
  'signed-out': { ...base, email: null, teams: [], team: null },
  'signed-in-team': { ...base, email: 'marta@acme.co', teams, team: detail }
};

const browser = await chromium.launch();
for (const [name, state] of Object.entries(STATES)) {
  const page = await browser.newPage({ viewport: { width: 1180, height: 760 }, colorScheme: 'dark' });
  page.on('pageerror', (error) => console.log('pageerror', error.message));
  page.on('console', (m) => console.log('console', m.text()));
  await page.addInitScript('window.__name = (target) => target');
  await page.addInitScript(
    ({ state }) => {
      window.addEventListener('unhandledrejection', (e) => console.log('rejection', String(e.reason && e.reason.stack || e.reason)));
      const calls: unknown[] = [];
      (window as any).__calls = calls;
      let listener: (s: unknown) => void = () => undefined;
      const noop = async () => undefined;
      (window as any).feega = {
        platform: 'linux',
        state: async () => state,
        onState: (fn: (s: unknown) => void) => (listener = fn),
        onSettings: () => undefined,
        teamOp: async (request: unknown) => (calls.push(['teamOp', request]), 'invite sent by email'),
        createTeam: async (n: string) => (calls.push(['createTeam', n]), ''),
        acceptInvite: async (t: string) => (calls.push(['acceptInvite', t]), ''),
        chooseTeam: async (id: string) => (calls.push(['chooseTeam', id]), undefined),
        manageTeam: noop, signOut: noop, replayOnboarding: noop, signIn: noop, openLink: noop, overlay: noop, menu: noop, activate: noop, checkNode: async () => true, detectAgents: async () => [], refreshProjects: noop
      };
    },
    { state }
  );
  const file = join(SHOTS, '.harness.html');
  writeFileSync(file, `<html data-platform="linux"><head><style>${css}</style></head><body><header id="bar" class="tab-bar"></header><main id="main"></main><script>${script.replace(/<\/script/g, '<\\/script')}</script></body></html>`);
  await page.goto(`file://${file}`);
  await page.waitForTimeout(600);
  console.log('dbg', await page.evaluate(() => [typeof (window as any).feega, document.getElementById('bar')?.innerHTML.length, document.getElementById('main')?.innerHTML.length]));
  await page.screenshot({ path: join(SHOTS, `${LABEL}-${name}.png`) });

  if (name === 'signed-in-team') {
    await page.getByTestId('team-switcher').click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(SHOTS, `${LABEL}-${name}-switcher.png`) });
    await page.getByTestId('team-option').nth(1).click();
    await page.keyboard.press('Escape');
    await page.getByTestId('nav-team').click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(SHOTS, `${LABEL}-${name}-members.png`), fullPage: true });
    await page.locator('[data-field=invite-email]').fill('new@acme.co');
    await page.getByRole('button', { name: 'Send invite' }).click();
    await page.getByRole('button', { name: 'Resend' }).click();
    await page.getByRole('button', { name: 'Revoke' }).click();
    await page.locator('[data-field=join]').fill('https://oh.feega.app/login?invite_token=abc123');
    await page.getByRole('button', { name: 'Join team' }).click();
    await page.getByTestId('account-menu').click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(SHOTS, `${LABEL}-${name}-account.png`) });
    console.log(JSON.stringify(await page.evaluate(() => (window as any).__calls)));
    console.log('members', await page.getByTestId('member').count(), 'invites', await page.getByTestId('invite').count());
  }
  await page.close();
}
await browser.close();
rmSync(join(SHOTS, '.harness.html'), { force: true });
