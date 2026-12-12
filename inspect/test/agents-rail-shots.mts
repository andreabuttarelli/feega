import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const FRAMES = mkdtempSync(join(tmpdir(), 'agents-rail-frames-'));
mkdirSync(SHOTS, { recursive: true });

function prepared(): string {
  const root = mkdtempSync(join(tmpdir(), 'rail-shots-'));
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

const panel = await openPanel(prepared(), DARK, undefined, {
  env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode' || p === '/bin/gemini', appName: '', extensions: [] }),
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps)
});
const { page, frame: previewFrame } = panel;
await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(800);

let frame = 0;
const snap = async (count = 1, gap = 120) => {
  for (let i = 0; i < count; i++) {
    await page.screenshot({ path: join(FRAMES, `f${String(frame++).padStart(4, '0')}.png`) });
    await page.waitForTimeout(gap);
  }
};
const shot = async (name: string) => {
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};

await page.evaluate(() => window.postMessage({ kind: 'agent-defs', agents: [
  { slug: 'ui-polisher', name: 'UI Polisher', role: 'Makes the interface tidy and consistent', provider: 'opencode', instructions: 'Fix spacing.' },
  { slug: 'copy-editor', name: 'Copy Editor', role: 'Tightens the words', provider: 'gemini', instructions: 'Cut filler.' }
] }, '*'));
await panel.pickAt('h1');
await page.waitForTimeout(600);
await page.locator('[data-testid=rail-agent][data-slug=ui-polisher]').click();
await page.waitForTimeout(800);
await shot('dimmed-overlay');
const boxes = await page.evaluate(() => {
  const box = (selector: string) => {
    const r = document.querySelector(selector)!.getBoundingClientRect();
    return { top: r.top, height: r.height, mid: r.top + r.height / 2 };
  };
  return { toolbar: box('[data-testid=toolbar]'), header: box('[data-testid=agent-overlay] header'), logo: box('[data-testid=rail-logo]'), avatar: box('[data-testid=agent-overlay] header [data-testid=ai-agent]'), panel: box('[data-testid=agent-overlay]') };
});
console.log('BOXES', JSON.stringify(boxes));
await page.locator('[data-testid=overlay-close]').click();

await page.locator('[data-testid=rail-agent][data-slug=ui-polisher]').click();
await page.waitForTimeout(800);
await page.locator('[data-testid=ai-history]').click();
await shot('history-view');
await page.locator('[data-testid=ai-history-back]').click();
await page.locator('[data-testid=overlay-settings]').click();
await shot('settings-view');
await page.locator('[data-testid=overlay-settings]').click();
await page.locator('[data-testid=overlay-pin]').click();
await shot('pinned-full-height');
await page.locator('[data-testid=overlay-pin]').click();
await page.locator('[data-testid=overlay-close]').click();
await page.locator('[data-testid=rail-agent][data-slug=copy-editor]').click({ button: 'right' });
await shot('rail-menu');
await page.keyboard.press('Escape');

await panel.pickAt('h1');
await page.waitForTimeout(600);
await shot('no-auto-pill');
const h1 = (await previewFrame.locator('h1').first().boundingBox())!;
await page.mouse.click(h1.x + 20, h1.y + 20, { button: 'right' });
await page.waitForTimeout(500);
await page.locator('[data-op=ask-agent]').hover();
await page.waitForTimeout(500);
await shot('ask-agent-menu');
await page.locator('[data-op="ask-agent:copy-editor"]').click();
await page.waitForTimeout(800);
await shot('ask-pill-with-agent');
await page.keyboard.press('Escape');

await page.locator('[data-testid=flows-mode]').click();
await page.waitForTimeout(1500);
await page.locator('[data-testid=canvas-swarm]').click();
await page.waitForTimeout(800);
await page.locator('[data-testid=swarm-start-demo]').click();
await page.waitForTimeout(30000);
await shot('flows-results-done');
await page.locator('[data-testid=swarm-results-close]').click();
await page.waitForTimeout(400);
await page.locator('[data-testid=canvas-results]').click();
await shot('flows-results-reopened');

await panel.close();
