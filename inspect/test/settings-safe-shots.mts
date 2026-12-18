import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SWARM = '{"agents":["designer","developer"]}\n';
const FLOW = '{"slug":"signup","name":"Signup","steps":[]}\n';
const AGENT = '---\nname: Designer\nrole: UI\n---\nPolish the UI.\n';
mkdirSync(SHOTS, { recursive: true });

const check = (name: string, ok: boolean) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`);
  if (!ok) {
    process.exitCode = 1;
  }
};

const root = mkdtempSync(join(tmpdir(), 'settings-safe-'));
const home = mkdtempSync(join(tmpdir(), 'settings-safe-home-'));
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
git('init', '-q', '-b', 'main');
git('config', 'user.name', 'Shots');
git('config', 'user.email', 'shots@example.com');
writeFileSync(join(root, '.gitignore'), 'node_modules\n');
git('add', '-A');
git('commit', '-q', '-m', 'Site');
mkdirSync(join(root, '.feega/flows'), { recursive: true });
mkdirSync(join(root, '.feega/agents'), { recursive: true });
writeFileSync(join(root, '.feega/swarm.json'), '{"agents":["designer"]}\n');
writeFileSync(join(root, '.feega/flows/signup.json'), FLOW);
writeFileSync(join(root, '.feega/agents/designer.md'), AGENT);

const panel = await openPanel(root, DARK, undefined, undefined, { session: true, backupHome: home });
const { page, edits } = panel;
await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(800);

const shot = async (name: string) => {
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};
const pushHistory = () => panel.reply({ kind: 'history', changes: edits.history().map((c) => ({ ...c, agent: c.prop === 'agent' })), canUndo: edits.canUndo(), canRedo: false });
const settingsFile = (path: string) => join(root, '.feega', path);

const PAGE = join(root, 'src/routes/+page.svelte');
const original = readFileSync(PAGE, 'utf8');
await edits.agentWrite('src/routes/+page.svelte', `${original}\n<!-- code edit -->\n`, 'claude');
await edits.agentWrite('.feega/swarm.json', SWARM, 'claude');
await edits.agentWrite('.feega/agents/developer.md', '---\nname: Developer\nrole: Code\n---\nShip it.\n', 'claude');
await edits.agentWrite('.feega/flows/checkout.json', '{"slug":"checkout","name":"Checkout","steps":[]}\n', 'claude');

await page.locator('[data-testid=element-changes-tab]').click();
await pushHistory();
await shot('1-before-discard');
check('settings group is listed apart from the code edits', (await page.locator('[data-testid=settings-changed]').count()) === 1);

await page.locator('[data-testid=discard-all]').click();
await shot('2-discard-confirm');
await page.locator('[data-testid=discard-yes]').click();
await page.waitForTimeout(1500);
await pushHistory();
await shot('3-after-discard');

check('code is reverted', readFileSync(PAGE, 'utf8') === original);
check('swarm.json intact', readFileSync(settingsFile('swarm.json'), 'utf8') === SWARM);
check('agents intact', existsSync(settingsFile('agents/designer.md')) && existsSync(settingsFile('agents/developer.md')));
check('flows intact', existsSync(settingsFile('flows/signup.json')) && existsSync(settingsFile('flows/checkout.json')));

const backupDirs = () => readdirSync(join(home, '.feega/backups')).flatMap((id) => readdirSync(join(home, '.feega/backups', id)));
check('home backup exists', backupDirs().length > 0);
check('project backup exists', readdirSync(join(root, '.git/feega-backup')).length > 0);

rmSync(settingsFile(''), { recursive: true, force: true });
git('clean', '-fdq', '--', '.feega');
check('simulated branch-switch clean wiped .feega', !existsSync(settingsFile('')));

await page.locator('[data-testid=settings-restore-open]').click();
await page.waitForTimeout(600);
await shot('4-restore-list');
await page.locator('[data-testid=settings-restore-go]').first().click();
await page.waitForTimeout(1200);
await shot('5-restored');

check('restore brought swarm.json back', existsSync(settingsFile('swarm.json')));
check('restore brought agents back', existsSync(settingsFile('agents/designer.md')));
check('restore brought flows back', existsSync(settingsFile('flows/signup.json')));
check('restored swarm.json content matches', readFileSync(settingsFile('swarm.json'), 'utf8') === SWARM);

await panel.close();
process.exit(process.exitCode ?? 0);
