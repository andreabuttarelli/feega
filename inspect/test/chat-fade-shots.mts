import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { DARK, LIGHT, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const LONG_MESSAGES = 8;
const MAX_FADE_PX = 16;
const BINARIES = ['opencode', 'grok', 'claude', 'codex'];
const WIDE = 900;
const NARROW = 380;
mkdirSync(SHOTS, { recursive: true });

function prepared(): string {
  const root = mkdtempSync(join(tmpdir(), 'fade-shots-'));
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

for (const [name, theme] of [['dark', DARK], ['light', LIGHT]] as const) {
  const panel = await openPanel(prepared(), theme, undefined, {
    env: () => ({ path: ['/bin'], home: '/none', exists: (p) => BINARIES.some((b) => p === `/bin/${b}`), appName: '', extensions: [] }),
    open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps)
  });
  const { page } = panel;
  await page.setViewportSize({ width: WIDE, height: 800 });
  await page.waitForTimeout(800);
  const ready = () => page.locator('[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: 8_000 });
  await page.evaluate(() => window.postMessage({ kind: 'agent-defs', agents: [{ slug: 'copy-editor', name: 'Copy Editor', role: 'Tightens the words', provider: 'opencode', instructions: 'Cut filler.' }] }, '*'));
  await page.waitForTimeout(600);
  await page.locator('[data-testid=rail-agent][data-slug=copy-editor]').click();
  await ready();

  const send = async (i: number) => {
    await page.locator('[data-testid=ai-input]').fill(`Make heading ${i + 1} smaller and tighten the copy around it`);
    await page.locator('[data-testid=ai-send]').click();
    await page.locator('.agent', { hasText: 'Hello' }).nth(i).waitFor({ timeout: 10_000 });
    await ready();
  };
  const measure = () => page.evaluate(() => {
    const first = document.querySelector('[data-testid=ai-thread] .user')!.getBoundingClientRect().top;
    const header = document.querySelector('[data-testid=ai-panel] header')!;
    const fade = getComputedStyle(header, '::before');
    const headerHeight = header.getBoundingClientRect().height;
    const fadeHeight = parseFloat(fade.height);
    return { first, fadeBottom: header.getBoundingClientRect().top + fadeHeight, fadeHeight, headerHeight, opacity: Number(fade.opacity), backdrop: fade.backdropFilter };
  });
  const scrollTo = (where: 'top' | 'middle' | 'end') => page.locator('[data-testid=ai-thread]').evaluate((el, w) => { el.scrollTop = w === 'top' ? 0 : w === 'middle' ? el.scrollHeight / 2 : el.scrollHeight; }, where);

  await send(0);
  const short = await measure();
  console.log(name, 'short', JSON.stringify(short));
  assert.ok(short.first >= short.fadeBottom, `${name}: first message starts at ${short.first}, fade ends at ${short.fadeBottom}`);
  await page.screenshot({ path: join(SHOTS, `${name}-short.png`) });

  for (let i = 1; i < LONG_MESSAGES; i++) { await send(i); }
  for (const where of ['top', 'middle', 'end'] as const) {
    await scrollTo(where);
    await page.waitForTimeout(300);
    const m = await measure();
    console.log(name, where, JSON.stringify(m));
    assert.ok(m.fadeHeight - m.headerHeight <= MAX_FADE_PX, `${name} ${where}: fade reaches ${m.fadeHeight - m.headerHeight}px below the header`);
    assert.equal(m.opacity, where === 'top' ? 0 : 1, `${name} ${where}: fade opacity`);
    await page.screenshot({ path: join(SHOTS, `${name}-long-${where}.png`) });
  }
  await page.setViewportSize({ width: NARROW, height: 800 });
  await page.waitForTimeout(400);
  await scrollTo('middle');
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(SHOTS, `${name}-narrow-middle.png`) });
  await panel.close();
}
process.exit(0);
