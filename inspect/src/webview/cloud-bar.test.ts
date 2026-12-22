import { describe, expect, it } from 'vitest';
import { act, barOf, type CloudStatus } from './cloud-bar';

const status = (allowUrl: string | null = null): CloudStatus => ({ bar: null, saved: { allowUrl } });

function recorder(answer: unknown = {}) {
  const calls: { url: string; body: string | null }[] = [];
  const opened: string[] = [];
  const send = (async (url: string, init?: RequestInit) => (calls.push({ url, body: init?.body ? String(init.body) : null }), new Response(JSON.stringify(answer)))) as unknown as typeof fetch;

  return { calls, opened, send, go: { open: (url: string) => void opened.push(url), here: '/s/abc' } };
}

describe('the cloud bar in the editor', () => {
  it('reads the status of the project', async () => {
    const { send, calls } = recorder({ bar: null, saved: null });

    expect(await barOf('p1', send)).toEqual({ bar: null, saved: null });
    expect(calls[0].url).toBe('/api/cloud/sandbox/status?project=p1');
  });

  it('reads nothing when the call fails', async () => {
    expect(await barOf('p1', (async () => Promise.reject(new Error('x'))) as unknown as typeof fetch)).toBeNull();
  });

  it('connects GitHub and comes back to the same editor', async () => {
    const { go, opened, send } = recorder();
    await act('connect', 'p1', status(), go, send);

    expect(opened).toEqual(['/api/cloud/github?next=%2Fs%2Fabc']);
  });

  it('opens the installation page of the App for Allow access', async () => {
    const { go, opened, send } = recorder();
    await act('allow', 'p1', status('https://github.com/settings/installations/42'), go, send);

    expect(opened).toEqual(['https://github.com/settings/installations/42']);
  });

  it('tries again through the save route', async () => {
    const { go, calls, send } = recorder();
    await act('retry', 'p1', status(), go, send);

    expect(calls).toEqual([{ url: '/api/cloud/sandbox/save', body: JSON.stringify({ project: 'p1' }) }]);
  });

  it('downloads the copy through the signed link', async () => {
    const { go, opened, send } = recorder({ url: 'https://storage/signed' });
    await act('download', 'p1', status(), go, send);

    expect(opened).toEqual(['https://storage/signed']);
  });
});
