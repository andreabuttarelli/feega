import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { DARK, openPanel } from './harness.mts';
import { openPhone } from './phone-kit.mts';

const CHAT = process.env.CHAT === 'docked' || process.env.CHAT === 'floating';
const FLOATING = process.env.CHAT === 'floating';
if (CHAT) {
  process.env.LAYOUT_CHAT = '1';
}
const HOME = realpathSync(mkdtempSync(join(tmpdir(), 'chat-refs-home-')));
process.env.HOME = HOME;
process.env.FEEGA_TELEMETRY = '0';
process.env.DSF ??= '1';
process.env.DO_NOT_TRACK = '1';
const STUBS = fileURLToPath(new URL('./stubs', import.meta.url));
process.env.PATH = `${STUBS}:${process.env.PATH}`;

const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const SHOTS = process.env.SHOTS_DIR ?? join(tmpdir(), 'feega-chat-shots');
const PHONE = process.env.PHONE === '1';
const PART = process.env.PART ?? 'all';
const PROMPT_LOG = join(HOME, 'prompts.log');
const TURN_MS = 30_000;
const TAG = PHONE ? 'phone' : CHAT ? `chatlayout-${FLOATING ? 'float-' : ''}desktop` : 'desktop';
mkdirSync(SHOTS, { recursive: true });
process.on('unhandledRejection', (error) => (console.error(error), process.exit(1)));

const LONG = Array.from({ length: 14 }, (_, at) => `Line ${at + 1}: the pricing page needs a clearer headline <img src=x onerror=alert(${at})> and shorter copy.`).join('\n');
const CODE = ['import { onMount } from "svelte";', 'export const plan = { name: "Pro", price: 12 };', ...Array.from({ length: 10 }, (_, at) => `const row${at} = plan.price * ${at};`), 'export default plan;'].join('\n');
const REFS_REPLY = (second: string) => `Checked #12 and the branch \`feat/chat-refs\`. The fix is in ${second.slice(0, 10)} and \`release-2\` is untouched.\n\nNothing found for #1 or #333333, and \`site-wt\` holds the experiment. See #13 from the fork.\n\n# Heading with #12\n\n\`\`\`\n#12 feat/chat-refs\n\`\`\`\n`;

const fence = (lang: string, body: string) => `\`\`\`${lang}\n${body}\n\`\`\``;
const LONG_TS = Array.from({ length: 20 }, (_, at) => `export const step${at}: number = ${at} * 2;`).join('\n');
const CODE_REPLY = [
  'Here is the page.\n',
  fence('html', '<button class="cta" onclick="go()">Start free</button>\n<img src=x onerror=alert(1)>'),
  fence('css', '.cta {\n  color: #fff;\n  background: orange;\n}'),
  fence('ts', LONG_TS),
  fence('json', '{ "name": "site", "private": true }'),
  fence('sh', 'npm run build && echo "done"'),
  fence('rust', 'fn main() { println!("hi"); }'),
  'And that is all.\n'
].join('\n');

const prepare = (root: string) => {
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 'Ana', GIT_AUTHOR_EMAIL: 'ana@example.dev', GIT_COMMITTER_NAME: 'Ana', GIT_COMMITTER_EMAIL: 'ana@example.dev' } }).trim();
  git('init', '-q', '-b', 'main');
  writeFileSync(join(root, '.gitignore'), '.svelte-kit\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'Site');
  git('switch', '-q', '-c', 'feat/chat-refs');
  writeFileSync(join(root, 'refs.txt'), 'x\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'Add refs');
  const second = git('rev-parse', 'HEAD');
  git('switch', '-q', 'main');
  git('branch', 'release-2');
  git('worktree', 'add', '-q', '-b', 'wt-branch', join(mkdtempSync(join(tmpdir(), 'chat-refs-wt-')), 'site-wt'));
  const bare = `${root}-bare.git`;
  git('init', '-q', '--bare', bare);
  git('push', '-q', bare, 'feat/chat-refs:refs/pull/12/head', 'feat/chat-refs:refs/pull/13/head');
  git('remote', 'add', 'origin', 'https://github.com/acme/site.git');
  git('config', `url.${bare}.insteadOf`, 'https://github.com/acme/site.git');
  const item = (number: number, type: string, title: string, extra: object) => ({ type, number, title, state: 'OPEN', author: { login: 'ana' }, files: [{ path: 'refs.txt' }, { path: 'src/routes/+page.svelte' }], url: `https://github.com/acme/site/pull/${number}`, headRefName: 'feat/chat-refs', isCrossRepository: false, headRepositoryOwner: { login: 'acme' }, ...extra });
  const data = join(HOME, 'gh.json');
  writeFileSync(data, JSON.stringify({ items: { 12: item(12, 'PullRequest', 'Clearer pricing headline', {}), 13: item(13, 'PullRequest', 'Patch from a fork', { headRefName: 'patch-1', isCrossRepository: true, headRepositoryOwner: { login: 'mallory' }, author: { login: 'mallory' } }) } }));
  process.env.STUB_GH_DATA = data;
  const reply = join(HOME, 'reply.md');
  writeFileSync(reply, PART === '3' ? CODE_REPLY : REFS_REPLY(second));
  process.env.FAKE_REPLY_FILE = reply;
};

const ai = {
  env: () => ({ path: ['/bin'], home: '/none', exists: (p: string) => p === '/bin/opencode', appName: '', extensions: [] }),
  open: (_launch: unknown, deps: Parameters<typeof openAcpAgent>[1]) => openAcpAgent({ command: process.execPath, args: [FAKE, `log=${PROMPT_LOG}`] }, deps)
};

async function start(): Promise<{ page: Page; close: () => Promise<void>; shot: (name: string) => Promise<void>; reopen: () => Promise<void> }> {
  if (PHONE) {
    const phone = await openPhone(ai, prepare);
    const { page } = phone;
    await page.evaluate(`window.postMessage({ kind: 'agent-defs', agents: [{ slug: 'designer', name: 'Feego', role: 'Asks', provider: 'opencode', instructions: 'Help.' }] }, '*')`);
    await page.waitForTimeout(800);
    const open = async () => {
      await page.locator('[data-testid="phone-feego"]').tap();
      await page.locator('[data-testid="phone-feego-sheet"]').waitFor({ state: 'visible', timeout: 10_000 });
      await page.locator('[data-testid="phone-composer"][data-state="ready"]').waitFor({ timeout: TURN_MS });
      await page.waitForTimeout(500);
    };
    await open();
    return { page, close: () => phone.panel.close(), shot: async (name) => void (await page.waitForTimeout(400), await page.screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) })), reopen: async () => (await page.locator('[data-testid="feego-close"]').tap(), await page.waitForTimeout(600), await open()) };
  }
  const root = mkdtempSync(join(tmpdir(), 'chat-refs-site-'));
  const { cpSync, symlinkSync } = await import('node:fs');
  cpSync(SITE, root, { recursive: true });
  symlinkSync(fileURLToPath(new URL('../../node_modules', import.meta.url)), join(root, 'node_modules'));
  prepare(root);
  const panel = await openPanel(root, DARK, undefined, ai as never, { livePreviews: true });
  const { page } = panel;
  await page.setViewportSize({ width: 1100, height: 800 });
  await page.waitForTimeout(800);
  await page.evaluate(() => window.postMessage({ kind: 'agent-defs', agents: [{ slug: 'copy-editor', name: 'Copy Editor', role: 'Tightens the words', provider: 'opencode', instructions: 'Cut filler.' }] }, '*'));
  await panel.pickAt('h1');
  await page.waitForTimeout(600);
  if (CHAT) {
    await page.setViewportSize({ width: 1440, height: 900 });
    if (FLOATING) {
      await page.locator('[data-testid=chat-float-out]').click();
      await page.waitForTimeout(900);
    }
    await page.locator('[data-testid=ai-input]').waitFor({ timeout: 15_000 });
    const back = FLOATING ? '[data-testid=float-back]' : '[data-testid=chat-float-out]';
    const flip = async () => {
      await page.locator(back).first().click();
      await page.waitForTimeout(900);
      await page.locator(FLOATING ? '[data-testid=chat-float-out]' : '[data-testid=float-back]').first().click();
      await page.waitForTimeout(900);
    };
    return { page, close: () => panel.close(), shot: async (name) => void (await page.waitForTimeout(500), await page.screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) })), reopen: flip };
  }
  const open = async () => {
    await page.locator('[data-testid=rail-agent][data-slug=copy-editor]').click();
    await page.locator('[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: 15_000 });
  };
  await open();
  return { page, close: () => panel.close(), shot: async (name) => void (await page.waitForTimeout(300), await page.screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) })), reopen: async () => (await page.locator('[data-testid=rail-agent][data-slug=copy-editor]').click(), await page.waitForTimeout(500), await open()) };
}

const { page, close, shot, reopen } = await start();
const chunkRequests: string[] = [];
page.on('request', (request) => {
  if (/\/core-[0-9a-f]+\.js/.test(request.url())) {
    chunkRequests.push(request.url());
  }
});
const field = page.locator('[data-testid=ai-input]');

const paste = (text: string) =>
  page.evaluate((value) => {
    const area = document.querySelector('[data-testid=ai-input]') as HTMLTextAreaElement;
    area.focus();
    const transfer = new DataTransfer();
    transfer.setData('text/plain', value);
    const event = new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true });
    area.dispatchEvent(event);

    return event.defaultPrevented;
  }, text);

const send = async () => (PHONE ? page.locator('[data-testid=ai-send]').tap() : page.locator('[data-testid=ai-send]').click());
const press = (target: ReturnType<Page['locator']>) => (PHONE ? target.tap() : target.click());
const ready = () => page.locator(PHONE || CHAT ? '[data-testid="phone-composer"][data-state="ready"]' : '[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: TURN_MS });
const noSideways = async (name: string) => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `${name}: the page does not scroll sideways`);

if (PART === 'all' || PART === '1') {
  assert.equal(await paste('a short one'), false, 'a short paste goes to the field as before');
  assert.equal(await paste(LONG), true, 'a long paste is taken');
  assert.equal(await field.inputValue(), '', 'a long paste leaves the field empty');
  assert.equal(await page.locator('[data-testid=ai-pasted-chip]').count(), 1);
  const chipText = await page.locator('[data-testid=ai-pasted-chip]').innerText();
  assert.ok(chipText.includes('14 lines') && chipText.includes('Line 1'), `the chip shows first line and count: ${chipText}`);
  assert.equal(await page.locator('.composer img[src*="x"]').count(), 0, 'no markup from the paste');
  await shot('1-chip');
  await paste(CODE);
  assert.equal(await page.locator('[data-testid=ai-pasted-chip]').count(), 2, 'several are possible');
  assert.ok((await page.locator('[data-testid=ai-pasted-chip]').nth(1).innerText()).includes('code'), 'code is called code');
  await shot('2-two-chips');
  for (const width of [1440, 1100, 900]) {
    if (!PHONE) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(500);
    }
    const inside = await page.evaluate(() => {
      const row = document.querySelector('[data-testid=ai-pasted]') as HTMLElement;
      const box = row.parentElement!.getBoundingClientRect();

      return [...row.querySelectorAll('[data-testid=ai-pasted-chip]')].map((chip) => Math.round((box.right - chip.getBoundingClientRect().right) * 10) / 10);
    });
    assert.ok(inside.every((gap) => gap >= 0), `chips stay inside the message box at ${width}: gaps ${inside}`);
    const visible = await page.evaluate(() => {
      const clip = (document.querySelector('.chat-column') ?? document.querySelector('[data-testid=ai-panel]')!).getBoundingClientRect();
      const reach = (node: Element) => Math.round((clip.right - node.getBoundingClientRect().right) * 10) / 10;

      return [...document.querySelectorAll('[data-testid=ai-pasted-chip]')].flatMap((chip) => [reach(chip), reach(chip.querySelector('button')!), reach(chip.querySelector('.paste-meta')!), window.innerWidth - chip.getBoundingClientRect().right]);
    });
    assert.ok(visible.every((gap) => gap >= 0), `chips, line count and X stay inside the chat at ${width}: gaps ${visible}`);
  }
  if (!PHONE) {
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  await press(page.locator('[data-testid=ai-pasted-chip]').first());
  await page.locator('[data-testid=pasted-dialog]').waitFor();
  await page.locator('[data-testid=pasted-text]').fill(`${LONG}\nEdited tail`);
  await shot('3-edit-dialog');
  await press(page.locator('[data-testid=pasted-done]'));
  await press(page.locator('[data-testid=ai-pasted-chip] button').nth(1));
  assert.equal(await page.locator('[data-testid=ai-pasted-chip]').count(), 1, 'X removes it');
  await shot('4-removed-undo');
  await press(page.locator('[data-testid=ai-pasted-undo]'));
  assert.equal(await page.locator('[data-testid=ai-pasted-chip]').count(), 2, 'undo restores it');
  await reopen();
  assert.equal(await page.locator('[data-testid=ai-pasted-chip]').count(), 2, 'reopening keeps the unsent attachments');
  await press(page.locator('[data-testid=ai-pasted-chip] button').nth(1));
  await field.fill('please tighten this copy');
  await shot('5-before-send');
  await send();
  await page.locator('[data-testid=ai-sent-pasted]').waitFor({ timeout: TURN_MS });
  await page.locator('.reply .agent').first().waitFor({ timeout: TURN_MS });
  await ready();
  await page.waitForFunction(() => true);
  for (let tries = 0; tries < 50 && !existsSync(PROMPT_LOG); tries++) {
    await page.waitForTimeout(200);
  }
  const received = readFileSync(PROMPT_LOG, 'utf8');
  assert.ok(received.includes('<<<pasted-text lines=15 kind=text>>>') && received.includes('Edited tail') && received.includes('<<<end-pasted-text>>>'), 'the agent got the full text between markers');
  assert.equal(await page.locator('.user img[src="x"]').count(), 0, 'no markup from the paste in the sent message');
  await shot('6-sent');
  await press(page.locator('[data-testid=ai-sent-pasted]').first());
  await page.locator('[data-testid=pasted-read]').waitFor();
  assert.ok((await page.locator('[data-testid=pasted-read]').innerText()).includes('Edited tail'), 'the sent attachment opens to read');
  await shot('7-sent-open');
  await press(page.locator('[data-testid=pasted-done]'));
  await paste('x'.repeat(100_001));
  assert.ok((await page.locator('[data-testid=ai-pasted-limit]').innerText()).includes('100,000'), 'the limit is said');
  await shot('8-limit');
  await noSideways('part 1');
}

if (PART === 'all' || PART === '2') {
  await field.fill('look at #12 and `feat/chat-refs`, #1, #333333 and site-wt\nstream 8');
  await send();
  await page.locator('.reply .agent .ref-chip').first().waitFor({ timeout: TURN_MS });
  await ready();
  await page.waitForTimeout(800);
  const chips = await page.locator('.reply .agent .ref-chip').evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.ref));
  assert.ok(chips.includes('#12') && chips.includes('feat/chat-refs') && chips.includes('release-2') && chips.includes('site-wt') && chips.includes('#13'), `chips in the reply: ${chips}`);
  assert.ok(!chips.includes('#1') && !chips.includes('#333333'), 'what does not exist stays text');
  assert.equal(await page.locator('.reply .agent h3 .ref-chip, .reply .agent pre .ref-chip').count(), 0, 'headings and code blocks stay text');
  assert.ok((await page.locator('.user .ref-chip').count()) >= 2, 'the person message has chips too');
  await shot('9-chips');
  await press(page.locator('.reply .agent .ref-chip[data-ref="#12"]'));
  await page.locator('[data-testid=ref-title]').waitFor();
  assert.equal(await page.locator('[data-testid=ref-title]').innerText(), 'Clearer pricing headline');
  await shot('10-card');
  await page.keyboard.press('Escape');
  await press(page.locator('.reply .agent .ref-chip[data-ref="#13"]'));
  await page.locator('[data-testid=ref-title]').waitFor();
  await press(page.locator('[data-testid=ref-see]'));
  await page.locator('[data-testid=ref-confirm]').waitFor();
  await shot('11-fork-confirm');
  await press(page.locator('[data-testid=ref-cancel]'));
  await page.keyboard.press('Escape');
  await press(page.locator('.reply .agent .ref-chip[data-ref="#12"]'));
  await page.locator('[data-testid=ref-see]').waitFor();
  await press(page.locator('[data-testid=ref-see]'));
  if (CHAT) {
    await page.locator('[data-testid=tab][aria-selected=true]:has-text("compare")').waitFor({ timeout: 10_000 });
    await page.waitForFunction(() => document.querySelectorAll('.compare iframe').length === 2 && document.querySelectorAll('[data-testid=compare-wait]').length === 0, undefined, { timeout: 40_000 }).catch(async (error) => {
      await shot('12-compare-never-ready');
      throw error;
    });
    for (const side of [0, 1]) {
      await page.frameLocator('.compare iframe').nth(side).locator('h1').waitFor({ timeout: 90_000 }).catch(async (error) => {
        await shot('12-compare-blank');
        throw error;
      });
    }
    await page.waitForTimeout(800);
    const layout = await page.evaluate(() => {
      const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      const column = rect('.chat-column');
      const stage = rect('[data-testid=chat-stage]');
      const compare = rect('.compare');
      const bar = rect('[data-testid=tab-bar]');

      return { column: [column.left, column.right, column.top, column.bottom], stage: [stage.left, stage.top, stage.right, stage.bottom], compare: [compare.left, compare.top, compare.right, compare.bottom], barBottom: bar.bottom, input: document.querySelector('[data-testid=ai-input]')!.getBoundingClientRect().width };
    });
    assert.ok(layout.compare[0] >= layout.stage[0] - 1 && layout.compare[1] >= layout.stage[1] - 1 && layout.compare[2] <= layout.stage[2] + 1 && layout.compare[3] <= layout.stage[3] + 1, `Compare stays inside the work area: ${JSON.stringify(layout)}`);
    assert.ok(layout.compare[1] >= layout.barBottom - 1, `Compare stays under the tabs: ${JSON.stringify(layout)}`);
    assert.ok(layout.input > 100, 'the chat stays usable');
    assert.equal(await page.locator('[data-testid=ai-input]').isVisible(), true);
  } else {
    await page.waitForTimeout(2500);
  }
  await shot('12-see-in-feega');
  if (CHAT) {
    await page.locator('[data-testid=tab]:has-text("compare")').hover();
    await page.locator('[data-testid=tab]:has-text("compare") [data-testid=tab-close]').click();
    await page.waitForTimeout(600);
    assert.equal(await page.locator('.compare').count(), 0, 'closing the tab closes Compare');
    assert.equal(await page.locator('[data-testid=tab]:has-text("compare")').count(), 0, 'the tab is gone');
    await shot('12b-compare-closed');
  }
  await noSideways('part 2');
}

if (PART === '3') {
  assert.equal(chunkRequests.length, 0, 'the highlighter is not loaded before a code block shows');
  await field.fill('what about\n```js\nconst a = 1;\nconsole.log("<b>x</b>");\n```\nthanks\nstream 6');
  await send();
  await page.locator('.reply .agent .code[data-lang=ts]').waitFor({ timeout: TURN_MS });
  await ready();
  await page.waitForTimeout(600);
  assert.ok(chunkRequests.length >= 1, 'the highlighter loads on the first code block');
  const agent = page.locator('.reply .agent');
  assert.equal(await agent.locator('.code[data-lang]').count(), 6, 'every fence keeps its language');
  for (const lang of ['html', 'css', 'ts', 'json', 'sh']) {
    assert.ok((await agent.locator(`.code[data-lang=${lang}] .hljs-keyword, .code[data-lang=${lang}] [class^=hljs-]`).count()) > 0, `${lang} is coloured`);
  }
  assert.equal(await agent.locator('.code[data-lang=rust] [class^=hljs-]').count(), 0, 'an unknown language stays plain');
  assert.equal(await agent.locator('.code[data-lang=html] img').count(), 0, 'no markup from the code');
  assert.equal(await agent.locator('.code[data-lang=ts]').getAttribute('data-folded'), '', 'twenty lines fold');
  assert.equal(await agent.locator('.code[data-lang=css][data-folded]').count(), 0, 'a short block does not fold');
  assert.ok(((await agent.locator('.code[data-lang=ts] .lang').innerText()) ?? '') === 'ts', 'the language name shows');
  assert.ok((await page.locator('.user .code[data-lang=js] [class^=hljs-]').count()) > 0, 'the person message is coloured too');
  assert.equal(await page.locator('.user b').count(), 0, 'no markup from the person code');
  if (process.env.DEBUG_BOXES) {
    console.log(JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.reply .agent > *')].slice(0, 4).map((el) => `${el.tagName}.${el.className} ${JSON.stringify(el.getBoundingClientRect().toJSON())} bg=${getComputedStyle(el).backgroundColor} mb=${getComputedStyle(el).marginBottom} pad=${getComputedStyle(el).padding}`))));
  }
  await agent.locator('.code[data-lang=ts]').scrollIntoViewIfNeeded();
  await shot('13-code');
  await press(agent.locator('.code[data-lang=ts] [data-fold]'));
  assert.equal(await agent.locator('.code[data-lang=ts][data-folded]').count(), 0, 'Show all opens it');
  await shot('14-code-open');
  await page.locator('[data-testid=ai-thread]').evaluate((el) => (el.scrollTop = 0));
  await shot('15-code-user');
  await noSideways('part 3');
}

if (PART === 'debug') {
  await paste(LONG);
  await press(page.locator('[data-testid=ai-pasted-chip]').first());
  await page.locator('[data-testid=pasted-dialog]').waitFor();
  console.log(JSON.stringify(await page.evaluate(() => {
    const box = document.querySelector('[data-testid=pasted-dialog]') as HTMLElement;
    const kids = [...box.children].map((el) => `${el.tagName} ${Math.round(el.getBoundingClientRect().width)} sw=${(el as HTMLElement).scrollWidth}`);
    const area = box.querySelector('textarea') as HTMLElement;
    area.style.width = '100px';
    const narrow = Math.round(box.getBoundingClientRect().width);
    area.style.width = '';
    (box.parentElement as HTMLElement).style.gridTemplateColumns = 'minmax(0, 1fr)';
    const forced = Math.round(box.getBoundingClientRect().width);
    return { kids, narrow, forced };
  })));
}

await close();
process.exit(0);
