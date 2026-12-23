import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from '@playwright/test';
import { build } from 'esbuild';

const ROOT = process.env.APP_ROOT ?? fileURLToPath(new URL('../..', import.meta.url));
const SHOTS = process.env.SHOTS_DIR!;
const LABEL = process.env.SHOT_LABEL ?? 'after';
const ONLY = process.env.SHOT_ONLY;
const at = (path: string) => join(ROOT, path);
const STYLES = ['packages/desktop-ui/tokens.css', 'desktop/src/renderer/fonts.css', 'inspect/src/webview/tab-bar.css', 'desktop/src/renderer/style.css'];
const FLOW_STYLE = 'packages/home-ui/new-project.css';
const FLAG_KEY = 'feega.newProjectFlow';
const WIDTH = 1440;
const HEIGHT = 900;
const SCALE = 2;
const SETTLE_MS = 450;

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
const fontsDir = `file://${at('desktop/src/renderer')}/fonts/`;
const css = [...STYLES, ...(LABEL === 'before' ? [] : [FLOW_STYLE])]
  .map((file) => readFileSync(at(file), 'utf8'))
  .join('\n')
  .replace(/url\((['"]?)fonts\//g, `url($1${fontsDir}`);

const prefs = { editorPort: 0, reopenOnLaunch: true, automaticUpdates: true, cloud: false };
const home = [
  { name: 'marketing-site', framework: 'Next', dir: '/Users/marta/code/marketing-site', at: Date.now() - 3600_000, projectId: null, action: 'open-local', browserUrl: null, cloneUrl: null, lines: [], active: false },
  { name: 'docs', framework: 'Astro', dir: '/Users/marta/code/docs', at: Date.now() - 86400_000 * 2, projectId: null, action: 'open-local', browserUrl: null, cloneUrl: null, lines: [], active: false }
];
const state = { tabs: [], active: null, github: null, signingIn: false, skipped: false, recents: [], home, preferences: prefs, update: { state: 'idle', version: '', message: '' }, node: { status: 'ready', message: '' }, project: null, invite: false, documents: '/Users/marta/Documents', onboarded: true, editor: {}, fullScreen: false, email: 'marta@acme.co', teams: [], team: null };

const browser = await chromium.launch();

async function open(flagOn: boolean, agents: string[]): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: SCALE, colorScheme: 'dark' });
  page.on('pageerror', (error) => console.log('pageerror', error.message));
  await page.addInitScript('window.__name = (target) => target');
  await page.addInitScript(
    ({ state, flagOn, flagKey, agents }) => {
      if (flagOn) {
        localStorage.setItem(flagKey, '1');
      }
      localStorage.setItem('feega.newProjectAgents', agents.join(','));
      const noop = async () => undefined;
      (window as any).feega = {
        platform: 'linux',
        state: async () => state,
        onState: () => undefined,
        onSettings: () => undefined,
        pickParent: async () => '/Users/marta/Documents',
        createProject: noop,
        detectAgents: async () => agents,
        teamOp: noop, createTeam: noop, acceptInvite: noop, chooseTeam: noop, manageTeam: noop, signOut: noop, replayOnboarding: noop, signIn: noop, openLink: noop, overlay: noop, menu: noop, activate: noop, checkNode: async () => true, refreshProjects: noop, pickFolder: noop, openDir: noop, clearProject: noop, openUrl: noop, copy: noop
      };
    },
    { state, flagOn, flagKey: FLAG_KEY, agents }
  );
  const file = join(SHOTS, `.harness-${LABEL}.html`);
  writeFileSync(file, `<html data-platform="linux"><head><style>${css}</style></head><body><header id="bar" class="tab-bar"></header><main id="main"></main><script>${script.replace(/<\/script/g, '<\\/script')}</script></body></html>`);
  await page.goto(`file://${file}`);
  await page.waitForTimeout(SETTLE_MS);

  return page;
}

const shot = async (page: Page, name: string) => {
  await page.waitForTimeout(SETTLE_MS);
  await page.screenshot({ path: join(SHOTS, `${LABEL}-${name}.png`) });
  console.log('shot', name);
};

const wanted = (name: string) => !ONLY || ONLY.split(',').includes(name);
const AGENTS = ['claude'];

if (LABEL === 'before') {
  const page = await open(false, AGENTS);
  await page.getByText('new project', { exact: true }).first().click();
  await page.waitForTimeout(SETTLE_MS);
  await shot(page, '00-today');
  await page.close();
} else {
  const { runScenes } = await import(at('desktop/test/new-project-scenes.mts'));
  await runScenes({ open, shot, wanted, agents: AGENTS });
}

await browser.close();
rmSync(join(SHOTS, `.harness-${LABEL}.html`), { force: true });
