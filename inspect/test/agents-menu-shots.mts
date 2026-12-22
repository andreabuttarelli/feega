import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { DARK, LIGHT, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const THEME = process.env.THEME === 'light' ? LIGHT : DARK;
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
mkdirSync(SHOTS, { recursive: true });

const put = (base: string, path: string, text: string) => {
  mkdirSync(dirname(join(base, path)), { recursive: true });
  writeFileSync(join(base, path), text);
};

const REVIEW_PROMPT = `You review changes before they are merged. Read the diff first, then the files around it.

## What to look for

1. **Bugs.** Wrong conditions, missing awaits, unhandled errors, off-by-one slips.
2. **Regressions.** Anything the change breaks that the tests do not cover.
3. **Style.** Only what the repo already enforces. Never invent rules.

## How to answer

- Lead with the verdict: approve, or request changes.
- One finding per bullet, each with the file and the line.
- Quote the smallest snippet that shows the problem.
- Suggest the fix in one sentence, not a rewrite.

## Never

- Comment on formatting a linter already catches.
- Ask for tests the change does not need.
- Approve a change you did not read to the end.

\`\`\`ts
const verdict = findings.length === 0 ? 'approve' : 'request changes';
\`\`\`

When the diff is larger than 400 lines, say so and review it in passes: the data layer first, then the logic, then the interface. Report after each pass.`;

const FOUND: [string, string, string, string?][] = [
  ['Code Reviewer', 'Reviews diffs for bugs and regressions', REVIEW_PROMPT, 'opus'],
  ['Planner', 'Plans a feature before any code is written', 'Write a short plan with steps and risks.'],
  ['Test Writer', 'Adds missing tests next to the code', 'Write the failing test first.'],
  ['Security Auditor', 'Looks for injection, secrets and unsafe defaults', 'Check inputs, secrets and permissions.'],
  ['Docs Writer', 'Keeps README and docs pages in step', 'Update the docs the change touches.'],
  ['Release Notes', 'Drafts release notes from merged pull requests', 'Group by user-visible change.'],
  ['Migration Helper', 'Moves a codebase to the next major version', 'Read the changelog, then migrate.'],
  ['Refactorer', 'Splits long functions without changing behaviour', 'Keep behaviour identical.'],
  ['Bug Triager', 'Reproduces a report and finds the cause', 'Reproduce, then bisect.'],
  ['Accessibility Checker', 'Finds contrast, focus and label problems', 'Check roles, labels and focus order.'],
  ['SQL Reviewer', 'Reads queries for locks and missing indexes', 'Explain the plan before judging.'],
  ['Commit Writer', 'Writes commit messages in the repo style', 'Subject in the imperative, body why.'],
  ['Dependency Updater', 'Bumps packages and reads their changelogs', 'One package per commit.'],
  ['Performance Profiler', 'Finds the slow path with a real profile', 'Measure before changing anything.']
];

const AGENTS = [
  { slug: 'code-reviewer', name: 'Code Reviewer', role: 'Reviews pull requests for bugs and regressions' },
  { slug: 'test-writer', name: 'Test Writer', role: 'Adds the tests a change is missing' },
  { slug: 'release-notes', name: 'Release Notes', role: 'Drafts the changelog from merged work' },
  { slug: 'a11y-auditor', name: 'Accessibility Auditor', role: 'Checks contrast, focus order and labels' },
  { slug: 'copy-editor', name: 'Copy Editor', role: 'Tightens interface text and removes filler', state: 'hidden' },
  { slug: 'migration-planner', name: 'Migration Planner', role: 'Plans framework upgrades in small safe steps' },
  { slug: 'perf-profiler', name: 'Performance Profiler', role: 'Finds the slow path with a real profile', state: 'off' }
].map((agent) => ({ provider: 'claude', instructions: 'Do the job.', ...agent }));

function prepared(): { root: string; home: string } {
  const root = mkdtempSync(join(tmpdir(), 'menu-shots-'));
  const home = mkdtempSync(join(tmpdir(), 'menu-home-'));
  cpSync(SOURCE, root, { recursive: true });
  symlinkSync(MODULES, join(root, 'node_modules'));
  FOUND.forEach(([name, description, prompt, model], at) => {
    const file = `---\nname: ${name}\ndescription: ${description}\n${model ? `model: ${model}\n` : ''}${name === 'Code Reviewer' ? 'tools: Read, Grep, Glob, Bash\n' : ''}---\n${prompt}\n`;
    put(at < 9 ? root : home, `.claude/agents/${name.toLowerCase().replace(/ /g, '-')}.md`, file);
  });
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
const panel = await openPanel(root, THEME, undefined, {
  env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/claude', appName: '', extensions: [] }),
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps)
}, { agentHome: home });
const { page } = panel;
await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(1500);

const settle = () => page.waitForTimeout(450);
const menu = page.locator('[data-testid=agent-menu-popover]');
const shot = async (name: string) => {
  await settle();
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};
const crop = async (name: string) => {
  await settle();
  const box = (await menu.boundingBox())!;
  await page.screenshot({ path: join(SHOTS, `${name}.png`), clip: { x: box.x - 24, y: box.y - 24, width: box.width + 48, height: box.height + 48 } });
};
const defs = (list: unknown[]) => page.evaluate((agents) => window.postMessage({ kind: 'agent-defs', agents }, '*'), list);

await page.locator('[data-testid=profile-skip]').click({ timeout: 4000 }).catch(() => undefined);
await page.waitForTimeout(500);
await page.locator('[data-testid=agent-import-ask-later]').click({ timeout: 2000 }).catch(() => undefined);
await page.waitForTimeout(400);
await defs(AGENTS);
await page.waitForTimeout(500);
const more = page.locator('[data-testid=rail-agent-more]');

await more.click();
await page.mouse.move(1300, 160);
await crop('1-menu-crop');
await shot('1-menu');
const edge = async (label: string) => {
  const box = (await menu.boundingBox())!;
  const anchor = (await more.boundingBox())!;
  console.log('EDGE', label, 'menu bottom', Math.round(box.y + box.height), 'button bottom', Math.round(anchor.y + anchor.height));
};
await edge('list');
await page.evaluate(() => { const w = window as unknown as { toHost: unknown; savedToHost: unknown }; w.savedToHost = w.toHost; w.toHost = () => undefined; });
const mover = page.locator('[data-testid=agent-menu-row][data-slug=test-writer]');
const yOf = async () => Math.round((await mover.boundingBox())!.y);
await mover.hover();
const before = await yOf();
await mover.locator('[data-testid=agent-eye]').click();
await defs(AGENTS.map((agent) => (agent.slug === 'test-writer' ? { ...agent, state: 'hidden' } : agent)));
await page.waitForTimeout(500);
const under = await yOf();
console.log('ORDER', JSON.stringify(await page.locator('[data-testid=agent-menu-row]').evaluateAll((els) => els.map((el) => `${(el as HTMLElement).dataset.slug}:${(el as HTMLElement).dataset.state}`))));
await page.mouse.move(1300, 160);
await page.waitForTimeout(700);
console.log('MOVE before', before, 'while pointer on row', under, 'after leaving', await yOf());
await defs(AGENTS);
await page.mouse.move(1300, 160);
await page.waitForTimeout(700);
await page.evaluate(() => { const w = window as unknown as { toHost: unknown; savedToHost: unknown }; w.toHost = w.savedToHost; });

const rowBox = page.locator('[data-testid=agent-menu-row][data-slug=test-writer]');
await rowBox.hover();
await shot('2-row-hover');
await page.locator('[data-testid=agent-menu-row][data-slug=copy-editor]').hover();
await crop('2b-hidden-hover-crop');

await page.locator('[data-testid=agent-import-open]').click();
await page.mouse.move(1300, 160);
await shot('3-import-list');
await edge('import');
await page.locator('[data-testid=agent-import-row]').nth(2).hover();
await crop('3b-import-hover-crop');

const review = (name: string) => page.locator('[data-testid=agent-import-row]', { hasText: name }).locator('[data-testid=agent-import-review]');
await review('Code Reviewer').click();
await page.mouse.move(1300, 160);
await shot('4-review');
await edge('review');
await crop('4-review-crop');

await page.keyboard.press('Escape');
await page.waitForTimeout(300);
for (const name of ['Security Auditor', 'Docs Writer', 'Commit Writer']) {
  await review(name).click();
  await page.locator('[data-testid=agent-import-ignore]').click();
  await page.waitForTimeout(300);
}
await page.locator('[data-testid=agent-ignored-toggle]').click();
await crop('3c-import-ignored-crop');
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
await page.keyboard.press('Escape');
await page.waitForTimeout(300);

await page.evaluate(() => window.postMessage({ kind: 'ai-chats', active: null, chats: [{ id: 'c1', agent: 'claude', slug: 'code-reviewer', title: 'Review the checkout change', updatedAt: Date.now(), running: true, queued: 0 }] }, '*'));
await more.click();
await page.locator('[data-testid=agent-menu-row][data-slug=code-reviewer] [data-testid=agent-power]').click();
await page.mouse.move(1300, 160);
await shot('5-turn-off-working');
await crop('5-turn-off-working-crop');

console.log('MENU_HEIGHT', (await menu.boundingBox())?.height);
await panel.close();
process.exit(0);
