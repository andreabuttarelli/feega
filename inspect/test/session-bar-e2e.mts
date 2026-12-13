import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SHOT = process.env.SHOT ?? '/Users/andreabuttarelli/Documents/feega-media/page-hub/26-session-bar.png';
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const PAGE = 'src/routes/+page.svelte';
const AT = `${PAGE}:17:3`;
const SETTLE_MS = 1200;

const root = mkdtempSync(join(tmpdir(), 'session-bar-'));
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null' } }).trim();
git('init', '-q', '-b', 'main');
git('config', 'user.name', 'Shots');
git('config', 'user.email', 'shots@example.com');
execFileSync('sh', ['-c', 'printf "node_modules\\n.feega\\n" > .gitignore'], { cwd: root });
git('add', '-A');
git('commit', '-q', '-m', 'Site');

let failed = false;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(ok ? 'PASS' : 'FAIL', name, detail);
  failed ||= !ok;
};

const panel = await openPanel(root, DARK, undefined, undefined, { session: true });
const { page } = panel;
await page.setViewportSize({ width: 1440, height: 900 });
const send = (m: unknown) => page.evaluate((msg) => (window as unknown as { toHost: (m: unknown) => Promise<void> }).toHost(msg), m);
const pause = () => page.waitForTimeout(SETTLE_MS);
const bar = (id: string) => page.locator(`[data-testid=${id}]`).first().innerText();
const refs = () => git('for-each-ref', '--format=%(refname)', 'refs/feega/sessions').split('\n').filter(Boolean);
const sessionLog = () => git('log', '--format=%s', refs()[0]).split('\n');
const padding = (value: string) => ({ at: AT, prop: 'padding', value, css: { padding: value } });

const head = git('rev-parse', 'HEAD');
await send({ kind: 'edit', ask: padding('52px') });
await pause();
const afterEdit = git('status', '--porcelain', '--untracked-files=no');

check('edit changed the file on disk', readFileSync(join(root, PAGE), 'utf8') !== git('show', 'HEAD:' + PAGE));
check('session ref has the edit commit', refs().length === 1 && sessionLog()[0].startsWith('Feega: padding'), sessionLog().join(' | '));
check('branch untouched', git('rev-parse', 'HEAD') === head && git('symbolic-ref', '--short', 'HEAD') === 'main');
check('only the working tree file changed', afterEdit === `M ${PAGE}`, afterEdit);
check('index has nothing staged', git('diff', '--cached', '--name-only') === '');
check('bar shows branch', (await bar('session-branch')) === 'main');
check('bar shows 1 change 1 file', (await bar('session-count')) === '1 change · 1 file', await bar('session-count'));
check('bar says On Feega session', (await bar('session-state')) === 'On Feega session');

await send({ kind: 'undo' });
await pause();
check('undo recorded as a commit', sessionLog()[0].startsWith('Undo:') && sessionLog().length === 3, sessionLog().join(' | '));
check('undo restored the file', git('status', '--porcelain', '--untracked-files=no') === '');

await send({ kind: 'edit', ask: padding('60px') });
await pause();
await panel.page.screenshot({ path: SHOT });

await page.locator('[data-testid=session-apply]').click();
await pause();
check('apply committed on the branch', git('log', '-1', '--format=%s') === 'Feega: 1 change in 1 file', git('log', '-1', '--format=%s'));
check('apply left the tree clean', git('status', '--porcelain', '--untracked-files=no') === '');
check('bar says Applied', (await bar('session-state')) === 'Applied');

await send({ kind: 'edit', ask: padding('20px') });
await pause();
check('new session after apply', refs().length === 2);
await send({ kind: 'session-discard' });
await pause();
check('discard restored the file and was recorded', git('status', '--porcelain', '--untracked-files=no') === '' && git('log', '--format=%s', '-1', refs().at(-1)!) === 'Discard all', git('log', '--format=%s', '-1', refs().at(-1)!));

console.log('refs', refs().join(' '));
console.log('notes', panel.notes.join(' | '));
await panel.close();
process.exit(failed ? 1 : 0);
