import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.LAYOUT_CHAT = '1';
process.env.FEEGA_HOME = mkdtempSync(join(tmpdir(), 'settings-home-'));

const SHOTS = process.env.SHOTS_DIR ?? mkdtempSync(join(tmpdir(), 'settings-shots-'));
const START_MS = 60_000;
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'settings-app-'));
cpSync(fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url)), root, { recursive: true });
symlinkSync(fileURLToPath(new URL('../../node_modules', import.meta.url)), join(root, 'node_modules'));
writeFileSync(join(root, '.gitignore'), 'node_modules\n.svelte-kit\n.feega\n');
const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
git('init', '-q', '-b', 'main');
git('add', '-A');
git('-c', 'user.name=Shots', '-c', 'user.email=shots@example.com', 'commit', '-q', '-m', 'Site');

const { openPanel, DARK } = await import('./harness.mts');
const { SETTINGS, SettingKey } = await import('../src/settings.ts');

const panel = await openPanel(root, DARK, undefined, { env: () => ({ path: ['/bin'], home: '/none', exists: (p: string) => p === '/bin/opencode', appName: '', extensions: [] }) });
const { page } = panel;
const at = (id: string) => page.locator(`[data-testid="${id}"]`);
const row = (id: string) => page.locator(`[data-testid=settings-row][data-row="${id}"]`);
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });

const fromAppMenu = () => page.evaluate(() => (window as unknown as { appMenuSettings: () => void }).appMenuSettings());

await page.addInitScript(() => {
  let kept = { editorPort: 0, reopenOnLaunch: true, automaticUpdates: true, cloud: false };
  const preferences = { read: async () => kept, write: async (change: object) => (kept = { ...kept, ...change }), relayout: async () => undefined };
  const onSettings = (open: () => void) => Object.assign(window, { appMenuSettings: open });
  Object.assign(window, { feegaDesktop: { preferences, onSettings } });
});
await page.reload();
await page.setViewportSize({ width: 1440, height: 900 });
await at('ai-input').first().waitFor({ timeout: START_MS });
await page.waitForTimeout(2000);

assert.equal(await at('side-wide').count(), 0);
const gear = (await at('rail-settings').boundingBox())!;
const person = (await at('rail-account').boundingBox())!;
console.log('gear', gear, 'person', person);
await shot('1-sidebar-icon');

await at('logo-button').first().click();
await at('open-settings').click();
await at('settings-dialog').waitFor();
await shot('2-from-the-logo');

const seen = new Set<string>();
for (const topic of await page.locator('[data-testid^=settings-topic-]').all()) {
  await topic.click();
  const id = (await topic.getAttribute('data-testid'))!.replace('settings-topic-', '');
  assert.equal(await at('settings-title').innerText(), (await topic.innerText()).trim());
  for (const one of await page.locator('[data-testid=settings-row]').all()) {
    seen.add((await one.getAttribute('data-row'))!);
  }
  await page.waitForFunction(() => {
    const el = document.querySelector('[data-testid=settings-page]')!;
    return el.scrollWidth <= el.clientWidth;
  }, undefined, { timeout: 3000 }).catch(() => assert.fail(`${id} is too wide`));
  await page.waitForTimeout(150);
  await shot(`topic-${id}`);
}
const missing = SETTINGS.map((one) => one.key).filter((key) => !seen.has(key));
console.log('settings not shown', missing);
assert.deepEqual(missing.filter((key) => key !== SettingKey.ConnectDevices), []);

await at('settings-topic-editing').click();
const motion = row(SettingKey.Motion).getByRole('switch');
const before = await motion.isChecked();
await motion.click();
await page.waitForTimeout(400);
assert.equal(await motion.isChecked(), !before);
await row(SettingKey.Styling).locator('select').selectOption('css');
await at('settings-topic-app').click();
await row(SettingKey.DevCommand).locator('input').fill('pnpm dev');
await page.keyboard.press('Enter');
await page.keyboard.press('Tab');
await page.waitForTimeout(400);
await at('settings-topic-desktop').click();
await row('cloud').getByRole('switch').click();
await row('editor-port').locator('input').fill('4300');
await page.keyboard.press('Tab');
await page.waitForTimeout(300);
assert.equal(await row('cloud').getByRole('switch').isChecked(), true);

await page.keyboard.press('Escape');
await at('settings-dialog').waitFor({ state: 'detached' });
await page.reload();
await at('ai-input').first().waitFor({ timeout: START_MS });
await page.waitForTimeout(1500);

await fromAppMenu();
await at('settings-dialog').waitFor();
await at('settings-topic-editing').click();
assert.equal(await motion.isChecked(), !before);
assert.equal(await row(SettingKey.Styling).locator('select').inputValue(), 'css');
await at('settings-topic-app').click();
assert.equal(await row(SettingKey.DevCommand).locator('input').inputValue(), 'pnpm dev');

await at('settings-search').fill('notify phone');
assert.equal(await page.locator('[data-testid=settings-row]').count() > 0, true);
await shot('3-search');
await page.keyboard.press('Escape');
assert.equal(await at('settings-dialog').count(), 1);
for (let i = 0; i < 40; i++) {
  await page.keyboard.press('Tab');
  assert.ok(await at('settings-dialog').evaluate((el) => el.contains(document.activeElement)), `focus left after ${i + 1} tabs`);
}
await page.keyboard.press('Escape');
await at('settings-dialog').waitFor({ state: 'detached' });

await at('rail-settings').click();
await at('settings-dialog').waitFor();
await at('settings-topic-connections').click();
await page.locator('[data-row=plugins] button').click();
await at('settings-dialog').waitFor({ state: 'detached' });
await page.waitForTimeout(600);
await shot('4-plugins-from-settings');
await page.keyboard.press('Escape');

await page.waitForTimeout(300);
await fromAppMenu();
await at('settings-dialog').waitFor();
await page.setViewportSize({ width: 390, height: 780 });
await page.waitForTimeout(800);
if ((await at('settings-dialog').count()) === 1) {
  await at('settings-topic-notifications').click();
  await shot('5-narrow');
  const over = await at('settings-page').evaluate((el) => el.scrollWidth - el.clientWidth);
  assert.ok(over <= 0, `narrow page is ${over}px too wide`);
}
console.log('ok', SHOTS);
await panel.close();
process.exit(0);
