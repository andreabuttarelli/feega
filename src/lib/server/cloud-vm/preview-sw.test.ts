import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { GET } from '../../../routes/cloud-vm/sw.js/+server';

const ORIGIN = 'https://oh.feega.app';
const SOURCE = readFileSync(new URL('./preview-sw.js', import.meta.url), 'utf8');
const NOT_MODIFIED = 304;

type Listener = (event: Record<string, unknown>) => void;

function workerOf() {
  const listeners: Listener[] = [];
  const served: { port: number; route: { full: string } }[] = [];
  const self: Record<string, unknown> = { location: { origin: ORIGIN }, addEventListener: (_: string, fn: Listener) => listeners.push(fn) };
  const handlePreview = (_: unknown, port: number, route: { full: string }) => served.push({ port, route });
  runInNewContext(SOURCE, { self, URL, Response, handlePreview });

  function dispatch({ url, mode = 'no-cors', referrer = '', clientId = '', resultingClientId = '' }: Record<string, string>) {
    const event = {
      request: { url: `${ORIGIN}${url}`, mode, referrer: referrer && `${ORIGIN}${referrer}` },
      clientId,
      resultingClientId,
      answered: false,
      stopped: false,
      respondWith() {
        event.answered = true;
      },
      stopImmediatePropagation() {
        event.stopped = true;
      }
    };
    listeners.forEach((fn) => fn(event));
    return event;
  }

  return { dispatch, served, self };
}

describe('the Cloud VM service worker', () => {
  it('runs the preview wrapper before the Vivari worker', async () => {
    const body = await (await GET({} as never)).text();

    expect(body.startsWith(SOURCE)).toBe(true);
    expect(body.length).toBeGreaterThan(SOURCE.length);
  });

  it('tells Vivari which referrers are the Feega page, not a preview module', () => {
    const owned = workerOf().self.vvPageOwnedReferrer as (pathname: string) => boolean;

    expect(owned('/app/cloud/open')).toBe(true);
    expect(owned('/app/p/ada--site')).toBe(true);
    expect(owned('/_app/immutable/entry/app.js')).toBe(true);
    expect(owned('/.vite-deps/deps/chunk-1.js')).toBe(true);
    expect(owned('/src/js/main.js')).toBe(false);
    expect(owned('/app/routes/home.tsx')).toBe(false);
    expect(owned('/node_modules/.vite/deps/react.js')).toBe(false);
  });

  it('answers a revalidated preview 304 without a body', () => {
    const Answer = workerOf().self.Response as typeof Response;

    expect(new Answer('<html>', { status: NOT_MODIFIED }).body).toBeNull();
  });

  it('keeps the body of every other answer', async () => {
    const Answer = workerOf().self.Response as typeof Response;

    expect(await new Answer('<html>', { status: 200 }).text()).toBe('<html>');
  });

  it('sends a root-relative asset of a preview page to that preview, query kept', () => {
    const worker = workerOf();
    const event = worker.dispatch({ url: '/favicon.svg?v=2', referrer: '/preview/5173/about' });

    expect(event.answered && event.stopped).toBe(true);
    expect(worker.served[0].route.full).toBe('/preview/5173/favicon.svg?v=2');
  });

  it('routes by the frame that asked when the referrer was stripped', () => {
    const worker = workerOf();
    worker.dispatch({ url: '/preview/5173/', mode: 'navigate', resultingClientId: 'frame-1' });
    worker.dispatch({ url: '/x.png', clientId: 'frame-1' });

    expect(worker.served.at(-1)?.route.full).toBe('/preview/5173/x.png');
  });

  it.each([
    ['already under the preview prefix', { url: '/preview/5173/x.png', referrer: '/preview/5173/' }],
    ['a navigation', { url: '/about', mode: 'navigate', referrer: '/preview/5173/' }]
  ])('leaves a request %s to Vivari', (_, request) => {
    const event = workerOf().dispatch(request);

    expect(event.answered || event.stopped).toBe(false);
  });

  it.each([
    ['a page of the web app', { url: '/app/settings/profile', mode: 'navigate', referrer: '/app' }],
    ['the login page', { url: '/login', mode: 'navigate' }],
    ['an API call', { url: '/api/v1/me/bootstrap', referrer: '/app' }],
    ['a script of the web app', { url: '/_app/immutable/chunks/a.js', referrer: '/app/settings/profile' }],
    ['a dev module of the web app', { url: '/src/lib/x.ts', referrer: '/app/p/ada--site' }],
    ['a module imported by a web app module', { url: '/src/routes/app/settings/profile/+page.ts', referrer: '/.svelte-kit/generated/client/app.js' }]
  ])('does not intercept %s, so a reloading dev server cannot make it fail', (_, request) => {
    const event = workerOf().dispatch(request);

    expect(event.stopped).toBe(true);
    expect(event.answered).toBe(false);
  });

  it('still lets a preview page ask for its own /app route', () => {
    const worker = workerOf();
    const event = worker.dispatch({ url: '/app/routes/home.tsx', referrer: '/preview/5173/' });

    expect(event.answered && event.stopped).toBe(true);
  });
});
