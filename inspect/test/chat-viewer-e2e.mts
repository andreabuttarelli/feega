import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.LAYOUT_CHAT = '1';
process.env.FEEGA_HOME = mkdtempSync(join(tmpdir(), 'viewer-home-'));

const SHOTS = process.env.SHOTS_DIR ?? mkdtempSync(join(tmpdir(), 'viewer-shots-'));
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const START_MS = 45_000;
const STEP_MS = 15_000;
const WINDOWS = [{ width: 1500, height: 900 }, { width: 1000, height: 700 }];
const IMAGES = { wide: '3200x1400', tall: '1200x4000' };
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'viewer-app-'));
cpSync(fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url)), root, { recursive: true });
symlinkSync(fileURLToPath(new URL('../../node_modules', import.meta.url)), join(root, 'node_modules'));
writeFileSync(join(root, '.gitignore'), 'node_modules\n.svelte-kit\n.feega\n');
const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
git('init', '-q', '-b', 'main');
git('add', '-A');
git('-c', 'user.name=Shots', '-c', 'user.email=shots@example.com', 'commit', '-q', '-m', 'Site');

const files = mkdtempSync(join(tmpdir(), 'viewer-files-'));
const pathOf = (name: string) => join(files, name);
for (const [name, size] of Object.entries(IMAGES)) {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', `testsrc2=size=${size}`, '-frames:v', '1', pathOf(`${name}.png`)]);
}
writeFileSync(pathOf('notes.md'), `# Notes\n\n| ${'wide column | '.repeat(30)}\n| ${'--- | '.repeat(30)}\n\n${'A long paragraph. '.repeat(900)}`);
writeFileSync(pathOf('preview.html'), '<body style="margin:0;width:3000px;height:3000px;background:#88f"><h1>Preview</h1></body>');
writeFileSync(pathOf('say.md'), ['wide.png', 'tall.png', 'notes.md', 'preview.html'].map((name) => `- \`${pathOf(name)}\``).join('\n'));

const { openPanel, DARK } = await import('./harness.mts');
const { openAcpAgent } = await import('../src/host/ai/acp-session.ts');
const panel = await openPanel(root, DARK, undefined, {
  env: () => ({ path: ['/bin'], home: '/none', exists: (path) => path === '/bin/opencode', appName: '', extensions: [] }),
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps)
});
const { page } = panel;
page.setDefaultTimeout(STEP_MS);
await page.setViewportSize(WINDOWS[0]!);

if (process.env.ENGINE === 'webkit') {
  await page.addInitScript('window.webkit = { messageHandlers: { feegaPages: { postMessage: () => undefined }, feegaCapture: { postMessage: async () => null } } };');
  await page.addInitScript({ content: readFileSync(new URL('../../experiments/tauri/src/pages.js', import.meta.url), 'utf8') });
  await page.getByTestId('ai-input').first().waitFor({ timeout: START_MS });
  await page.reload();
}

const viewer = page.getByTestId('chat-viewer');
const close = viewer.getByRole('button', { name: 'Close', exact: true }).last();

async function assertView(name: string, selector: string) {
  for (const size of WINDOWS) {
    await page.setViewportSize(size);
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(SHOTS, `${name}-${size.width}.png`) });
    const problems: string[] = [];
    const backdrop = await viewer.locator('.top').evaluate((top) => top.previousElementSibling!.getBoundingClientRect().toJSON() as { width: number; height: number });
    const box = (await viewer.locator(selector).boundingBox())!;
    const shade = await viewer.locator('.top').evaluate((top) => getComputedStyle(top.previousElementSibling!).backgroundColor);
    if (!/^rgba\(0, 0, 0, 0\.9/.test(shade)) {
      problems.push(`the app shows through: ${shade}`);
    }
    if (backdrop?.width !== size.width || backdrop.height !== size.height) {
      problems.push(`the backdrop covers ${backdrop?.width}x${backdrop?.height}`);
    }
    if (box.x < 0 || box.y < 0 || box.x + box.width > size.width || box.y + box.height > size.height) {
      problems.push(`the content overflows: ${JSON.stringify(box)}`);
    }
    if (process.env.ENGINE !== 'webkit' && (await viewer.evaluate((one) => getComputedStyle(one).getPropertyValue('-webkit-app-region'))) !== 'no-drag') {
      problems.push('a click on the bar drags the window');
    }
    problems.forEach((problem) => failed.push(`${name} at ${size.width}px: ${problem}`));
  }
  const spot = (await close.boundingBox())!;
  await page.mouse.click(spot.x + spot.width / 2, spot.y + spot.height / 2);
  await viewer.waitFor({ state: 'detached' });
  await page.setViewportSize(WINDOWS[0]!);
}

const failed: string[] = [];
try {
  await page.getByTestId('ai-input').first().waitFor({ timeout: START_MS });
  await page.getByTestId('ai-input').first().fill(`say ${pathOf('say.md')}`);
  await page.getByTestId('ai-send').first().click();
  await page.getByTestId('chat-thumb').nth(1).waitFor({ timeout: START_MS });

  await page.getByTestId('chat-thumb').nth(0).click();
  await assertView('1-wide', '.image');
  await page.getByTestId('chat-thumb').nth(1).click();
  await assertView('2-tall', '.image');
  await page.locator('[data-kind=html] [data-testid=chat-artifact-open]').click();
  await assertView('3-html', 'iframe');

  await page.getByTestId('chat-float-out').click();
  await page.waitForTimeout(800);
  await page.getByTestId('chat-thumb').nth(1).click();
  await assertView('4-floating', '.image');

  await page.getByTestId('chat-thumb').nth(0).click();
  await page.mouse.click(4, WINDOWS[0]!.height - 4);
  await viewer.waitFor({ state: 'detached' });

  await page.getByTestId('rail-toggle').click();
  await page.getByTestId('rail-new-chat').click();
  await page.waitForTimeout(800);
  await page.getByTestId('rail-chat').first().hover();
  await page.getByTestId('rail-chat-row-beside').first().click();
  const side = page.getByTestId('chat-panel');
  await side.getByTestId('ai-input').fill(`say ${pathOf('say.md')}`);
  await side.getByTestId('ai-send').click();
  await side.getByTestId('chat-thumb').nth(1).click();
  await assertView('5-beside', '.image');

  await side.locator('[data-kind=markdown] [data-testid=chat-artifact-open]').click();
  const sheet = page.getByTestId('document');
  await sheet.waitFor();
  await page.screenshot({ path: join(SHOTS, '6-document.png') });
  const extra = await sheet.evaluate((one) => one.scrollWidth - one.clientWidth);
  extra > 0 && failed.push(`the document overflows to the right by ${extra}px`);
} catch (error) {
  await page.screenshot({ path: join(SHOTS, 'failed.png') });
  failed.push(String(error));
}
await panel.close();
console.log(failed.length ? failed.join('\n') : 'PASS');
process.exit(failed.length ? 1 : 0);
