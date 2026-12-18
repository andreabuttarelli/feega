import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
mkdirSync(SHOTS, { recursive: true });

function prepared(): string {
  const root = mkdtempSync(join(tmpdir(), 'profile-ask-'));
  cpSync(SOURCE, root, { recursive: true });
  symlinkSync(MODULES, join(root, 'node_modules'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Shots');
  git('config', 'user.email', 'shots@example.com');
  execFileSync('sh', ['-c', 'printf "node_modules\\n" > .gitignore'], { cwd: root });
  git('add', '-A');
  git('commit', '-q', '-m', 'Site');
  return root;
}

const panel = await openPanel(prepared(), DARK);
const { page } = panel;
const card = page.locator('[data-testid=profile-ask]');

await card.waitFor({ timeout: 30_000 });
assert.equal(await card.count(), 1, 'a signed-out editor is asked');
await page.screenshot({ path: join(SHOTS, '1-signed-out-card.png') });

await page.locator('[data-testid=profile-role-designer]').click();
await page.locator('[data-testid=profile-setting-agency]').waitFor();
await page.screenshot({ path: join(SHOTS, '2-step-where.png') });
await page.locator('[data-testid=profile-setting-agency]').click();
await page.locator('[data-testid=profile-team-11-50]').waitFor();
await page.screenshot({ path: join(SHOTS, '2b-step-team.png') });
await page.locator('[data-testid=profile-team-11-50]').click();
await page.locator('[data-testid=profile-found-ai]').click();
await page.screenshot({ path: join(SHOTS, '2c-step-found.png') });

await page.locator('[data-testid=profile-done]').click();
await card.waitFor({ state: 'detached' });
assert.equal(panel.profileServer.sent.length, 0, 'nothing is sent while signed out');
assert.deepEqual((await panel.profileStore.read()).answers, { role: 'designer', setting: 'agency', teamSize: '11-50', foundVia: 'ai' }, 'the answers are kept locally');
assert.deepEqual(panel.profileServer.usage, ['role:designer', 'setting:agency', 'team_size:11-50', 'found_via:ai'], 'the anonymous event carries the answers');
await page.screenshot({ path: join(SHOTS, '3-after-answer-signed-out.png') });

await panel.signInProfile();
await page.waitForTimeout(300);
assert.deepEqual(panel.profileServer.sent, [{ role: 'designer', setting: 'agency', teamSize: '11-50', foundVia: 'ai' }], 'sign-in pushes the stored answers once');
assert.equal((await panel.profileStore.read()).synced, true, 'the answers are marked synced');
assert.equal(await card.count(), 0, 'nobody is asked again');
await page.screenshot({ path: join(SHOTS, '4-after-sign-in.png') });

await panel.signInProfile();
assert.equal(panel.profileServer.sent.length, 1, 'a second sign-in does not send again');

await panel.close();
process.exit(0);
