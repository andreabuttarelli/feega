import { describe, expect, it } from 'vitest';
import { cloudApi } from '../../../../inspect/src/host/cloud-api';
import { ImportProblem } from '../../../../packages/home-ui/src/new-project/model';
import { designReader } from './design-read';

const TOKENS = [{ name: 'color/primary', kind: 'color', value: '#004dff' }];
const FILE = 'https://www.figma.com/design/abc/Shop';
const CONNECTION_PAGE = 'https://figma.example/oauth';

type Reply = { status: number; body: object };

const standIn = (reply: (path: string) => Reply, token: string | null = 'token') => {
  const calls: { path: string; method: string; body: unknown; auth: string | null }[] = [];
  const fetch = (async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    const headers = init.headers as Record<string, string>;
    calls.push({ path, method: init.method ?? 'GET', body: init.body ? JSON.parse(init.body as string) : undefined, auth: headers.authorization ?? null });
    const { status, body } = reply(path);

    return new Response(JSON.stringify(body), { status });
  }) as typeof globalThis.fetch;
  const opened: string[] = [];
  const reader = designReader({ api: cloudApi({ token: async () => token, fetch }).figma, openExternal: (url) => void opened.push(url) });

  return { reader, calls, opened };
};

describe('reading a Figma file from the desktop', () => {
  it('asks the cloud for the tokens of the file, as the person', async () => {
    const { reader, calls } = standIn(() => ({ status: 200, body: { tokens: TOKENS, outcome: 'ok' } }));

    expect(await reader.read(FILE)).toEqual({ kind: 'read', tokens: TOKENS });
    expect(calls).toEqual([{ path: '/api/v1/figma/tokens', method: 'POST', body: { file: FILE }, auth: 'Bearer token' }]);
  });

  it('says signed out when there is no account', async () => {
    const { reader, calls } = standIn(() => ({ status: 200, body: {} }), null);

    expect(await reader.read(FILE)).toEqual({ kind: 'problem', problem: ImportProblem.SignedOut });
    expect(calls).toEqual([]);
  });

  it('says not connected when the team has not connected Figma', async () => {
    const { reader } = standIn(() => ({ status: 409, body: { error: 'not_connected' } }));

    expect(await reader.read(FILE)).toEqual({ kind: 'problem', problem: ImportProblem.NotConnected });
  });

  it('says unreadable when Figma cannot be reached', async () => {
    const { reader } = standIn(() => ({ status: 502, body: { error: 'figma_unavailable' } }));

    expect(await reader.read(FILE)).toEqual({ kind: 'problem', problem: ImportProblem.Unreadable });
  });

  it('opens the same connection page as the editor', async () => {
    const { reader, calls, opened } = standIn(() => ({ status: 200, body: { redirectUrl: CONNECTION_PAGE } }));

    expect(await reader.connect()).toEqual({ kind: 'opened' });
    expect(calls[0]).toMatchObject({ path: '/api/v1/figma', method: 'POST' });
    expect(opened).toEqual([CONNECTION_PAGE]);
  });

  it('asks to sign in before connecting when there is no account', async () => {
    const { reader, opened } = standIn(() => ({ status: 200, body: {} }), null);

    expect(await reader.connect()).toEqual({ kind: 'signed-out' });
    expect(opened).toEqual([]);
  });
});
