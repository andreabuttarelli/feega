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
const { page } = panel;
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
  { slug: 'ux-reviewer', name: 'UX Reviewer', role: 'Reviews flows and pages for usability', provider: 'opencode', instructions: 'Look for confusing steps, dead ends and missing feedback.' },
  { slug: 'ui-polisher', name: 'UI Polisher', role: 'Makes the interface tidy and consistent', provider: 'opencode', instructions: 'Fix spacing, alignment, sizes and colours so the page follows its own design system.' },
  { slug: 'copy-editor', name: 'Copy Editor', role: 'Tightens the words on the page', provider: 'gemini', instructions: 'Cut filler, fix grammar and keep one voice.' },
  { slug: 'flow-tester', name: 'Flow Tester', role: 'Runs the flows and reports what breaks', provider: 'gemini', instructions: 'Walk the flows as a visitor with a goal.' }
] }, '*'));
await panel.pickAt('h1');
await page.waitForTimeout(600);
await shot('design-rail');
await snap(6);

await page.locator('[data-testid=rail-agent][data-slug=ui-polisher]').hover();
await page.waitForTimeout(700);
await page.screenshot({ path: join(SHOTS, 'rail-tooltip.png'), clip: { x: 0, y: 0, width: 420, height: 560 } });
await snap(4);

await page.locator('[data-testid=rail-agent][data-slug=ui-polisher]').click();
await snap(8);
await page.locator('[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: 10_000 });
await shot('design-overlay');
await snap(4);

await page.locator('[data-testid=ai-input]').fill('hello');
await snap(4);
await page.locator('[data-testid=ai-send]').click();
await snap(14, 150);
await shot('design-overlay-sent');

await page.locator('[data-testid=ai-history]').click();
await shot('panel-history');
await page.locator('[data-testid=ai-history]').click();
await snap(3);
await page.locator('[data-testid=overlay-settings]').click();
await shot('panel-settings');
await page.locator('[data-testid=overlay-settings]').click();
await page.locator('[data-testid=overlay-pin]').click();
await shot('panel-pinned');
await snap(4);
await page.locator('[data-testid=overlay-pin]').click();
await page.locator('[data-testid=overlay-close]').click();
await snap(3);
await page.locator('[data-testid=rail-agent][data-slug=copy-editor]').click({ button: 'right' });
await shot('rail-context-menu');
await page.locator('[data-testid=agent-edit]').click();
await shot('edit-from-rail');

await panel.close();
execFileSync('ffmpeg', ['-y', '-framerate', '7', '-i', join(FRAMES, 'f%04d.png'), '-vf', 'scale=1440:-2,format=yuv420p', '-c:v', 'libx264', '-crf', '20', join(SHOTS, 'open-agent-from-design.mp4')], { stdio: 'ignore' });
