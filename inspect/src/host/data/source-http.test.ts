import { expect, it } from 'vitest';
import type { Env } from './env-file';
import { callRemote } from './remote-call';
import type { RemotePorts, Secrets } from './remote-ports';
import type { SecretGate } from './secret-gate';
import { readHttp } from './source-http';
import { BlockSourceKind } from './spec-kit';

const URL_ASKED = 'https://api.shop.test/orders';
const env = { fill: (text: string) => text } as Env;
const secrets = { allowed: () => true } as unknown as SecretGate;

const failsWith = (error: Error) => readHttp({ url: URL_ASKED, headers: {} } as Parameters<typeof readHttp>[0], { env, secrets, appUrl: null, http: () => Promise.reject(error) });

it('says in plain words that a site does not answer, in Node and in the Mac app', async () => {
  const inNode = Object.assign(new Error('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
  const inMacApp = Object.assign(new Error('Unable to connect. Is the computer able to access the url?'), { code: 'ConnectionRefused' });

  await expect(failsWith(inNode)).rejects.toThrow(`Could not reach ${URL_ASKED}: no answer`);
  await expect(failsWith(inMacApp)).rejects.toThrow(`Could not reach ${URL_ASKED}: no answer`);
});

it('says the same in a view block', async () => {
  const inMacApp = Object.assign(new Error('Unable to connect. Is the computer able to access the url?'), { code: 'ConnectionRefused' });
  const ports = { http: () => Promise.reject(inMacApp) } as unknown as RemotePorts;

  await expect(callRemote({ kind: BlockSourceKind.Http, url: URL_ASKED }, ports, { scrub: (text: string) => text } as Secrets)).rejects.toThrow('Could not reach api.shop.test: no answer');
});
