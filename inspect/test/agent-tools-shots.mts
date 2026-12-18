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

const root = mkdtempSync(join(tmpdir(), 'tools-shots-'));
const home = mkdtempSync(join(tmpdir(), 'tools-home-'));
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
put(root, '.claude/skills/deploy/SKILL.md', '---\nname: deploy\ndescription: Ship the site\n---\n');
put(root, '.codex/skills/release-notes/SKILL.md', '---\nname: release-notes\ndescription: Draft notes\n---\n');
put(home, '.claude/skills/code-review/SKILL.md', '---\nname: code-review\ndescription: Review a diff\n---\n');
put(root, '.mcp.json', JSON.stringify({ mcpServers: { postgres: { command: 'npx', args: ['postgres-mcp'], env: { URL: 'secret' } }, figma: { type: 'http', url: 'https://figma.example/mcp', headers: { Authorization: 'Bearer secret' } } } }));
put(home, '.claude.json', JSON.stringify({ projects: { [root]: { enabledMcpjsonServers: ['figma'] } }, mcpServers: { github: { type: 'http', url: 'https://github.example/mcp' } } }));
put(home, '.codex/config.toml', '[mcp_servers.docs]\ncommand = "docs-mcp"\n');
const run = (...args: string[]) => execFileSync('git', args, { cwd: root });
run('init', '-q', '-b', 'main');
run('config', 'user.name', 'Shots');
run('config', 'user.email', 'shots@example.com');
put(root, '.gitignore', 'node_modules\n');
run('add', '-A');
run('commit', '-q', '-m', 'Site');

const panel = await openPanel(root, DARK, undefined, {
  env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/claude' || p === '/bin/codex', appName: '', extensions: [] }),
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps)
}, { agentHome: home });
const { page } = panel;
await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(800);
await page.evaluate(() => window.postMessage({ kind: 'agent-defs', agents: [{ slug: 'reviewer', name: 'Reviewer', role: 'Reviews changes', provider: 'codex', instructions: 'Review.' }] }, '*'));
await panel.pickAt('h1');
await page.waitForTimeout(600);
await page.locator('[data-testid=rail-agent][data-slug=reviewer]').click();
await page.waitForTimeout(800);
await page.locator('[data-testid=overlay-settings]').click();
await page.waitForTimeout(1200);
await page.screenshot({ path: join(SHOTS, 'agent-tools-collapsed.png') });
await page.locator('[data-testid=tools-mcp]').click();
await page.waitForTimeout(500);
await page.screenshot({ path: join(SHOTS, 'agent-tools-open.png') });
console.log('ROWS', await page.locator('[data-testid=tool-mcp]').count());
process.exit(0);
