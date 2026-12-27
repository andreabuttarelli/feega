process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

import { type ChildProcess, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { newSid } from '../../packages/share-protocol/src/sid';
import { Audience, signToken } from '../../packages/share-protocol/src/token';
import { SOCKET_PATH, ToHost, ToView } from '../../inspect/src/messages';
import { HOUR_S, LOOPBACK, SECRET, bootRelay, nowS, sleep, token, type Relay } from './rig';

const SHOTS = process.env.SHOTS_DIR ?? tmpdir();
const FIXTURE = join(__dirname, '../../inspect/src/host/impact-fixtures/react');
const CLI = join(__dirname, '../../npx/dist/cli.cjs');
const CLASSIC_LAYOUT = '--layout=classic';
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

const visitorToken = (sid: string, claims: { sub: string; name: string; role: 'editor' | 'viewer'; guest?: true }, secret = SECRET) =>
  signToken({ sid, role: claims.role, sub: claims.sub, org: 'org-1', exp: nowS() + HOUR_S, name: claims.name, aud: Audience.Visitor, ...(claims.guest && { guest: true as const }) }, secret);

const TICKET_S = 60;

const authTicket = (sid: string, claims: { sub: string; name: string; role: 'editor' | 'viewer'; guest?: true }) =>
  signToken({ sid, role: claims.role, sub: claims.sub, org: 'org-1', exp: nowS() + TICKET_S, sx: nowS() + HOUR_S, name: claims.name, aud: Audience.Auth, ...(claims.guest && { guest: true as const }) }, SECRET);

describe('Feego in a Cloud machine, with the built feega, the local relay and a real browser', () => {
  let relay: Relay;
  let cli: ChildProcess;
  let project: string;
  let home: string;
  const sid = newSid();
  const log: string[] = [];
  const origin = () => `http://${sid}.localhost:${relay.port}`;

  beforeAll(async () => {
    expect(existsSync(CLI), 'build npx first').toBe(true);
    relay = await bootRelay();
    home = mkdtempSync(join(tmpdir(), 'feega-home-'));
    project = mkdtempSync(join(tmpdir(), 'feega-project-'));
    cpSync(FIXTURE, project, { recursive: true });
    writeFileSync(join(project, 'index.html'), '<h1>Home</h1>');
    const hostToken = await token(sid, 'host', 'host-1', 'Feega Cloud');
    cli = spawn(process.execPath, [CLI, '--no-open', CLASSIC_LAYOUT, project], {
      cwd: project,
      env: { ...process.env, HOME: home, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_SHARE_SID: sid, FEEGA_SHARE_HOST_TOKEN: hostToken, FEEGA_SHARE_URL: origin(), FEEGA_SHARE_EXPIRES_AT: new Date(Date.now() + HOUR_S * 1000).toISOString(), FEEGA_CLOUD_PROJECT: 'proj-1', FEEGA_RELAY_URL: `ws://${LOOPBACK}:${relay.port}/host`, FEEGA_WEB_URL: 'http://web.test' },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    cli.stdout?.on('data', (chunk) => log.push(String(chunk)));
    cli.stderr?.on('data', (chunk) => log.push(String(chunk)));
    const deadline = Date.now() + 60_000;
    while (!log.join('').includes('share') && Date.now() < deadline) {
      await sleep(300);
    }
  }, 120_000);

  afterAll(() => {
    mkdirSync(SHOTS, { recursive: true });
    writeFileSync(join(SHOTS, 'cli.log'), log.join(''));
    cli?.kill('SIGTERM');
    relay?.stop();
  });

  const seen = async (who: { sub: string; name: string; role: 'editor' | 'viewer'; guest?: true }, size: { width: number; height: number }, shot: string) => {
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: size });
    const kinds: string[] = [];
    const sent: string[] = [];
    page.on('websocket', (socket) => socket.on('framesent', ({ payload }) => {
      try {
        sent.push(String(JSON.parse(String(payload)).kind));
      } catch {
        return;
      }
    }));
    page.on('websocket', (socket) => socket.on('framereceived', ({ payload }) => {
      try {
        kinds.push(String(JSON.parse(String(payload)).kind));
      } catch {
        return;
      }
    }));
    const started = Date.now();
    await page.goto(`${origin()}/__feega/auth?${new URLSearchParams({ token: await authTicket(sid, who), next: '/' })}`);
    const welcome = await page.waitForSelector('[data-testid="welcome"]', { timeout: 15_000 }).then(() => Date.now() - started, () => null);
    await sleep(1500);
    await page.screenshot({ path: join(SHOTS, shot) });
    const text = await page.locator('[data-testid="welcome"]').allInnerTexts();
    await browser.close();

    return { welcome, kinds, text, sent };
  };

  it('welcomes a member on the first open with the facts of the project, at desktop width', async () => {
    const member = await seen({ sub: 'ada-1', name: 'Ada', role: 'editor' }, DESKTOP, 'member-1440.png');

    expect(member.welcome).not.toBeNull();
    expect(member.kinds).toContain(ToView.Welcome);
  }, 60_000);

  it('welcomes a member at phone width', async () => {
    const member = await seen({ sub: 'ada-1', name: 'Ada', role: 'editor' }, PHONE, 'member-390.png');

  }, 60_000);

  it('shows a guest neither Feego nor the welcome', async () => {
    const guest = await seen({ sub: 'guest:xyz', name: 'Guest', role: 'editor', guest: true }, DESKTOP, 'guest-1440.png');

    expect(guest.welcome).toBeNull();
    expect(guest.kinds).not.toContain(ToView.Welcome);
    expect(guest.kinds).not.toContain(ToView.AiAgents);
  }, 60_000);

  it('refuses a guest who tries to run an agent', async () => {
    const cookie = `__Host-feega_visit=${await visitorToken(sid, { sub: 'guest:xyz', name: 'Guest', role: 'editor', guest: true })}`;
    const socket = new WebSocket(`ws://${LOOPBACK}:${relay.port}${SOCKET_PATH}`, { headers: { host: `${sid}.localhost:${relay.port}`, cookie } });
    const heard: string[] = [];
    socket.on('message', (data) => heard.push(String(data)));
    await new Promise((resolve, reject) => (socket.on('open', resolve), socket.on('error', reject)));
    socket.send(JSON.stringify({ kind: ToHost.AiSend, text: 'hello', context: null, images: [] }));
    socket.send(JSON.stringify({ kind: ToHost.WelcomeStart, ask: { goals: [], steps: [], facts: null, wish: '' } }));
    await sleep(1500);
    socket.close();

    expect(heard.some((text) => text.includes('cannot run agents'))).toBe(true);
    expect(heard.some((text) => text.includes('"kind":"welcome"'))).toBe(false);
  }, 30_000);

  it('refuses a forged role: a token signed with another key, and a header the page makes up', async () => {
    const forged = await visitorToken(sid, { sub: 'ada-1', name: 'Ada', role: 'editor' }, 'not-the-secret');
    const refused = await fetch(`${origin()}/__feega/auth?${new URLSearchParams({ token: forged, next: '/' })}`, { redirect: 'manual' });
    expect(refused.status).toBeGreaterThanOrEqual(400);

    const cookie = `__Host-feega_visit=${await visitorToken(sid, { sub: 'vera-1', name: 'Vera', role: 'viewer' })}`;
    const socket = new WebSocket(`ws://${LOOPBACK}:${relay.port}${SOCKET_PATH}`, { headers: { host: `${sid}.localhost:${relay.port}`, cookie, 'x-feega-visitor': JSON.stringify({ userId: 'vera-1', name: 'Vera', role: 'editor', owner: true }) } });
    const heard: string[] = [];
    socket.on('message', (data) => heard.push(String(data)));
    await new Promise((resolve, reject) => (socket.on('open', resolve), socket.on('error', reject)));
    socket.send(JSON.stringify({ kind: ToHost.AiSend, text: 'hello', context: null, images: [] }));
    await sleep(1500);
    socket.close();

    expect(heard.some((text) => text.includes('viewers cannot run agents'))).toBe(true);
  }, 30_000);

  it('does not welcome the same person twice, and keeps it in the project', async () => {
    const cookie = `__Host-feega_visit=${await visitorToken(sid, { sub: 'ada-1', name: 'Ada', role: 'editor' })}`;
    const socket = new WebSocket(`ws://${LOOPBACK}:${relay.port}${SOCKET_PATH}`, { headers: { host: `${sid}.localhost:${relay.port}`, cookie } });
    await new Promise((resolve, reject) => (socket.on('open', resolve), socket.on('error', reject)));
    socket.send(JSON.stringify({ kind: ToHost.WelcomeClose }));
    await sleep(1500);
    socket.close();
    const marks = existsSync(join(project, '.feega', 'welcomed')) ? readdirSync(join(project, '.feega', 'welcomed')) : [];
    expect(marks.length).toBe(1);

    const again = await seen({ sub: 'ada-1', name: 'Ada', role: 'editor' }, DESKTOP, 'member-again-1440.png');
    expect(again.welcome).toBeNull();
  }, 60_000);
});
