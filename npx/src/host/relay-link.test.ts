import { describe, expect, it } from 'vitest';
import type { Ended, ShareClientOptions } from '../../../inspect/src/host/share/client';
import { relayConnector } from './relay-link';

const fakeClient = () => ({ ready: Promise.resolve(), appUrl: () => null, visitors: () => [], kick: () => undefined, setRole: () => undefined, close: () => undefined });

describe('relayConnector', () => {
  it('opens the shared host client on the relay with the host token, the room origin and the fresh-token ticket', async () => {
    const made: ShareClientOptions[] = [];
    const connect = relayConnector({ relay: 'wss://my.relay:8443/host', web: 'https://oh.feega.app', editorUrl: 'http://127.0.0.1:4100', appUrl: 'http://127.0.0.1:5173', root: '/work/web', client: (options) => (made.push(options), fakeClient()) });

    connect({ token: 't1', origin: 'https://abcdefghij.relay.test', ticket: async () => 't2', onEnded: () => undefined });

    expect(made[0]).toMatchObject({ relayUrl: 'wss://my.relay:8443/host', hostToken: 't1', editorUrl: 'http://127.0.0.1:4100', appUrl: 'http://127.0.0.1:5173', projectRoot: '/work/web', visitorOrigin: 'https://abcdefghij.relay.test', webUrl: 'https://oh.feega.app' });
    expect(await made[0].ticket?.()).toBe('t2');
  });

  it('seals the editor conversation with the host key when the host asked for it', () => {
    const made: ShareClientOptions[] = [];
    const identity = { publicKey: 'pub', privateKey: 'priv' };
    const connect = relayConnector({ relay: 'wss://r/host', web: 'https://w', editorUrl: 'http://e', root: '/r', seal: { identity, hostId: 'abcdefghij' }, client: (options) => (made.push(options), fakeClient()) });
    const plain = relayConnector({ relay: 'wss://r/host', web: 'https://w', editorUrl: 'http://e', root: '/r', client: (options) => (made.push(options), fakeClient()) });

    connect({ token: 't', origin: 'https://o', ticket: async () => 't', onEnded: () => undefined });
    plain({ token: 't', origin: 'https://o', ticket: async () => 't', onEnded: () => undefined });

    expect(made[0].seal).toEqual({ identity, hostId: 'abcdefghij' });
    expect(made[1].seal).toBeUndefined();
  });

  it('lets the host client ask who is the owner, in the account mode only', () => {
    const made: ShareClientOptions[] = [];
    const owner = async () => ({ reply: 'refused' as never });
    const connect = relayConnector({ relay: 'wss://r/host', web: 'https://w', editorUrl: 'http://e', root: '/r', owner, client: (options) => (made.push(options), fakeClient()) });
    const without = relayConnector({ relay: 'wss://r/host', web: 'https://w', editorUrl: 'http://e', root: '/r', client: (options) => (made.push(options), fakeClient()) });

    connect({ token: 't', origin: 'https://o', ticket: async () => 't', onEnded: () => undefined });
    without({ token: 't', origin: 'https://o', ticket: async () => 't', onEnded: () => undefined });

    expect(made[0].owner).toBe(owner);
    expect(made[1].owner).toBeUndefined();
  });

  it('reports the end of the connection so the next heartbeat can open a new one', () => {
    const made: ShareClientOptions[] = [];
    let ended = 0;
    const connect = relayConnector({ relay: 'wss://r/host', web: 'https://w', editorUrl: 'http://e', root: '/r', client: (options) => (made.push(options), fakeClient()) });

    connect({ token: 't', origin: 'https://o', ticket: async () => 't', onEnded: () => void ended++ });
    made[0].onEnded?.('expired' as Ended);

    expect(ended).toBe(1);
  });

  it('reports an end when the relay refuses the first connection', async () => {
    let ended = 0;
    const connect = relayConnector({ relay: 'wss://r/host', web: 'https://w', editorUrl: 'http://e', root: '/r', client: () => ({ ...fakeClient(), ready: Promise.reject(new Error('refused')) }) });

    connect({ token: 't', origin: 'https://o', ticket: async () => 't', onEnded: () => void ended++ });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(ended).toBe(1);
  });
});
