import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parsePicture } from '../../../src/lib/server/project-pictures/picture';
import { ToHost, type HostMessage } from '../messages';
import { memoryAccountStore } from './account';
import { cloudApi } from './cloud-api';
import { localPicturePath } from './local-picture';
import type { Platform } from './platform';
import { inspectSession } from './session';

const SETTLE_MS = 80;
const PICTURE = { data: Buffer.from('not-really-webp').toString('base64'), mime: 'image/webp', kind: 'page', hash: 'h1' };
const home = mkdtempSync(join(tmpdir(), 'feega-picture-home-'));
const realHome = process.env.HOME;

beforeEach(() => void (process.env.HOME = home));
afterEach(() => void (process.env.HOME = realHome));

async function open() {
  const dir = mkdtempSync(join(tmpdir(), 'feega-picture-session-'));
  writeFileSync(join(dir, 'package.json'), '{}');
  let hear: (message: HostMessage) => void = () => undefined;
  const platform = {
    account: memoryAccountStore(),
    version: '1',
    launcher: '',
    send: () => undefined,
    receive: (handler: (message: HostMessage) => void) => void (hear = handler),
    settings: () => ({}),
    stored: () => undefined,
    store: async () => undefined,
    log: () => undefined,
    git: () => async () => ({ code: 0, out: '', err: '' })
  } as unknown as Platform;
  const session = inspectSession(platform, dir);
  await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));

  return {
    dir,
    say: async (message: HostMessage) => {
      hear(message);
      await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    },
    stop: () => session.stop()
  };
}

describe('the real session handler', () => {
  it('keeps the picture of a project outside a team on this computer', async () => {
    const opened = await open();

    await opened.say({ kind: ToHost.ProjectPicture, picture: PICTURE });

    expect(readFileSync(localPicturePath(opened.dir, PICTURE.mime, home), 'utf8')).toBe('not-really-webp');
    opened.stop();
  });

  it('writes nothing outside the test home', async () => {
    const opened = await open();

    await opened.say({ kind: ToHost.ProjectPicture, picture: PICTURE });

    expect(existsSync(localPicturePath(opened.dir, PICTURE.mime, realHome))).toBe(false);
    opened.stop();
  });
});

describe('the editor upload against a local server route', () => {
  it('sends the bytes, type, kind and hash the server route reads', async () => {
    const seen: { mime: string; kind: string; hash: string; bytes: number }[] = [];
    const server = createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        chunks.push(chunk as Buffer);
      }
      const parsed = await parsePicture(new Request('http://local/', { method: 'POST', headers: req.headers as Record<string, string>, body: Buffer.concat(chunks) }));
      if (typeof parsed !== 'string') {
        seen.push({ mime: parsed.mime, kind: parsed.kind, hash: parsed.hash, bytes: parsed.bytes.length });
      }
      res.writeHead(typeof parsed === 'string' ? 400 : 200).end('{}');
    }).listen(0);
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const api = cloudApi({ base, token: async () => 'token' });

    await api.projectPicture('11111111-1111-4111-8111-111111111111', PICTURE);

    expect(seen).toEqual([{ mime: 'image/webp', kind: 'page', hash: 'h1', bytes: 'not-really-webp'.length }]);
    server.close();
  });
});
