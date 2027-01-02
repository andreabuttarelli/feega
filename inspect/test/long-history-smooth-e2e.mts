import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, symlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Locator } from 'playwright';

process.env.LAYOUT_CHAT = '1';
process.env.FEEGA_HOME = mkdtempSync(join(tmpdir(), 'history-home-'));
const TURNS = 300;
const FRAME_MS = 1000 / 120;
const JUMP_PX = 2;
const ONE = 'The **pricing page** has three plans and one problem. The header sits at `24px` while the cards use `32px`, and that shifts the whole column.\n\n```css\n.plan {\n  padding: 32px;\n  gap: 16px;\n}\n```\n\n| Plan | Price |\n| --- | --- |\n| Free | 0 |\n| Pro | 12 |\n\n- I will align both to the 32px scale.\n- Then I check the page on a phone.\n\n';
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const root = mkdtempSync(join(tmpdir(), 'history-app-'));
cpSync(fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url)), root, { recursive: true });
symlinkSync(fileURLToPath(new URL('../../node_modules', import.meta.url)), join(root, 'node_modules'));
const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
git('init', '-q', '-b', 'main');
git('add', 'src', 'package.json');
git('-c', 'user.name=Shots', '-c', 'user.email=shots@example.com', 'commit', '-q', '-m', 'Site');

const { openPanel, DARK } = await import('./harness.mts');
const { openAcpAgent } = await import('../src/host/ai/acp-session.ts');
const { page } = await openPanel(root, DARK, undefined, {
  env: () => ({ path: ['/bin'], home: '/none', exists: (path) => path === '/bin/opencode', appName: '', extensions: [] }),
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps)
});
page.setDefaultTimeout(10_000);
await page.setViewportSize({ width: 1800, height: 1000 });
await page.waitForTimeout(4000);

const items = Array.from({ length: TURNS }, (_, at) => [
  { kind: 'user', text: `Question ${at}: can you check the pricing page?`, context: null },
  { kind: 'agent', text: ONE.repeat(4) }
]).flat();
await page.evaluate(() => {
  const heard: Record<string, unknown>[] = ((window as any).heardAi = []);
  window.addEventListener('message', (event) => event.data && Array.isArray(event.data.items) && heard.push({ ...event.data, items: event.data.items.length }));
});
const fill = async (box: Locator) => {
  await box.getByTestId('ai-input').fill('echo hello');
  await box.getByTestId('ai-input').press('Enter');
  await page.waitForTimeout(1500);
  const last = await page.evaluate(() => (window as any).heardAi.findLast((one: any) => one.chat && one.kind === 'ai-chat') ?? (window as any).heardAi.at(-1));
  await page.evaluate(([message, list]) => window.postMessage({ ...(message as object), items: list }, '*'), [last, items] as const);
  await page.waitForTimeout(700);
};
const main = page.getByTestId('chat-column');
await fill(main);
await page.getByTestId('rail-toggle').click();
await page.getByTestId('rail-new-chat').click();
await page.waitForTimeout(700);
const chat = page.getByTestId('chat-panel').first();
await fill(chat);

const work = (list: number[]) => {
  const sorted = [...list].sort((a, b) => a - b);

  return { median: sorted[sorted.length >> 1], worst: sorted.at(-1)! };
};

const rail = () =>
  page.evaluate(async () => {
    (document.querySelector('[data-testid=rail-toggle]') as HTMLElement).click();
    await new Promise((done) => setTimeout(done));
    void document.body.offsetWidth;
    const moving = document.getAnimations().filter((one) => one instanceof CSSTransition);
    moving.forEach((one) => one.pause());
    const out: number[] = [];

    for (let at = 8; at < 180; at += 8) {
      const begun = performance.now();
      moving.forEach((one) => (one.currentTime = at));
      void document.body.offsetWidth;
      out.push(performance.now() - begun);
      await new Promise(requestAnimationFrame);
    }

    moving.forEach((one) => one.finish());

    return out;
  });

const drag = (wanted: string) =>
  page.evaluate(async (selector) => {
    const grip = document.querySelector(selector) as HTMLElement;
    const box = grip.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    grip.setPointerCapture = () => undefined;
    const send = (type: string, dx: number) => grip.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: 1, pointerId: 1, clientX: x + dx, clientY: y }));
    const out: number[] = [];
    send('pointerdown', 0);

    for (let at = 1; at <= 20; at += 1) {
      const begun = performance.now();
      send('pointermove', at * 3);
      await Promise.resolve();
      void document.body.offsetWidth;
      out.push(performance.now() - begun);
      await new Promise(requestAnimationFrame);
    }

    send('pointerup', 60);

    return out;
  }, wanted);

const costs: Record<string, { median: number; worst: number }> = {};
costs.close = work(await rail());
await page.waitForTimeout(300);
costs.open = work(await rail());
await page.waitForTimeout(300);
costs.panel = work(await drag('.panel-divider'));
await page.waitForTimeout(300);
costs.chat = work(await drag('.chat-divider'));
await page.waitForTimeout(300);

const thread = main.getByTestId('ai-thread');
const rows = () => main.locator('.agent').count();
const atRest = await rows();
console.log('ms of work per frame', JSON.stringify(costs), 'replies drawn', atRest, 'of', TURNS);

const jumps: number[] = [];
let steps = 0;

while ((await rows()) < TURNS && steps < 60) {
  steps += 1;
  const jump = await thread.evaluate(async (box) => {
    const wait = () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 30)));
    box.scrollTop = Math.min(box.scrollTop, 900);
    const seen = [...box.querySelectorAll('.agent')].find((el) => el.getBoundingClientRect().bottom > box.getBoundingClientRect().top)!;
    const before = seen.getBoundingClientRect().top;
    await wait();

    return Math.abs(seen.getBoundingClientRect().top - before);
  });
  jumps.push(Math.round(jump));
}

const whole = await rows();
await thread.evaluate((box) => (box.scrollTop = 0));
await page.waitForTimeout(200);
const first = await main.getByText('Question 0:').isVisible();
await thread.evaluate((box) => (box.scrollTop = box.scrollHeight));
await page.waitForTimeout(400);
const back = await rows();
const end = await thread.evaluate((box) => box.scrollHeight - box.scrollTop - box.clientHeight);
process.env.SHOTS_DIR && (await page.screenshot({ path: join(process.env.SHOTS_DIR, 'long-history.png') }));
console.log('steps back', steps, 'largest jump', Math.max(0, ...jumps), 'whole', whole, 'first message', first, 'after return', back, 'px from end', end);

assert.ok(whole >= TURNS, 'scrolling back reaches every reply');
assert.ok(first, 'the first message is there');
assert.ok(Math.max(0, ...jumps) <= JUMP_PX, 'the text stays where it was while earlier messages load');
assert.ok(back <= atRest * 2, 'back at the end, only the recent part is drawn');
assert.ok(end <= JUMP_PX, 'the chat is at its end');
Object.entries(costs).forEach(([name, cost]) => assert.ok(cost.median < FRAME_MS, `${name} costs ${cost.median} ms per frame`));
console.log('ok a long chat stays light');
process.exit(0);
