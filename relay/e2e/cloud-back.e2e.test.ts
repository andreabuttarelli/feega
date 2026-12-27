process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

import { type ChildProcess, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer as createHttp, type Server } from 'node:http';
import { connect, createServer as createTcp, type AddressInfo, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, webkit, type Browser, type Page } from 'playwright';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { newSid } from '../../packages/share-protocol/src/sid';
import { Audience, signToken } from '../../packages/share-protocol/src/token';
import { CLOSE_PATH } from '../../packages/share-protocol/src/visitor';
import { SOCKET_PATH, ToHost } from '../../inspect/src/messages';
import { CloudAct } from '../../inspect/src/cloud-work';
import { HOUR_S, LOOPBACK, SECRET, bootRelay, cookieOf, freePort, listening, nowS, openVisitor, sleep, token, type Relay } from './rig';

const CLI = join(__dirname, '../../npx/dist/cli.cjs');
const CLASSIC_LAYOUT = '--layout=classic';
const SHOTS = process.env.SHOTS_DIR;
const PAGE = (title: string) => `<!doctype html>\n<html>\n  <head><title>${title}</title></head>\n  <body>\n    <h1 style="color: #111111">${title}</h1>\n    <p>Text</p>\n  </body>\n</html>\n`;
const CREDENTIAL = 'fmc_test';
const PROJECT = 'proj-1';
const TICKET_S = 60;
const LONG_MS = 60_000;
const ADA = { sub: 'ada-1', name: 'Ada', role: 'editor' as const };

const SIZES = {
  desktop: { width: 1440, height: 900 },
  phone: { width: 390, height: 844 }
};

type Size = keyof typeof SIZES;

function wire(target: () => number) {
  const open = new Set<Socket>();
  let up = true;
  const server = createTcp((from) => {
    if (!up) {
      from.destroy();
      return;
    }

    const to = connect(target(), LOOPBACK);
    [from, to].forEach((socket) => (open.add(socket), socket.on('error', () => socket.destroy()), socket.on('close', () => (open.delete(socket), from.destroy(), to.destroy()))));
    from.pipe(to).pipe(from);
  });

  return { server, cut: () => ((up = false), open.forEach((socket) => socket.destroy())), mend: () => (up = true) };
}

describe('coming back to a Cloud project, with the built feega, the local relay and a real browser', () => {
  let relay: Relay;
  let web: Server;
  let webPort: number;
  let line: ReturnType<typeof wire>;
  let linePort: number;
  let project: string;
  let sid: string;
  let browser: Browser | null = null;
  const hosts: ChildProcess[] = [];
  const acts: { act: string; bearer: string }[] = [];
  let bar: unknown = null;
  let layout: string[] = [];

  const origin = (of = sid) => `http://${of}.localhost:${linePort}`;

  const enter = async (of: string) => `${origin(of)}/__feega/auth?${new URLSearchParams({ token: await signToken({ sid: of, role: ADA.role, sub: ADA.sub, org: 'org-1', exp: nowS() + TICKET_S, sx: nowS() + HOUR_S, name: ADA.name, aud: Audience.Auth }, SECRET), next: '/' })}`;

  async function startHost(): Promise<string> {
    const fresh = newSid();
    const home = mkdtempSync(join(tmpdir(), 'feega-home-'));
    const credential = join(home, 'credential');
    writeFileSync(credential, JSON.stringify({ token: CREDENTIAL, expires_at: nowS() + HOUR_S }));
    const log: string[] = [];
    const child = spawn(process.execPath, [CLI, '--no-open', ...layout, project], {
      cwd: project,
      env: { ...process.env, HOME: home, FEEGA_SHARE_SID: fresh, FEEGA_SHARE_HOST_TOKEN: await token(fresh, 'host', 'host-1', 'Feega Cloud'), FEEGA_SHARE_URL: origin(fresh), FEEGA_SHARE_EXPIRES_AT: new Date(Date.now() + HOUR_S * 1000).toISOString(), FEEGA_CLOUD_PROJECT: PROJECT, FEEGA_MACHINE_CREDENTIAL: credential, FEEGA_RELAY_URL: `ws://${LOOPBACK}:${relay.port}/host`, FEEGA_WEB_URL: `http://${LOOPBACK}:${webPort}` },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    hosts.push(child);
    [child.stdout, child.stderr].forEach((out) => out?.on('data', (chunk) => log.push(String(chunk))));
    const deadline = Date.now() + LONG_MS;
    while (!log.join('').includes('share') && Date.now() < deadline) {
      await sleep(200);
    }

    return fresh;
  }

  const host = () => hosts.at(-1)!;

  async function sleepMachine() {
    const bearer = await token(sid, 'host', 'host-1', 'Feega Cloud');
    await fetch(`http://${LOOPBACK}:${relay.port}${CLOSE_PATH}`, { method: 'POST', headers: { authorization: `Bearer ${bearer}` } });
    host().kill('SIGKILL');
    sid = '';
  }

  async function opened(size: Size): Promise<Page> {
    browser = await (size === 'phone' ? webkit : chromium).launch();
    const page = await browser.newPage({ viewport: SIZES[size], hasTouch: size === 'phone' });
    await page.goto(await enter(sid));
    await page.getByRole('button', { name: /not now/i }).click({ timeout: 6000 }).catch(() => undefined);
    await page.frameLocator('iframe').first().locator('h1').waitFor({ timeout: LONG_MS }).catch(async (error) => (await shot(page, `failed-${size}`), Promise.reject(error)));

    return page;
  }

  const seen = (page: Page, hidden: boolean) =>
    page.evaluate((now) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => now });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);

  const shot = async (page: Page, name: string) => SHOTS && (mkdirSync(SHOTS, { recursive: true }), await page.screenshot({ path: join(SHOTS, `${name}.png`) }));

  const cutOff = (page: Page) => page.getByTestId('cut-off');

  beforeAll(async () => {
    expect(existsSync(CLI), 'build npx first').toBe(true);
    linePort = await freePort();
    line = wire(() => relay.port);
    web = createHttp((req, res) => {
      const url = new URL(req.url ?? '/', 'http://x');
      if (url.pathname === '/api/v1/me/work') {
        let text = '';
        req.on('data', (chunk) => (text += chunk));
        req.on('end', () => {
          const { act } = JSON.parse(text);
          acts.push({ act, bearer: String(req.headers.authorization) });
          const done = act === CloudAct.Save ? { ok: true, branch: 'feega/shop' } : act === CloudAct.Pull ? { ok: true, branch: 'feega/shop', pullUrl: 'https://github.com/acme/shop/pull/7' } : null;
          res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ project: PROJECT, bar, saved: null, done }));
        });
        return;
      }
      if (url.pathname.startsWith('/api/')) {
        res.writeHead(404, { 'content-type': 'application/json' }).end('{}');
        return;
      }
      if (url.pathname.startsWith('/s/')) {
        const asked = url.pathname.slice('/s/'.length);
        void (asked === sid ? enter(sid) : Promise.resolve(`/app/sandbox/${PROJECT}`)).then((location) => res.writeHead(303, { location }).end());
        return;
      }
      res.writeHead(200, { 'content-type': 'text/html' }).end(sid === '' ? '<p>Opening</p><script>setTimeout(() => location.reload(), 300)</script>' : `<script>location.replace('/s/${sid}' + location.hash)</script>`);
    });
    webPort = await listening(web);
    relay = await bootRelay([`VISITOR_BASE:localhost:${linePort}`, `WEB_ORIGIN:http://${LOOPBACK}:${webPort}`]);
    await new Promise<void>((resolve) => line.server.listen(linePort, LOOPBACK, () => resolve()));
    project = mkdtempSync(join(tmpdir(), 'feega-back-'));
  }, 120_000);

  beforeEach(async () => {
    writeFileSync(join(project, 'index.html'), PAGE('Home'));
    writeFileSync(join(project, 'about.html'), PAGE('About'));
    bar = null;
    layout = [];
    acts.length = 0;
    line.mend();
    sid = await startHost();
  }, 90_000);

  afterEach(async ({ task }) => {
    const page = browser?.contexts()[0]?.pages()[0];
    page && task.result?.state === 'fail' && (await shot(page, `failed-${task.name.replace(/\W+/g, '-').slice(0, 40)}`));
    await browser?.close();
    browser = null;
    hosts.splice(0).forEach((child) => child.kill('SIGKILL'));
  });

  afterAll(() => {
    relay?.stop();
    web?.close();
    line?.server.close();
  });

  async function goTo(page: Page, size: Size, path: string) {
    if (size === 'phone') {
      await page.getByTestId('phone-tab-more').tap();
      await page.getByLabel('page path').fill(path);
      await page.getByLabel('page path').press('Enter');
      await page.getByRole('button', { name: 'Close' }).first().tap().catch(() => undefined);
    } else {
      await sleep(5000);
      await page.getByTestId('address-path').click().catch(() => undefined);
      await page.getByTestId('address').fill(path);
      await page.getByTestId('address').press('Enter');
    }
    await expect.poll(() => page.frameLocator('iframe').first().locator('h1').innerText(), { timeout: 20_000 }).toBe('About');
  }

  it.each(['phone', 'desktop'] as const)('%s: locked past the stop, then back: opens again by itself on the same page', async (size) => {
    await sleepMachine();
    layout = [CLASSIC_LAYOUT];
    sid = await startHost();
    const page = await opened(size);
    await goTo(page, size, '/about.html');
    await seen(page, true);
    line.cut();
    await sleepMachine();
    sid = await startHost();
    line.mend();

    await seen(page, false);
    await page.waitForURL((url) => sid !== '' && url.host.startsWith(sid), { timeout: 20_000 });

    await expect.poll(() => page.frameLocator('iframe').first().locator('h1').innerText().catch(() => ''), { timeout: LONG_MS }).toBe('About');
    expect(new URL(page.url()).hash).toBe('');
    expect(await page.getByTestId('lost-edits').count()).toBe(0);
  }, 180_000);

  it.each(['phone', 'desktop'] as const)('%s: nobody there when it sleeps: stays asleep until the person asks', async (size) => {
    const page = await opened(size);
    const before = page.url();
    await sleep(16_000);
    await sleepMachine();
    sid = await startHost();

    await cutOff(page).getByText('Your project went to sleep').waitFor({ timeout: 10_000 });
    await shot(page, `asleep-${size}`);
    await sleep(4000);
    expect(page.url()).toBe(before);

    await page.getByTestId('cut-off-open').click();
    await page.waitForURL((url) => sid !== '' && url.host.startsWith(sid), { timeout: 20_000 });
  }, 180_000);

  it.each(['phone', 'desktop'] as const)('%s: a dropped line says so within seconds, blocks editing, and leaves when it is back', async (size) => {
    const page = await opened(size);
    line.cut();

    await cutOff(page).getByText('You are not connected').waitFor({ timeout: 5000 });
    await shot(page, `not-connected-${size}`);
    expect(await page.evaluate(() => document.querySelector('[data-testid="cut-off"]')!.matches(':modal'))).toBe(true);

    line.mend();
    await cutOff(page).waitFor({ state: 'detached', timeout: 25_000 });
  }, 120_000);

  it('names an edit that was on its way when the machine went, and never writes it twice', async () => {
    const page = await opened('desktop');
    const heading = page.frameLocator('iframe').first().locator('h1');
    await heading.click();
    await page.getByText('edit', { exact: true }).first().click();
    await heading.click();
    const colour = page.getByTestId('phone-element').getByLabel('Fill hex').first();
    await colour.waitFor({ timeout: 20_000 });
    host().kill('SIGSTOP');
    await colour.fill('#ff3300');
    await colour.press('Enter');
    await sleep(1000);
    await sleepMachine();
    const source = readFileSync(join(project, 'index.html'), 'utf8');
    sid = await startHost();
    await page.waitForURL((url) => sid !== '' && url.host.startsWith(sid), { timeout: 30_000 });

    await page.getByTestId('lost-edits').getByText(/ff3300/i).waitFor({ timeout: LONG_MS });
    await shot(page, 'lost-edits-desktop');
    expect(readFileSync(join(project, 'index.html'), 'utf8')).toBe(source);
  }, 180_000);

  it.each(['phone', 'desktop'] as const)('%s: Save and Pull request go through the machine and say what happened', async (size) => {
    bar = { kind: 'saved', text: 'Saved to GitHub, 2 min ago', href: null };
    const page = await opened(size);
    size === 'phone' ? await page.getByTestId('phone-tab-more').tap() : (await page.getByTestId('tab-plus').click(), await page.getByTestId('tab-kind').filter({ hasText: /changes/i }).click());

    await page.getByTestId('cloud-save-line').getByText('Saved to GitHub, 2 min ago').waitFor({ timeout: 20_000 });
    await page.getByTestId('cloud-save-button').click();
    await page.getByTestId('cloud-save-said').getByText('Saved to GitHub on feega/shop.').waitFor();
    await page.getByTestId('cloud-pull-button').click();
    await page.getByTestId('cloud-save-said').getByRole('link').waitFor();
    await shot(page, `save-${size}`);
    expect(acts.filter(({ act }) => act !== CloudAct.Status)).toEqual([{ act: CloudAct.Save, bearer: `Bearer ${CREDENTIAL}` }, { act: CloudAct.Pull, bearer: `Bearer ${CREDENTIAL}` }]);
  }, 120_000);

  it.each(['phone', 'desktop'] as const)('%s: the red bar shows when the server says it is not saved', async (size) => {
    bar = { kind: 'bar', text: 'Not saved since 10:42.', button: { label: 'Try again', action: 'retry' }, extra: null };
    const page = await opened(size);

    await page.getByTestId('cloud-save-bar').getByText('Not saved since 10:42.').waitFor({ timeout: 20_000 });
    await shot(page, `not-saved-${size}`);
    await page.getByTestId('cloud-save-bar-button').click();
    await expect.poll(() => acts.map(({ act }) => act)).toContain(CloudAct.Retry);
  }, 120_000);

  it.each([['viewer', 'vi-1'], ['editor', 'guest:xyz']] as const)('a %s called %s cannot save through the machine', async (role, sub) => {
    const visitor = await openVisitor({ ...relay, port: linePort }, sid, SOCKET_PATH, await cookieOf(sid, role, sub, 'Vi'));
    visitor.socket.send(JSON.stringify({ kind: ToHost.CloudWork, act: CloudAct.Save }));
    await sleep(1500);
    visitor.socket.terminate();

    expect(acts).toEqual([]);
    expect(visitor.inbox.some((text) => text.includes('cloud-work'))).toBe(false);
  }, 60_000);
});
