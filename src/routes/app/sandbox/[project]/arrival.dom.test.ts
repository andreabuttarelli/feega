import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '$lib/i18n';
import Page from './+page.svelte';

const PROJECT = '11111111-1111-4111-8111-111111111111';
const DATA = { project: PROJECT, name: 'shop', member: true, canManage: true };
const POLL_FAST_MS = 1500;

type Server = { statuses: Record<string, unknown>[]; opened: number; answers: Record<string, unknown>[] };

const STARTED = { outcome: 'started', sid: null, state: 'creating' };
const JOINED = { outcome: 'joined', sid: 'on-a-laptop', state: null };
const NOTHING_STARTED = { outcome: 'busy', sid: null, state: null };
const RETRY_WAIT_MS = 4000;

let mounted: ReturnType<typeof mount> | null = null;

function server(states: (string | null)[], answers: Record<string, unknown>[] = []): Server {
  const fake: Server = { statuses: states.map((state) => ({ state, sid: null, warnInMs: null })), opened: 0, answers };

  vi.stubGlobal('fetch', async (url: string) => {
    if (String(url).includes('/sandbox/open')) {
      fake.opened += 1;
      const answer = fake.answers.shift() ?? STARTED;
      answer === STARTED && (fake.statuses = [{ state: 'creating', sid: null, warnInMs: null }]);

      return new Response(JSON.stringify(answer), { status: 200 });
    }

    const next = fake.statuses.length > 1 ? fake.statuses.shift()! : fake.statuses[0];

    return new Response(JSON.stringify(next), { status: 200 });
  });

  return fake;
}

async function arrive() {
  mounted = mount(Page, { target: document.body, props: { data: DATA as never } });
  flushSync();
  await vi.advanceTimersByTimeAsync(0);
}

const later = async (ms: number) => {
  await vi.advanceTimersByTimeAsync(ms);
  flushSync();
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a member arrives at a project page', () => {
  it('while the last machine is stopping: says it saves, never paused, then opens by itself once it is stopped', async () => {
    const fake = server(['stopping', 'stopping', 'stopped']);

    await arrive();

    expect(document.body.textContent).toMatch(/saving your last changes/i);
    expect(document.body.textContent).not.toMatch(/paused/i);
    expect(fake.opened).toBe(0);

    await later(POLL_FAST_MS * 3);

    expect(fake.opened).toBe(1);
    expect(document.body.textContent).not.toMatch(/paused/i);
  });

  it('when the first answer already says stopped: opens at once', async () => {
    const fake = server(['stopped']);

    await arrive();
    await later(POLL_FAST_MS);

    expect(fake.opened).toBe(1);
    expect(document.body.textContent).not.toMatch(/paused/i);
  });

  it('when the project is shared from a computer: goes into that session', async () => {
    const replace = vi.fn();
    vi.stubGlobal('location', { ...window.location, pathname: '/app/sandbox/x', replace });
    server([null], [JOINED]);

    await arrive();
    await later(POLL_FAST_MS);

    expect(replace).toHaveBeenCalledWith('/s/on-a-laptop');
    expect(document.body.textContent).not.toMatch(/paused/i);
  });

  it('hands on the page the person came back for', async () => {
    const replace = vi.fn();
    vi.stubGlobal('location', { ...window.location, pathname: '/app/sandbox/x', hash: '#back=%7B%7D', replace });
    const fake = server(['running'], [{ outcome: 'running', sid: 's-1', state: 'running' }]);
    fake.statuses = [{ state: 'running', sid: 's-1', warnInMs: null }];

    await arrive();
    await later(POLL_FAST_MS * 6);

    expect(replace).toHaveBeenCalledWith('/s/s-1#back=%7B%7D');
  });

  it('when the machine runs: enters once, a later poll does not cut that navigation short', async () => {
    const replace = vi.fn();
    vi.stubGlobal('location', { ...window.location, pathname: '/app/sandbox/x', replace });
    const fake = server(['running'], [{ outcome: 'running', sid: 's-1', state: 'running' }]);
    fake.statuses = [{ state: 'running', sid: 's-1', warnInMs: null }];

    await arrive();
    await later(POLL_FAST_MS * 6);

    expect(replace).toHaveBeenCalledTimes(1);
  });

  it('when the machine is about to stop and cannot be extended: enters all the same', async () => {
    const replace = vi.fn();
    vi.stubGlobal('location', { ...window.location, pathname: '/app/sandbox/x', replace });
    const fake = server(['running'], [{ outcome: 'running', sid: 's-1', state: 'running' }]);
    fake.statuses = [{ state: 'running', sid: 's-1', warnInMs: 0 }];

    await arrive();
    await later(POLL_FAST_MS);

    expect(replace).toHaveBeenCalledWith('/s/s-1');
  });

  it('when an open starts nothing: opens again by itself and never says paused in between', async () => {
    const fake = server([null], [NOTHING_STARTED]);

    await arrive();
    await later(POLL_FAST_MS);
    expect(document.body.textContent).not.toMatch(/paused/i);

    await later(RETRY_WAIT_MS);
    expect(fake.opened).toBe(2);
  });

  it('when every open starts nothing: says it did not open with a try again, which opens once more', async () => {
    const fake = server([null], Array(8).fill(NOTHING_STARTED));

    await arrive();
    await later(RETRY_WAIT_MS * 6);

    expect(document.body.textContent).not.toMatch(/paused/i);
    expect(document.body.textContent).toMatch(/did not open/i);
    const before = fake.opened;
    const again = [...document.querySelectorAll('button')].find((button) => /try again/i.test(button.textContent ?? ''));
    again!.click();
    await later(0);

    expect(fake.opened).toBe(before + 1);
  });
});
