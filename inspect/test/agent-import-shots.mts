import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
mkdirSync(SHOTS, { recursive: true });

const put = (base: string, path: string, text: string) => {
  mkdirSync(dirname(join(base, path)), { recursive: true });
  writeFileSync(join(base, path), text);
};

function prepared(): { root: string; home: string } {
  const root = mkdtempSync(join(tmpdir(), 'import-shots-'));
  const home = mkdtempSync(join(tmpdir(), 'import-home-'));
  cpSync(SOURCE, root, { recursive: true });
  symlinkSync(MODULES, join(root, 'node_modules'));
  put(root, '.claude/agents/reviewer.md', '---\nname: Code Reviewer\ndescription: Reviews diffs for bugs and style\nmodel: opus\ntools: Read, Grep\n---\nReview the change. Bugs first, style second.\n');
  put(root, '.claude/agents/planner.md', '---\nname: Planner\ndescription: Plans a feature before any code\n---\nWrite a short plan with steps and risks.\n');
  put(home, '.claude/agents/global-helper.md', '---\nname: Global Helper\ndescription: Works in every repo\n---\nHelp with anything.\n');
  put(home, '.config/goose/recipes/release.yaml', 'title: Release Notes\ndescription: Drafts release notes\ninstructions: |\n  Read the merged PRs.\n');
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Shots');
  git('config', 'user.email', 'shots@example.com');
  put(root, '.gitignore', 'node_modules\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'Site');

  return { root, home };
}

const { root, home } = prepared();
const panel = await openPanel(root, DARK, undefined, {
  env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/claude' || p === '/bin/codex', appName: '', extensions: [] }),
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps)
}, { agentHome: home });
const { page } = panel;
await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(1500);

const shot = async (name: string) => {
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};

await page.screenshot({ path: join(SHOTS, '0-before-sidebar.png') });
await page.locator('[data-testid=profile-skip]').click();
await page.waitForTimeout(500);
await shot('1-onboarding-step');
await page.locator('[data-testid=agent-import-ask-later]').click();
await page.waitForTimeout(400);
await page.locator('[data-testid=rail-agent-import]').screenshot({ path: join(SHOTS, '2-grid-icon.png') });
await page.locator('[data-testid=rail-agent-import]').click();
await shot('3-popover');
await page.keyboard.press('Escape');
await page.locator('[data-testid=rail-agent-import]').click();
await page.locator('[data-testid=agent-import-add-all]').click();
await page.waitForTimeout(600);
await shot('4-after-import');
const agents = await page.locator('[data-testid=rail-agent]').count();
const icon = await page.locator('[data-testid=rail-agent-import]').count();
console.log('RAIL_AGENTS', agents, 'IMPORT_ICON', icon);

await panel.close();
process.exit(0);
