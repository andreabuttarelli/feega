import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const OVER_LIMIT_BYTES = 21 * 1024 * 1024;
const PNG_1PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
process.on('unhandledRejection', (error) => (console.error(error), process.exit(1)));
mkdirSync(SHOTS, { recursive: true });

function prepared(): string {
  const root = mkdtempSync(join(tmpdir(), 'attach-shots-'));
  cpSync(SOURCE, root, { recursive: true });
  symlinkSync(MODULES, join(root, 'node_modules'));
  mkdirSync(join(root, 'assets'));
  writeFileSync(join(root, 'assets/a.txt'), 'a\n');
  writeFileSync(join(root, 'notes.md'), '# Notes\n');
  writeFileSync(join(root, 'src/Button.svelte'), '<button>Go</button>\n');
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Shots');
  git('config', 'user.email', 'shots@example.com');
  writeFileSync(join(root, '.gitignore'), 'node_modules\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'Site');
  return root;
}

const APP = prepared();

const open = () =>
  openPanel(APP, DARK, undefined, {
    env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }),
    open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE, 'images'] }, deps)
  });

type Dropped = { name: string; type: string; base64: string };

const drag = (page: Page, kind: 'dragenter' | 'dragleave' | 'drop', uris: string[], files: Dropped[] = []) =>
  page.evaluate(
    ([type, list, dropped]) => {
      const transfer = new DataTransfer();
      if ((list as string[]).length) {
        transfer.setData('text/uri-list', (list as string[]).join('\r\n'));
      }
      (dropped as Dropped[]).forEach((f) => transfer.items.add(new File([Uint8Array.from(atob(f.base64), (c) => c.charCodeAt(0))], f.name, { type: f.type })));
      document.querySelector('.composer')!.dispatchEvent(new DragEvent(type as string, { dataTransfer: transfer, bubbles: true, cancelable: true }));
    },
    [kind, uris, files] as const
  );

const text = (name: string, body: string, type = 'text/markdown'): Dropped => ({ name, type, base64: Buffer.from(body).toString('base64') });
const chips = (page: Page) => page.locator('[data-testid=ai-file-chip]');
const lastReply = (page: Page) => page.locator('.agent').last();

const session = await open();
const { page } = session;
await page.waitForTimeout(800);
await page.evaluate(() => window.postMessage({ kind: 'agent-defs', agents: [{ slug: 'copy-editor', name: 'Copy Editor', role: 'Tightens the words', provider: 'opencode', instructions: 'Cut filler.' }] }, '*'));
await session.pickAt('h1');
await page.waitForTimeout(600);
await page.locator('[data-testid=rail-agent][data-slug=copy-editor]').click();
await page.locator('[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: 15_000 });
await page.getByText('skip', { exact: true }).click({ timeout: 2_000 }).catch(() => undefined);

await drag(page, 'dragenter', [`file://${APP}/src/Button.svelte`]);
await page.locator('[data-testid=ai-drop]').waitFor();
await page.screenshot({ path: join(SHOTS, '1-drop-overlay.png') });
await drag(page, 'dragleave', []);
assert.equal(await page.locator('[data-testid=ai-drop]').count(), 0, 'the overlay goes away when the drag leaves');

await drag(page, 'drop', [`file://${APP}/src/Button.svelte`, `file://${APP}/notes.md`]);
await drag(page, 'drop', [], [text('brief.pdf', '%PDF-1.4 the Q3 launch brief', 'application/pdf'), text('summary.md', '# Summary\nShip on Friday.')]);
await chips(page).nth(3).waitFor();
await page.locator('[data-testid=ai-input]').fill('echo');
await page.screenshot({ path: join(SHOTS, '2-chips.png') });

await page.locator('[data-testid=ai-send]').click();
await lastReply(page).waitFor();
await page.waitForFunction(() => /\.feega\/attachments\//.test(document.body.textContent ?? ''));
const reply = await page.locator('.agent').allInnerTexts();
const received = reply.join('\n');
assert.match(received, /@src\/Button\.svelte/, 'an Explorer file reaches the agent as a path relative to the project');
assert.match(received, /@notes\.md/);
assert.match(received, /@\.feega\/attachments\/[^/]+\/brief\.pdf/, 'a dropped PDF is saved and named as an @file mention');
assert.match(received, /@\.feega\/attachments\/[^/]+\/summary\.md/);
const [chat] = readdirSync(join(APP, '.feega/attachments')).filter((name) => name !== '.gitignore');
assert.equal(readFileSync(join(APP, '.feega/attachments/.gitignore'), 'utf8'), '*\n');
assert.equal(readFileSync(join(APP, '.feega/attachments', chat!, 'summary.md'), 'utf8'), '# Summary\nShip on Friday.');
assert.equal(await chips(page).count(), 0, 'sending clears the chips');
await page.screenshot({ path: join(SHOTS, '3-sent-paths.png') });

await drag(page, 'drop', [`file://${APP}/assets`]);
await chips(page).first().waitFor();
await page.locator('[data-testid=ai-input]').fill('echo');
await page.locator('[data-testid=ai-send]').click();
await page.waitForFunction((root) => document.body.textContent?.includes(`@${root}/assets (folder, explore it with your tools)`), APP);
assert.ok(!existsSync(join(APP, '.feega/attachments', chat!, 'assets')), 'a folder is passed by its path, never copied');

const huge: Dropped = { name: 'huge.pdf', type: 'application/pdf', base64: Buffer.alloc(OVER_LIMIT_BYTES, 1).toString('base64') };
const pictures = Array.from({ length: 6 }, (_, i): Dropped => ({ name: `p${i}.png`, type: 'image/png', base64: PNG_1PX }));
await drag(page, 'drop', [], [huge, ...pictures]);
await page.locator('[data-testid=ai-image-notice]').waitFor();
const notice = await page.locator('[data-testid=ai-image-notice]').innerText();
assert.match(notice, /"huge\.pdf" is 21\.0 MB\. PDFs can be up to 20 MB\./);
assert.match(notice, /"p5\.png" left out: a message takes up to 5 images\./);
await page.screenshot({ path: join(SHOTS, '4-refusal.png') });

await session.close();
process.exit(0);
