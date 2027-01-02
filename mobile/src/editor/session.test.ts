import { describe, expect, it } from 'vitest';
import type { Api } from '../transport/relay';
import { SessionFailure, allowedOrigins, openCloudSession, openEditorSession } from './session';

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

  it.each([401, 403])('says it was refused when the server answers %i', async (status) => {
    const { api } = apiWith(reply(status, { error: 'session_forbidden' }));

    expect(await openCloudSession(api, 'qrstuvwxyz')).toEqual({ ok: false, failure: SessionFailure.Refused });
  });

  it('says the computer is out of date when it refuses its own account', async () => {
    const { api } = apiWith(reply(403, { error: 'editor_not_allowed' }));

    expect(await openCloudSession(api, 'qrstuvwxyz')).toEqual({ ok: false, failure: SessionFailure.Outdated });
  });

  it.each([400, 404, 410, 429, 500, 503])('does not say refused when the server answers %i', async (status) => {
    const { api } = apiWith(reply(status, {}));

    expect(await openCloudSession(api, 'qrstuvwxyz')).toEqual({ ok: false, failure: SessionFailure.Server });
  });

  it('does not say refused when a server that does not know the request answers 404 with a page', async () => {
    const { api } = apiWith({ ok: false, status: 404, headers: new Headers(), json: async () => Promise.reject(new SyntaxError('Unexpected token <')) });

    expect(await openCloudSession(api, 'qrstuvwxyz')).toEqual({ ok: false, failure: SessionFailure.Server });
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

describe('when the one-time link is not available on the server', () => {
  const answers = (code: ReturnType<typeof reply> | Error, attach: ReturnType<typeof reply> | Error) => {
    const calls: string[] = [];
    const api: Api = {
      base: 'https://oh.feega.app',
      token: 'jwt-1',
      send: async (url) => {
        calls.push(url);
        const answer = url.endsWith('/mobile/session') ? code : attach;
        if (answer instanceof Error) {
          throw answer;
        }

        return answer;
      }
    };

    return { api, calls };
  };

  it('signs the person in with the relay ticket, never a sign-in page', async () => {
    const { api, calls } = answers(reply(503, { error: 'mobile_unavailable' }), reply(200, { url: 'https://abcdefghij.feega.cloud/__feega/auth?token=t1&next=%2F' }));

    expect(await openEditorSession(api, 'abcdefghij')).toEqual({ ok: true, url: 'https://abcdefghij.feega.cloud/__feega/auth?token=t1&next=%2F', editorOrigin: 'https://abcdefghij.feega.cloud' });
    expect(calls).toEqual(['https://oh.feega.app/api/v1/mobile/session', 'https://oh.feega.app/api/v1/hosts/abcdefghij/attach']);
  });

  it('fails plainly when the ticket is not available either', async () => {
    const { api } = answers(reply(500, {}), reply(500, {}));

    expect(await openEditorSession(api, 'abcdefghij')).toEqual({ ok: false, failure: SessionFailure.Server });
  });

  it('tries the relay ticket when the server does not know the request', async () => {
    const { api, calls } = answers(reply(404, {}), reply(200, { url: 'https://abcdefghij.feega.cloud/__feega/auth?token=t1&next=%2F' }));

    expect(await openEditorSession(api, 'abcdefghij')).toEqual({ ok: true, url: 'https://abcdefghij.feega.cloud/__feega/auth?token=t1&next=%2F', editorOrigin: 'https://abcdefghij.feega.cloud' });
    expect(calls).toHaveLength(2);
  });

  it('does not use the ticket when the person is refused', async () => {
    const { api, calls } = answers(reply(403, { error: 'session_forbidden' }), reply(200, { url: 'https://abcdefghij.feega.cloud/__feega/auth?token=t1&next=%2F' }));

    expect(await openEditorSession(api, 'abcdefghij')).toEqual({ ok: false, failure: SessionFailure.Refused });
    expect(calls).toHaveLength(1);
  });
});

describe('saying which phone asks', () => {
  it('sends the device with the host', async () => {
    const { api, calls } = apiWith(reply(200, { url: 'https://oh.feega.app/mobile/enter?code=c1', editorOrigin: 'https://qrstuvwxyz.feega.cloud' }));

    await openEditorSession(api, 'abcdefghij', 'd1.1.sig');

    expect(JSON.parse(calls[0].init.body!)).toEqual({ host: 'abcdefghij', device: 'd1.1.sig' });
  });

  it('says the computer removed this phone', async () => {
    const { api } = apiWith(reply(403, { error: 'device_refused' }));

    expect(await openEditorSession(api, 'abcdefghij', 'd1.1.sig')).toEqual({ ok: false, failure: SessionFailure.Removed });
  });
});

describe('opening a running Cloud project by its session', () => {
  it('asks for the session link and never lists hosts', async () => {
    const { api, calls } = apiWith(reply(200, { url: 'https://oh.feega.app/mobile/enter?code=c1', editorOrigin: 'https://qrstuvwxyz.feega.cloud' }));

    expect(await openCloudSession(api, 'qrstuvwxyz')).toEqual({ ok: true, url: 'https://oh.feega.app/mobile/enter?code=c1', editorOrigin: 'https://qrstuvwxyz.feega.cloud' });
    expect(calls).toHaveLength(1);
    expect(JSON.parse(calls[0].init.body!)).toEqual({ sid: 'qrstuvwxyz' });
  });

  it('says the session ended, so the app can open Cloud again', async () => {
    const { api } = apiWith(reply(409, { error: 'session_ended' }));

    expect(await openCloudSession(api, 'qrstuvwxyz')).toEqual({ ok: false, failure: SessionFailure.Ended });
  });
});

describe('which origins load inside', () => {
  it('is the app server and the editor of this project', () => {
    expect(allowedOrigins('https://oh.feega.app/', 'https://abcdefghij.feega.cloud')).toEqual(['https://oh.feega.app', 'https://abcdefghij.feega.cloud']);
  });
});
