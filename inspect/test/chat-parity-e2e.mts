import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, chmodSync, cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cookiesDb, FIXTURE_PASSWORD } from './fixtures/chrome-cookies/make.ts';
import type { CloudComment } from '../src/host/cloud-api.ts';
import type { CommentsCloud } from '../src/host/comments.ts';

process.env.LAYOUT_CHAT = '1';
process.env.DSF ??= '2';
process.env.CHROME_ARGS ??= '--force-device-scale-factor=2';
process.env.PANEL_PORT ??= '6151';
process.env.FEEGA_HOME = mkdtempSync(join(tmpdir(), 'parity-home-'));

const SHOTS = process.env.SHOTS_DIR ?? mkdtempSync(join(tmpdir(), 'parity-shots-'));
const ONLY = process.env.ONLY ?? '';
const APP = process.env.APP ?? 'sveltekit-css';
const FOCUS_AT = process.env.FOCUS_AT ?? '#benefits h3';
const FOCUS_NAME = process.env.FOCUS_NAME ?? 'Benefits';
const FOCUS_PROPS = process.env.FOCUS_PROPS === '1';
const SETTLE_MS = 700;
const START_MS = 60_000;
const STEP_MS = 8000;
const WIDE = { width: 1440, height: 900 };
const SMALL = { width: 1024, height: 700 };
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'parity-app-'));
cpSync(fileURLToPath(new URL(`./fixtures/${APP}`, import.meta.url)), root, { recursive: true });
symlinkSync(process.env.APP_MODULES ?? fileURLToPath(new URL('../../node_modules', import.meta.url)), join(root, 'node_modules'));
writeFileSync(join(root, '.gitignore'), 'node_modules\n.svelte-kit\n.feega\nvite.config.js.timestamp-*\n');
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
git('init', '-q', '-b', 'main');
git('config', 'user.name', 'Ada');
git('config', 'user.email', 'ada@example.com');
git('add', '-A');
git('commit', '-q', '-m', 'Site');
git('branch', 'feat/pricing');

const stored: CloudComment[] = [];
const cloud: CommentsCloud = {
  sessionId: () => 's1',
  api: {
    comments: async () => [...stored],
    revisions: async () => ({ status: 'open', revisions: [] }),
    addComment: async (id: string, draft: Partial<CloudComment>) => {
      const made = { id: `c${stored.length + 1}`, sessionId: id, authorId: 'u1', authorName: 'Ada', createdAt: new Date(Date.now() + stored.length * 1000).toISOString(), resolvedAt: null, resolvedBy: null, ...draft, parentId: draft.parentId ?? null } as CloudComment;
      stored.push(made);
      return made;
    },
    resolve: async (_id: string, commentId: string) => {
      const found = stored.find((one) => one.id === commentId)!;
      found.resolvedAt = new Date().toISOString();
      return found;
    }
  }
} as unknown as CommentsCloud;

const home = mkdtempSync(join(tmpdir(), 'parity-user-'));
const apps = mkdtempSync(join(tmpdir(), 'parity-apps-'));
mkdirSync(join(apps, 'Google Chrome.app'));
const profile = join(home, 'Library/Application Support/Google/Chrome/Default/Network');
const cookies = join(profile, 'Cookies');
mkdirSync(profile, { recursive: true });
writeFileSync(cookies, await cookiesDb([{ host: 'localhost', name: 'session', value: 'first' }, { host: '127.0.0.1', name: 'session', value: 'first' }]));

const { gitPanel } = await import('../src/host/git-panel.ts');
const { gitBranches } = await import('../src/host/branches/git-branches.ts');
const { branchHost } = await import('../src/host/branches/branch-host.ts');
const { nodeGit } = await import('../src/host/node-git.ts');
const { GitAfter, GitScope, Browser, GitState, ToHost, ToView } = await import('../src/messages.ts');

const PAGE = 'src/routes/+page.svelte';
const run = nodeGit(root, process.env);
const ready = Promise.withResolvers<void>();
const post = (message: unknown) => ready.promise.then(() => panel.reply(message as never));
let opened = false;
let moves = 0;
const treeOpened: string[] = [];
const commits = gitPanel({ opened: () => opened, run, post, rows: () => [{ at: `${PAGE}:1:1`, prop: 'color', files: [PAGE] }] });
const branches = branchHost({ branches: gitBranches({ run }), post, moved: async () => void moves++ });
type Heard = { kind: string; open: boolean; message: string; scope: typeof GitScope.All; after: typeof GitAfter.Stay; name: string; path: string };
const serverAsked: string[] = [];
const appsAsked: string[] = [];
const GIT: Partial<Record<string, (message: Heard) => Promise<unknown> | unknown>> = {
  [ToHost.Server]: (message) => serverAsked.push((message as unknown as { action: string }).action),
  [ToHost.PickApp]: (message) => appsAsked.push((message as unknown as { app: string }).app),
  [ToHost.GitRefresh]: () => commits.refresh(),
  [ToHost.GitOpen]: (message) => ((opened = message.open), commits.refresh()),
  [ToHost.GitCommit]: (message) => commits.commit(message.message, message.scope, message.after),
  [ToHost.GitBranches]: () => branches.show(),
  [ToHost.GitSwitch]: (message) => branches.switchBranch(message.name),
  [ToHost.GitBranchNew]: (message) => branches.createBranch(message.name),
  [ToHost.Trees]: () => post({ kind: ToView.Trees, view: { state: GitState.Ready, trees: [{ branch: git('branch', '--show-current').trim(), path: root, current: true, primary: true, chats: [] }, { branch: 'feat/other', path: '/tmp/other', current: false, primary: false, chats: [] }] } }),
  [ToHost.TreeOpen]: (message) => treeOpened.push(message.path),
  [ToHost.TreeWarm]: () => undefined
};
const trees = async (message: { kind: string }) => {
  const heard = GIT[message.kind];
  void heard?.(message as Heard);

  return heard !== undefined;
};

const { openPanel, DARK } = await import('./harness.mts');
const panel = await openPanel(root, DARK, cloud, undefined, { trees, signIn: { home, appDirs: [apps], defaultBrowser: async () => Browser.Chrome, password: async () => FIXTURE_PASSWORD, openIn: () => undefined } });
const { page } = panel;
ready.resolve();
page.setDefaultTimeout(STEP_MS);
page.on('pageerror', (error) => console.log('pageerror', error.message.slice(0, 200)));
await page.setViewportSize(WIDE);
const settle = (ms = SETTLE_MS) => page.waitForTimeout(ms);
const at = (id: string) => page.locator(`[data-testid=${id}]`).first();
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });
const failures: string[] = [];

async function check(name: string, run: () => Promise<void>) {
  if (!name.startsWith(ONLY)) {
    return;
  }
  try {
    await run();
    console.log('ok', name);
  } catch (error) {
    failures.push(name);
    console.log('FAIL', name, (error as Error).message.replace(/\s+/g, ' ').slice(0, 600));
    await shot(`fail-${name.replace(/\W+/g, '-')}`);
  }
}

await page.locator('[data-testid=canvas-frame] iframe[data-ready=true]').first().waitFor({ state: 'attached', timeout: START_MS });
await settle();

async function pickOnPage(selector: string) {
  await at('tab').click();
  await at('pill-edit').click();
  await settle();
  const frame = page.locator('[data-testid=canvas-frame] iframe').first();
  const box = (await frame.boundingBox())!;
  const title = await frame.contentFrame().locator(selector).first().evaluate((node) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    const rect = range.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, width: innerWidth };
  });
  const scale = box.width / title.width;
  await page.mouse.click(box.x + title.x * scale, box.y + title.y * scale);
  await at('phone-element').waitFor();
  await settle();
}

await check('comments: the pill opens the list, writes, replies and resolves', async () => {
  await page.evaluate(() => window.postMessage({ kind: 'share', state: 'live', available: true, name: 'Ada', visibility: 'link', orgSharing: false, teamUrl: '', url: 'https://x.test/s1', visitors: [], notice: false }, '*'));
  await at('pill-comments').click();
  await at('comments-empty').waitFor();
  await shot('comments-1-empty');
  await page.keyboard.press('Escape');
  await at('face-comments').waitFor({ state: 'detached' });

  await pickOnPage('h1');
  await at('pill-comments').click();
  await page.keyboard.type('Tighter line height here');
  await shot('comments-2-write');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await at('comment-thread').waitFor();
  assert.equal(stored.length, 1);

  await at('comment-reply').click();
  await at('reply-input').fill('Agreed, 1.5 works');
  await at('reply-send').click();
  await page.locator('.reply').first().waitFor();
  await page.setViewportSize(SMALL);
  await settle();
  await shot('comments-3-reply-1024');
  await at('comment-resolve').click();
  await at('comment-resolve-confirm').click();
  await at('comments-empty').waitFor();
  await at('comments-resolved-toggle').click();
  await at('comment-thread').waitFor();
  await shot('comments-4-resolved-1024');
  await at('comments-close').click();
  await at('phone-element').waitFor();
  await page.setViewportSize(WIDE);
  await page.keyboard.press('Escape');
  await at('ai-thread').waitFor();
});

async function openTab(kind: string) {
  await at('tab-plus').click();
  await page.locator(`[data-testid=tab-kind][data-kind="${kind}"]`).click();
  await settle();
}

await check('unread: the pill counts comments not read yet', async () => {
  stored.push({ ...stored[0], id: 'c-new', authorId: 'u2', authorName: 'Bob', body: 'Look here', text: 'Look here', createdAt: new Date(Date.now() + 60_000).toISOString(), resolvedAt: null, resolvedBy: null, parentId: null } as unknown as CloudComment);
  await page.evaluate((comments) => window.postMessage({ kind: 'comments', enabled: true, comments }, '*'), stored);
  await at('tab').click();
  await at('pill-unread').waitFor();
  await shot('unread-1-badge');
  await at('pill-comments').click();
  await at('pill-unread').waitFor({ state: 'detached' });
  await shot('unread-2-opened');
  await page.keyboard.press('Escape');
  await at('face-comments').waitFor({ state: 'detached' });
});

await check('commit: the changes tab commits and switches branch', async () => {
  await openTab('changes');
  appendFileSync(join(root, PAGE), '\n<!-- edited -->\n');
  await post({ kind: ToView.Changes, changes: [{ id: 'e1', at: `${PAGE}:1:1`, prop: 'color', files: [PAGE], time: Date.now() }] });
  await commits.refresh();
  await settle();
  await shot('commit-1-changes');
  assert.doesNotMatch(await at('changes-empty').innerText(), /nothing changed/);
  await page.setViewportSize(SMALL);
  await at('git-toggle').click();
  await settle();
  await shot('commit-2-expanded-1024');
  await at('git-message').fill('Edit the page from chat');
  await page.setViewportSize(WIDE);
  await at('git-quick').click();
  await at('git-result').waitFor();
  assert.equal(git('log', '-1', '--format=%s').trim(), 'Edit the page from chat');

  await at('branch-button').click();
  await at('branch-popover').waitFor();
  await settle();
  await shot('commit-3-branches');
  await page.locator('[data-branch="feat/pricing"][data-testid=branch-item]').click();
  await at('branch-popover').waitFor({ state: 'detached' });
  assert.equal(git('branch', '--show-current').trim(), 'feat/pricing');
  assert.equal(moves, 1);

  await page.setViewportSize(SMALL);
  await at('worktree-indicator').click();
  await at('worktree-switcher').waitFor();
  await settle();
  await shot('commit-4-worktrees-1024');
  await page.keyboard.press('Escape');
  await at('worktree-switcher').waitFor({ state: 'detached' });
  await at('worktree-indicator').click();
  await page.locator('[data-testid=switcher-row][data-branch="feat/other"]').click();
  assert.deepEqual(treeOpened, ['/tmp/other']);
  await page.setViewportSize(WIDE);
});

const openLogo = async () => {
  await at('logo-button').click();
  await at('logo-menu').waitFor();
};

await check('signin: the logo menu signs in, syncs again and forgets', async () => {
  await openLogo();
  assert.match(await at('menu-app-sign-in').innerText(), /not signed in/);
  await shot('signin-1-row');
  await at('menu-app-sign-in').click();
  await at('sign-in-skip').click();
  await at('sign-in-dialog').waitFor({ state: 'detached' });

  await openLogo();
  await at('menu-app-sign-in').focus();
  await page.keyboard.press('Enter');
  await at('sign-in-dialog').waitFor();
  await settle();
  await shot('signin-2-again');
  await at('sign-in-choice').click();
  await at('sign-in-dialog').waitFor({ state: 'detached' });

  await page.setViewportSize(SMALL);
  await openLogo();
  assert.match(await at('menu-app-sign-in').innerText(), /from Chrome/);
  await at('menu-app-sign-in').click();
  await at('sign-in-synced-check').waitFor();
  await shot('signin-3-synced-1024');

  chmodSync(cookies, 0);
  await at('sign-in-sync').click();
  await at('sign-in-access').waitFor();
  await shot('signin-4-access-1024');
  chmodSync(cookies, 0o600);
  await at('sign-in-sync').click();
  await at('sign-in-access').waitFor({ state: 'detached' });

  await at('sign-in-forget').click();
  await at('sign-in-forget').waitFor({ state: 'detached' });
  await page.keyboard.press('Escape');
  assert.match(await at('menu-app-sign-in').innerText(), /not signed in/);
  await page.keyboard.press('Escape');
  await page.setViewportSize(WIDE);
});

await check('focus: a named tab, the props at once, and a close button', async () => {
  await pickOnPage(FOCUS_AT);
  await at('focus-component').click();
  await at('tab-focus').waitFor();
  await at('phone-element').waitFor();
  await settle(1500);
  await shot('focus-1-entered');
  assert.equal((await at('tab-focus').innerText()).trim(), FOCUS_NAME);
  assert.equal(await at('tab-focus').getAttribute('aria-selected'), 'true');
  FOCUS_PROPS && (await at('component-props').waitFor());
  await page.setViewportSize(SMALL);
  await settle();
  await shot('focus-2-1024');
  await page.setViewportSize(WIDE);

  if (FOCUS_PROPS) {
    await page.locator('[data-field=title]').first().fill('Edited title');
    await page.keyboard.press('Enter');
    await settle();
  }

  await at('tab').click();
  await settle(1500);
  await shot('focus-3-page-tab');
  assert.equal(await at('tab-focus').getAttribute('aria-selected'), 'false');
  await at('tab-focus').focus();
  await page.keyboard.press('Enter');
  await at('phone-element').waitFor({ timeout: START_MS });
  await settle();
  await shot('focus-4-back');
  assert.equal(await at('tab-focus').getAttribute('aria-selected'), 'true');

  FOCUS_PROPS && assert.equal(await page.locator('[data-field=title]').first().inputValue(), 'Edited title');

  await at('tab-focus').hover();
  await at('tab-focus-close').click();
  await at('tab-focus').waitFor({ state: 'detached' });
  await settle(1500);
  await shot('focus-5-closed');
  assert.ok(await page.locator('[data-testid=canvas-frame]').first().isVisible());
});

const openSlug = async (action: string) => {
  await page.locator('[data-testid=slug-arrow]').first().click();
  await at(`slug-${action}`).click();
  await at('page-sheet').waitFor();
  await settle();
};

await check('pagemenu: new page, seo and web pages from the page tab', async () => {
  await at('tab').click();
  await openSlug('page-seo');
  await at('seo-bar').waitFor();
  await shot('pagemenu-1-seo');
  await page.keyboard.press('Escape');
  await at('page-sheet').waitFor({ state: 'detached' });

  await openSlug('web-pages');
  await at('web-page-input').fill('localhost:4999');
  await page.keyboard.press('Enter');
  await at('page-sheet').waitFor({ state: 'detached' });
  await page.setViewportSize(SMALL);
  await openSlug('web-pages');
  await at('web-page-row').waitFor();
  await shot('pagemenu-2-web-1024');
  await at('web-page-remove').click();
  await at('web-page-row').waitFor({ state: 'detached' });
  await page.keyboard.press('Escape');
  await at('page-sheet').waitFor({ state: 'detached' });

  await openSlug('new-page');
  await at('new-page-route').fill('parity-new');
  await shot('pagemenu-3-new-1024');
  await at('new-page-create').click();
  await at('page-sheet').waitFor({ state: 'detached', timeout: START_MS });
  assert.ok(git('status', '--porcelain').includes('parity-new'));
  await page.setViewportSize(WIDE);
});

await check('pillmenu: outline badges and the dev server', async () => {
  await at('tab').click();
  await at('pill-more').click();
  const badges = at('menu-row-badges');
  assert.equal(await badges.getAttribute('aria-checked'), 'true');
  await badges.click();
  assert.equal(await badges.getAttribute('aria-checked'), 'false');
  await badges.focus();
  await page.keyboard.press('Enter');
  assert.equal(await badges.getAttribute('aria-checked'), 'true');
  await shot('pillmenu-1');
  await post({ kind: ToView.Server, state: 'running', info: { url: 'http://localhost:5199', framework: 'SvelteKit', command: 'npm run dev', port: 5199, pid: 4242, attached: false, keptMinutes: 0 } });
  await page.setViewportSize(SMALL);
  await at('menu-row-server').click();
  await at('menu-row-server-restart').waitFor();
  await at('menu-row-server-stop').waitFor();
  await shot('pillmenu-2-server-1024');
  await at('menu-row-server-restart').click();
  await at('pill-more').click();
  await at('menu-row-server').click();
  await at('menu-row-server-stop').focus();
  await page.keyboard.press('Enter');
  await settle();
  assert.deepEqual(serverAsked, ['restart', 'stop']);
  await page.setViewportSize(WIDE);
});

await check('logo: memory, connectors, routines, github and team', async () => {
  await at('tab').click();
  await post({ kind: ToView.Teams, teams: [{ id: 't1', name: 'Ada studio', active: true }, { id: 't2', name: 'Northwind', active: false }] });
  await post({ kind: ToView.Github, menu: { link: 'disconnected', login: null, settingsUrl: 'https://x.test/github' } });
  await openLogo();
  await shot('logo-1-rows');
  await at('menu-row-connectors').click();
  await page.locator('dialog, [role=dialog]').first().waitFor();
  await settle();
  await shot('logo-2-connectors');
  await page.keyboard.press('Escape');
  await page.locator('dialog, [role=dialog]').first().waitFor({ state: 'detached' });
  await openLogo();
  if (await at('menu-row-memory').isVisible()) {
    await at('menu-row-memory').click();
    await at('memory-dialog').waitFor();
    console.log('memory dialog opened');
  }
  await page.keyboard.press('Escape');
  await page.setViewportSize(SMALL);
  await openLogo();
  await at('menu-row-routines').focus();
  await page.keyboard.press('Enter');
  await page.locator('[data-testid=routines-panel], .swipes-routines').first().waitFor();
  await settle();
  await shot('logo-3-routines-1024');
  await page.keyboard.press('Escape');
  await openLogo();
  await at('menu-row-manage-team').scrollIntoViewIfNeeded();
  await shot('logo-4-rows-1024');
  await page.keyboard.press('Escape');
  await page.setViewportSize(WIDE);
});

await check('apps: the project name picks the app of a monorepo', async () => {
  await at('tab').click();
  await post({ kind: ToView.Workspace, layout: 'monorepo', hosts: {}, current: 'apps/web', projects: [{ path: 'apps/web', name: 'web', framework: 'SvelteKit' }, { path: 'apps/docs', name: 'docs', framework: 'Astro' }] });
  await page.setViewportSize(SMALL);
  await at('project-button').click();
  await at('project-popover').waitFor();
  await settle();
  await shot('apps-1-open-1024');
  await page.keyboard.press('Escape');
  await at('project-popover').waitFor({ state: 'detached' });
  await page.setViewportSize(WIDE);
  await at('project-button').focus();
  await page.keyboard.press('Enter');
  await page.locator('[data-testid=project-item][data-project="apps/docs"]').click();
  await settle();
  assert.deepEqual(appsAsked, ['apps/docs']);
});

await check('buttons: layers and insert open from the pill', async () => {
  await at('tab').click();
  await page.setViewportSize(SMALL);
  await at('pill-layers').click();
  await at('layers').waitFor();
  await settle();
  await shot('buttons-1-layers-1024');
  await at('pill-layers').focus();
  await page.keyboard.press('Enter');
  await at('layers').waitFor({ state: 'detached' });
  await at('pill-insert').click();
  await at('picker-panel').waitFor();
  await settle();
  await shot('buttons-2-insert-1024');
  await at('pill-insert').click();
  await at('picker-panel').waitFor({ state: 'detached' });
  await page.setViewportSize(WIDE);
  await at('pill-layers').click();
  await at('pill-insert').click();
  await at('picker-panel').waitFor();
  await settle();
  await shot('buttons-3-both');
  await at('pill-insert').click();
  await at('pill-layers').click();
});

await panel.close();
process.exit(failures.length ? 1 : 0);
