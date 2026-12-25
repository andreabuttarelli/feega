import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';

const FIXTURE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const GH_STUBS = fileURLToPath(new URL('./stubs', import.meta.url));
const TURN_MS = 45_000;

const LONG = Array.from({ length: 15 }, (_, at) => `Line ${at + 1}: the pricing page needs a clearer headline and shorter copy.`).join('\n');
const REPLY = 'Checked #12 and the branch `feat/chat-refs`.\n\n```ts\nexport const plan = { name: "Pro", price: 12 };\nconst total = plan.price * 3;\n```\n\nDone.\n';

export type Fixture = { project: string; home: string; stubs: string; env: Record<string, string> };

export function fixture(): Fixture {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'surface-')));
  const project = join(base, 'site');
  const home = join(base, 'home');
  const stubs = join(base, 'stubs');
  mkdirSync(home);
  mkdirSync(stubs);
  cpSync(FIXTURE, project, { recursive: true });
  symlinkSync(fileURLToPath(new URL('../../node_modules', import.meta.url)), join(project, 'node_modules'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: project, encoding: 'utf8', env: { ...process.env, HOME: home, GIT_AUTHOR_NAME: 'Ana', GIT_AUTHOR_EMAIL: 'ana@example.dev', GIT_COMMITTER_NAME: 'Ana', GIT_COMMITTER_EMAIL: 'ana@example.dev' } }).trim();
  git('init', '-q', '-b', 'main');
  writeFileSync(join(project, '.gitignore'), '.svelte-kit\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'Site');
  git('switch', '-q', '-c', 'feat/chat-refs');
  writeFileSync(join(project, 'refs.txt'), 'x\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'Add refs');
  git('switch', '-q', 'main');
  const bare = `${project}-bare.git`;
  git('init', '-q', '--bare', bare);
  git('push', '-q', bare, 'feat/chat-refs:refs/pull/12/head');
  git('remote', 'add', 'origin', 'https://github.com/acme/site.git');
  git('config', `url.${bare}.insteadOf`, 'https://github.com/acme/site.git');
  const item = { type: 'PullRequest', number: 12, title: 'Clearer pricing headline', state: 'OPEN', author: { login: 'ana' }, files: [{ path: 'refs.txt' }], url: 'https://github.com/acme/site/pull/12', headRefName: 'feat/chat-refs', isCrossRepository: false, headRepositoryOwner: { login: 'acme' } };
  const data = join(base, 'gh.json');
  writeFileSync(data, JSON.stringify({ items: { 12: item } }));
  const reply = join(base, 'reply.md');
  writeFileSync(reply, REPLY);
  const opencode = join(stubs, 'opencode');
  writeFileSync(opencode, `#!/bin/sh\nexec "${process.execPath}" "${FAKE}" "$@"\n`);
  chmodSync(opencode, 0o755);

  return { project, home, stubs, env: { HOME: home, FEEGA_HOME: join(home, 'feega'), FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', STUB_GH_DATA: data, FAKE_REPLY_FILE: reply, PATH: `${stubs}:${GH_STUBS}:/usr/bin:/bin:/usr/sbin:/sbin:${dirname(process.execPath)}` } };
}

export type Row = { step: string; ok: boolean; note: string };

export async function exercise(page: Page, shot: (name: string) => Promise<void>): Promise<Row[]> {
  const rows: Row[] = [];
  const step = async (name: string, run: () => Promise<string | void>) => {
    try {
      rows.push({ step: name, ok: true, note: (await run()) ?? '' });
    } catch (error) {
      rows.push({ step: name, ok: false, note: String((error as Error).message).split('\n')[0] });
      await shot(`fail-${name.replace(/\W+/g, '-')}`).catch(() => undefined);
    }
  };
  const chips = page.locator('[data-testid=ai-pasted-chip]');
  const field = page.locator('[data-testid=ai-input]');
  await field.waitFor({ timeout: 60_000 });

  await step('paste-15-lines', async () => {
    const taken = await page.evaluate((text) => {
      const area = document.querySelector('[data-testid=ai-input]') as HTMLTextAreaElement;
      area.focus();
      const transfer = new DataTransfer();
      transfer.setData('text/plain', text);
      const event = new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true });
      area.dispatchEvent(event);

      return event.defaultPrevented;
    }, LONG);
    assert.equal(taken, true);
    assert.equal(await chips.count(), 1);
    assert.equal(await field.inputValue(), '');
    const inside = await page.evaluate(() => {
      const chip = document.querySelector('[data-testid=ai-pasted-chip]')!;
      const column = (document.querySelector('.chat-column') ?? document.querySelector('[data-testid=ai-panel]')!).getBoundingClientRect();
      const x = chip.querySelector('button')!.getBoundingClientRect();

      return column.right - x.right;
    });
    assert.ok(inside >= 0, `X inside the chat: ${inside}`);
    await shot('1-paste');
    return await chips.first().innerText();
  });
  await step('remove', async () => {
    await chips.first().locator('button').click();
    assert.equal(await chips.count(), 0);
    await shot('2-removed');
  });
  await step('undo', async () => {
    await page.locator('[data-testid=ai-pasted-undo]').click();
    assert.equal(await chips.count(), 1);
  });
  await step('send-with-paste', async () => {
    await field.fill('look at the pasted text');
    await page.locator('[data-testid=ai-send]').click();
    await page.getByText('Hello', { exact: true }).waitFor({ timeout: TURN_MS });
    assert.equal(await chips.count(), 0);
    await shot('2b-sent-with-paste');
  });
  await step('send-and-reply', async () => {
    await field.fill('look at #12 and `feat/chat-refs`\nstream 6');
    await page.locator('[data-testid=ai-send]').click();
    await page.locator('.reply .agent .ref-chip').first().waitFor({ timeout: TURN_MS });
    await page.locator('.reply .agent .code').first().waitFor({ timeout: TURN_MS });
    await page.waitForTimeout(1500);
  });
  await step('reference-card', async () => {
    await page.locator('.reply .agent .ref-chip[data-ref="#12"]').click();
    await page.locator('[data-testid=ref-title]').waitFor({ timeout: 15_000 });
    const title = await page.locator('[data-testid=ref-title]').innerText();
    assert.equal(title, 'Clearer pricing headline');
    await shot('3-card');
    await page.keyboard.press('Escape');
    return title;
  });
  await step('coloured-code', async () => {
    await page.waitForFunction(() => document.querySelectorAll('.reply .agent .code [class^=hljs-]').length > 0, undefined, { timeout: 15_000 });
    await shot('4-code');
    return String(await page.locator('.reply .agent .code [class^=hljs-]').count()) + ' tokens';
  });
  await step('copy', async () => {
    await page.evaluate("window.copied = []; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => window.copied.push(text) } });");
    await page.locator('.reply .agent .code [data-copy]').first().click();
    const copied = await page.evaluate<string[]>('window.copied');
    assert.equal(copied.length, 1);
    assert.match(copied[0], /^export const plan = /);
    assert.equal((await page.locator('.reply .agent .code [data-copy]').first().innerText()).trim(), 'Copied');
    await shot('5-copied');
  });

  await step('see-in-feega', async () => {
    await page.locator('.reply .agent .ref-chip[data-ref="#12"]').click();
    await page.locator('[data-testid=ref-title]').waitFor({ timeout: 15_000 });
    await page.locator('[data-testid=ref-see]').click();
    const tab = page.locator('[data-testid=tab]:has-text("compare")');
    await tab.waitFor({ timeout: 30_000 });
    await page.locator('.compare').first().waitFor({ timeout: 30_000 });
    await page.waitForTimeout(1500);
    const apart = await page.evaluate(`(() => {
      const box = (selector) => document.querySelector(selector).getBoundingClientRect();
      const panes = box('.compare .panes');
      const review = box('[data-testid=compare-review]');
      const compare = box('.compare');
      const across = review.left >= panes.right - 1 || review.top >= panes.bottom - 1;

      return { across, panes: panes.width, inside: review.right <= compare.right + 1 && review.left >= compare.left - 1 };
    })()`);
    assert.ok((apart as { across: boolean }).across, `files list overlaps the previews: ${JSON.stringify(apart)}`);
    assert.ok((apart as { inside: boolean }).inside, `files list leaves the work area: ${JSON.stringify(apart)}`);
    assert.ok((apart as { panes: number }).panes >= 200, `previews squeezed: ${JSON.stringify(apart)}`);
    await shot('6-see-in-feega');
  });

  return rows;
}

export const report = (surface: string, rows: Row[]) => {
  console.log(`\n== ${surface}`);
  rows.forEach((row) => console.log(`${row.ok ? 'PASS' : 'FAIL'} ${row.step} ${row.note}`));
};
