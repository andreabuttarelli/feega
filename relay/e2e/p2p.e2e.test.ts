import { createServer, type Server } from 'node:http';
import { chromium, type Browser, type Page } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FrameType, decodeFrame, jsonOf, type ReqHead } from '../../packages/share-protocol/src/frame';
import { newSid } from '../../packages/share-protocol/src/sid';
import { Reassembler } from '../../packages/share-protocol/src/p2p-wire';
import { CandidatePolicy } from '../../inspect/src/host/share/p2p/candidates';
import { loadRuntime } from '../../inspect/src/host/share/p2p/datachannel-runtime';
import type { PeerChannel, PeerRuntime } from '../../inspect/src/host/share/p2p/runtime';
import { Transport } from '../../inspect/src/host/share/p2p/transport';
import { shareClient, type ShareClient } from '../../inspect/src/host/share/client';
import { BOOT_MS, LOOPBACK, WAIT_MS, bootRelay, listening, sleep, ticket, token, type Relay } from './rig';

const E2E_ENV = { FEEGA_SHARE_P2P: '1' };
const UNREACHABLE_STUN = 'stun:127.0.0.1:9';
const PAGE = '<!doctype html><html><head><title>shared app</title></head><body><h1>shared</h1></body></html>';
const PAGE_PATH = '/app.html';
const SCRIPT = 'window.lateLoaded = (window.lateLoaded || 0) + 1;';
const P2P_WAIT_MS = 20_000;
const WRONG_FINGERPRINT = Array.from({ length: 32 }, () => 'EE').join(':');

const tampered = (inner: PeerRuntime): PeerRuntime => ({
  accept: async (offer, stun) => {
    const accepted = await inner.accept(offer, stun);

    return { ...accepted, answer: accepted.answer.replace(/a=fingerprint:sha-256 \S+/, `a=fingerprint:sha-256 ${WRONG_FINGERPRINT}`) };
  }
});

type Spy = { runtime: PeerRuntime; paths: string[]; closed: () => boolean; opened: () => number };

function spied(inner: PeerRuntime): Spy {
  const paths: string[] = [];
  let closed = false;
  let opened = 0;
  const runtime: PeerRuntime = {
    accept: async (offer, stun) => {
      const accepted = await inner.accept(offer, stun);
      const seen = accepted.channel.then((channel): PeerChannel => {
        opened++;
        const reassembler = new Reassembler(1 << 20);
        return {
          ...channel,
          onMessage: (listener) =>
            channel.onMessage((part) => {
              const whole = reassembler.push(part.slice());
              const frame = whole && decodeFrame(whole);
              if (frame && frame.type === FrameType.ReqHead) {
                paths.push(jsonOf<ReqHead>(frame)!.path);
              }
              listener(part);
            }),
          onClose: (listener) => channel.onClose(() => (closed = true, listener()))
        };
      });
      return { ...accepted, channel: seen };
    }
  };
  return { runtime, paths, closed: () => closed, opened: () => opened };
}

function app(): Server {
  return createServer((req, res) => {
    const html = req.url === PAGE_PATH;
    res.setHeader('content-type', html ? 'text/html; charset=utf-8' : 'text/javascript');
    res.end(html ? PAGE : SCRIPT);
  });
}

const lateScript = (page: Page, name: string) =>
  page.evaluate(
    (src) =>
      new Promise<number>((resolve, reject) => {
        const tag = document.createElement('script');
        tag.src = src;
        tag.onload = () => resolve((window as unknown as { lateLoaded: number }).lateLoaded);
        tag.onerror = () => reject(new Error('script failed'));
        document.head.append(tag);
      }),
    `/${name}.js`
  );

type Run = { relay: Relay; host: ShareClient; spy: Spy; seen: Transport[]; sid: string; origin: string; servers: Server[] };

async function share(runtime: PeerRuntime | null): Promise<Run> {
  const relay = await bootRelay([`P2P_STUN:${UNREACHABLE_STUN}`]);
  const sid = newSid();
  const servers = [app(), app()];
  const [appPort, editorPort] = await Promise.all(servers.map(listening));
  const spy = spied(runtime ?? { accept: async () => Promise.reject(new Error('no direct connections')) });
  const seen: Transport[] = [];
  const origin = `http://${sid}.localhost:${relay.port}`;
  const host = shareClient({ relayUrl: `ws://${LOOPBACK}:${relay.port}/host`, hostToken: await token(sid, 'host', 'host-1', 'Host'), editorUrl: `http://${LOOPBACK}:${editorPort}`, appUrl: `http://${LOOPBACK}:${appPort}`, visitorOrigin: origin, peers: runtime ? spy.runtime : undefined, onTransport: (transport) => seen.push(transport) });
  await host.ready;

  return { relay, host, spy, seen, sid, origin, servers };
}

const stop = (run: Run | undefined) => {
  run?.host.close();
  run?.relay.stop();
  run?.servers.forEach((server) => server.close());
};

async function enter(browser: Browser, run: Run): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${run.origin}/__feega/auth?token=${await ticket(run.sid, 'viewer')}&next=${encodeURIComponent(PAGE_PATH)}`);

  return page;
}

describe('a visitor in a real browser', () => {
  let browser: Browser;
  let direct: PeerRuntime | null;

  beforeAll(async () => {
    browser = await chromium.launch({ args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] });
    direct = await loadRuntime(CandidatePolicy.All, E2E_ENV);
  }, BOOT_MS);

  afterAll(() => browser?.close());

  describe('over a direct connection', () => {
    let run: Run;

    beforeAll(async () => {
      if (!direct) {
        throw new Error('node-datachannel is not installed');
      }
      run = await share(direct);
    }, BOOT_MS + WAIT_MS);

    afterAll(() => stop(run));

    it('loads the shared page, then takes static files through the peer channel', async () => {
      const page = await enter(browser, run);
      expect(await page.title()).toBe('shared app');

      await expect.poll(() => run.seen, { timeout: P2P_WAIT_MS }).toContain(Transport.P2p);
      await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), undefined, { timeout: P2P_WAIT_MS });
      await sleep(300);
      expect(await lateScript(page, 'late')).toBe(1);

      expect(run.spy.paths).toContain('/late.js');
      expect(run.seen).not.toContain(Transport.Fallback);
    }, P2P_WAIT_MS * 2);

    it('closes the connection when the host removes the visitor', async () => {
      expect(run.spy.opened()).toBeGreaterThan(0);
      expect(run.spy.closed()).toBe(false);

      run.host.kick('user-1');

      await expect.poll(() => run.spy.closed(), { timeout: P2P_WAIT_MS }).toBe(true);
    }, P2P_WAIT_MS * 2);
  });

  describe('when a direct connection cannot be made', () => {
    it('falls back to the relay and the page keeps working, when the connection cannot be established', async () => {
      const run = await share(tampered(direct!));
      try {
        const page = await enter(browser, run);
        expect(await page.title()).toBe('shared app');

        await expect.poll(() => run.seen, { timeout: P2P_WAIT_MS }).toContain(Transport.Fallback);
        expect(await lateScript(page, 'after-failure')).toBe(1);
        expect(run.spy.paths).not.toContain('/after-failure.js');
      } finally {
        stop(run);
      }
    }, BOOT_MS + P2P_WAIT_MS * 2);

    it('uses the relay without trying when the host has no direct connections', async () => {
      const run = await share(null);
      try {
        const page = await enter(browser, run);
        expect(await page.title()).toBe('shared app');

        await sleep(1500);
        expect(await lateScript(page, 'plain')).toBe(1);
        expect(run.seen).toEqual([]);
      } finally {
        stop(run);
      }
    }, BOOT_MS + P2P_WAIT_MS);
  });
});
