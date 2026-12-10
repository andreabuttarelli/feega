import { describe, expect, it, vi } from 'vitest';
import { cloudUsage, viewportBucket } from './usage';

const REPOS = [
  { name: 'ada/site', private: false, branch: 'main' },
  { name: 'ada/secret', private: true, branch: 'develop' }
];

function memory(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  return { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value), items };
}

const fetching = (access: Response | Error) => {
  const calls: { url: string; body: unknown }[] = [];
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes('/access')) {
      if (access instanceof Error) {
        throw access;
      }
      return access;
    }
    calls.push({ url, body: JSON.parse(String(init?.body)) });
    return new Response(null, { status: 204 });
  });
  return { fn, calls };
};

const granted = () => new Response(JSON.stringify({ repos: REPOS }), { status: 200 });

const VERSION = '0.3.0+abc123def456';

const deps = (over: Record<string, unknown> = {}) => ({ version: VERSION, storage: memory(), width: 1280, doNotTrack: false, newId: () => '3f1c9a52-5b0e-4c1d-9a54-0d2f6f1e7a10', ...over });

describe('viewportBucket', () => {
  it.each([
    [375, '<640'],
    [800, '<1024'],
    [1280, '<1440'],
    [1920, '1440+']
  ])('puts %i px in %s', (width, bucket) => {
    expect(viewportBucket(width)).toBe(bucket);
  });
});

describe('cloudUsage', () => {
  it('sends the repo name, visibility and default branch for a connected user', async () => {
    const { fn, calls } = fetching(granted());
    await cloudUsage({ ...deps(), fetch: fn as unknown as typeof fetch }).opened('ada/secret');

    const events = (calls[0].body as { events: Record<string, unknown>[] }).events;
    expect(calls[0].url).toBe('/api/v1/telemetry');
    expect(events.map((e) => e.event)).toEqual(['opened', 'project_detected']);
    expect(events[1]).toMatchObject({ repo_name: 'ada/secret', repo_visibility: 'private', repo_default_branch: 'develop', repo_host: 'github', signed_in: true });
    expect(events[0]).toMatchObject({ device: 'web', viewport_bucket: '<1440' });
  });

  it('sends no name when the user is not connected to GitHub', async () => {
    const { fn, calls } = fetching(new Response(null, { status: 401 }));
    await cloudUsage({ ...deps(), fetch: fn as unknown as typeof fetch }).opened('ada/site');

    const events = (calls[0].body as { events: Record<string, unknown>[] }).events;
    expect(events[1]).toMatchObject({ repo_host: 'github', signed_in: false });
    expect(events[1]).not.toHaveProperty('repo_name');
  });

  it('sends no name for a repo the connection does not list', async () => {
    const { fn, calls } = fetching(granted());
    await cloudUsage({ ...deps(), fetch: fn as unknown as typeof fetch }).opened('someone/else');

    expect((calls[0].body as { events: Record<string, unknown>[] }).events[1]).not.toHaveProperty('repo_name');
  });

  it('keeps one random device id in local storage and fingerprints nothing', async () => {
    const storage = memory();
    const { fn, calls } = fetching(granted());
    const ids = ['3f1c9a52-5b0e-4c1d-9a54-0d2f6f1e7a10', '7d9e1c40-2b6a-4f43-8a2e-5c1b9d0e4f77', '11111111-2222-4333-8444-555555555555'];
    const newId = () => ids.shift() as string;
    await cloudUsage({ ...deps({ storage, newId }), fetch: fn as unknown as typeof fetch }).opened('ada/site');
    await cloudUsage({ ...deps({ storage, newId }), fetch: fn as unknown as typeof fetch }).opened('ada/site');

    const first = (calls[0].body as { events: Record<string, string>[] }).events[0];
    const second = (calls[1].body as { events: Record<string, string>[] }).events[0];
    expect(first.device_id).toMatch(/^[0-9a-f]{32}$/);
    expect(second.device_id).toBe(first.device_id);
    expect(second.install_id).toBe(first.install_id);
  });

  it.each([
    ['Do Not Track', { doNotTrack: true }],
    ['the stored opt-out', { storage: memory({ 'feega-telemetry': '0' }) }]
  ])('sends nothing under %s', async (_name, over) => {
    const { fn } = fetching(granted());
    await cloudUsage({ ...deps(over), fetch: fn as unknown as typeof fetch }).opened('ada/site');

    expect(fn).not.toHaveBeenCalled();
  });

  it('never throws when the network fails', async () => {
    const failing = vi.fn(async () => {
      throw new Error('offline');
    });

    await expect(cloudUsage({ ...deps(), fetch: failing as unknown as typeof fetch }).opened('ada/site')).resolves.toBeUndefined();
  });

  it('reports a failed boot as an error with its class and step, and no repo name', async () => {
    const { fn, calls } = fetching(granted());
    await cloudUsage({ ...deps(), fetch: fn as unknown as typeof fetch }).failed({ kind: 'vendor_asset', step: 'install', message: 'vendor/x is not served here' });

    const events = (calls[0].body as { events: Record<string, unknown>[] }).events;
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ event: 'error_webview', area: 'cloud', error_class: 'vendor_asset', action: 'install', device: 'web' });
    expect(events[0]).not.toHaveProperty('repo_name');
  });

  it('reports the version the page was deployed as', async () => {
    const { fn, calls } = fetching(granted());
    await cloudUsage({ ...deps(), fetch: fn as unknown as typeof fetch }).failed({ kind: 'unknown', step: 'boot', message: 'x' });
    await cloudUsage({ ...deps(), fetch: fn as unknown as typeof fetch }).opened('ada/site');

    const versions = calls.flatMap((call) => (call.body as { events: { ext_version: string }[] }).events.map((event) => event.ext_version));
    expect(versions).toEqual([VERSION, VERSION, VERSION]);
  });

  it('describes a failed boot with its step and an anonymised message', async () => {
    const { fn, calls } = fetching(granted());
    const message = 'npm exited with 1 in /home/me/app\nEACCES for ada@example.com at https://registry.npmjs.org/x';
    await cloudUsage({ ...deps(), fetch: fn as unknown as typeof fetch }).failed({ kind: 'package_manager', step: 'install', message });

    const [event] = (calls[0].body as { events: { error_hint: string }[] }).events;
    expect(event.error_hint).toBe('install: npm exited with # in <path> EACCES for <email> at <url>');
  });

  it('keeps the hint within 120 characters', async () => {
    const { fn, calls } = fetching(granted());
    await cloudUsage({ ...deps(), fetch: fn as unknown as typeof fetch }).failed({ kind: 'unknown', step: 'boot', message: 'word '.repeat(100) });

    const [event] = (calls[0].body as { events: { error_hint: string }[] }).events;
    expect(event.error_hint.length).toBeLessThanOrEqual(120);
  });

  it('reports no failure under Do Not Track', async () => {
    const { fn } = fetching(granted());
    await cloudUsage({ ...deps({ doNotTrack: true }), fetch: fn as unknown as typeof fetch }).failed({ kind: 'unknown', step: 'boot', message: 'x' });

    expect(fn).not.toHaveBeenCalled();
  });
});
