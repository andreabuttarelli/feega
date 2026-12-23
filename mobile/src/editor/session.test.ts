import { describe, expect, it } from 'vitest';
import type { Api } from '../transport/relay';
import { SessionFailure, allowedOrigins, openEditorSession } from './session';

const reply = (status: number, body: unknown) => ({ ok: status < 400, status, headers: new Headers(), json: async () => body });

const apiWith = (answer: ReturnType<typeof reply> | Error) => {
  const calls: { url: string; init: { method?: string; headers: Record<string, string>; body?: string } }[] = [];
  const api: Api = {
    base: 'https://oh.feega.app',
    token: 'jwt-1',
    send: async (url, init) => {
      calls.push({ url, init });
      if (answer instanceof Error) {
        throw answer;
      }

      return answer;
    }
  };

  return { api, calls };
};

describe('opening the editor session', () => {
  it('asks the server for a one-time link for this host with the app session', async () => {
    const { api, calls } = apiWith(reply(200, { url: 'https://oh.feega.app/mobile/enter?code=c1', editorOrigin: 'https://abcdefghij.feega.cloud' }));

    const opened = await openEditorSession(api, 'abcdefghij');

    expect(opened).toEqual({ ok: true, url: 'https://oh.feega.app/mobile/enter?code=c1', editorOrigin: 'https://abcdefghij.feega.cloud' });
    expect(calls[0].url).toBe('https://oh.feega.app/api/v1/mobile/session');
    expect(calls[0].init.headers.authorization).toBe('Bearer jwt-1');
    expect(JSON.parse(calls[0].init.body!)).toEqual({ host: 'abcdefghij' });
  });

  it('says it was refused when the server says so', async () => {
    const { api } = apiWith(reply(404, { error: 'host_not_found' }));

    expect(await openEditorSession(api, 'abcdefghij')).toEqual({ ok: false, failure: SessionFailure.Refused });
  });

  it('says there is no connection when the call cannot be made', async () => {
    const { api } = apiWith(new Error('Network request failed'));

    expect(await openEditorSession(api, 'abcdefghij')).toEqual({ ok: false, failure: SessionFailure.Offline });
  });

  it('does not trust an answer that points outside https', async () => {
    const { api } = apiWith(reply(200, { url: 'javascript:alert(1)', editorOrigin: 'https://abcdefghij.feega.cloud' }));

    expect(await openEditorSession(api, 'abcdefghij')).toEqual({ ok: false, failure: SessionFailure.Server });
  });
});

describe('which origins load inside', () => {
  it('is the app server and the editor of this project', () => {
    expect(allowedOrigins('https://oh.feega.app/', 'https://abcdefghij.feega.cloud')).toEqual(['https://oh.feega.app', 'https://abcdefghij.feega.cloud']);
  });
});
