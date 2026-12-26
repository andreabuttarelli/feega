import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type AddressInfo, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nodePorts } from '../../../cli/lib/scaffold/node-ports';
import { Template } from '../../../cli/lib/scaffold/templates';
import { BringKind, type BringAsk } from '../../../inspect/src/webview/home/bring';
import { Framework } from '../../../packages/home-ui/src/new-project/model';
import type { Catalog } from '../../../packages/library/src/catalog';
import { bringProject, type BringDeps } from './bring';
import { runGit } from './clone';

const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const catalog = { items: [], tokens: [] } as unknown as Catalog;

let root: string;
let bare: string;
let folder: string;
let opened: string[];
let path: string | undefined;

const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: { ...process.env, ...IDENTITY } });

const deps = (over: Partial<BringDeps> = {}): BringDeps => ({
  documents: folder,
  git: runGit,
  ports: nodePorts,
  catalog: async () => catalog,
  open: (dir) => (opened.push(dir), { ok: true }),
  ...over
});

const clone = (url = bare): BringAsk => ({ kind: BringKind.Clone, url, parent: folder });
const template = (): BringAsk => ({ kind: BringKind.Template, template: Template.Blank, framework: Framework.ReactVite, name: 'My Shop', parent: folder });

const fakeNpm = (script: string) => {
  const bin = join(root, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'npm'), `#!/bin/sh\n${script}\n`);
  chmodSync(join(bin, 'npm'), 0o755);
  process.env.PATH = `${bin}${delimiter}${path}`;
};

const SLOW_TO_DIE = `trap '' TERM\nsleep 10 &\ntrap 'sleep 0.3; mkdir -p node_modules; touch node_modules/late; exit 1' TERM\necho started\nwait\nwait`;

const PROMPT_MS = 6000;

const cancelledAtFirstLine = async (ask: BringAsk) => {
  const control = new AbortController();
  const answer = await bringProject(ask, deps(), () => control.abort(), control.signal);
  await new Promise((done) => setTimeout(done, 500));

  return answer;
};

beforeEach(() => {
  path = process.env.PATH;
  root = mkdtempSync(join(tmpdir(), 'feega-bring-'));
  folder = join(root, 'projects');
  mkdirSync(folder);
  const source = join(root, 'source');
  mkdirSync(source);
  writeFileSync(join(source, 'package.json'), '{}');
  git(source, 'init', '-q', '-b', 'main');
  git(source, 'add', '-A');
  git(source, 'commit', '-q', '-m', 'first');
  bare = join(root, 'shop.git');
  git(root, 'clone', '-q', '--bare', source, bare);
  opened = [];
});

afterEach(() => {
  process.env.PATH = path;
  rmSync(root, { recursive: true, force: true });
});

describe('cloning a repository', () => {
  it('clones into the folder, says how it goes and opens it', async () => {
    const lines = vi.fn();
    const dir = join(folder, 'shop');

    expect(await bringProject(clone(), deps(), lines, new AbortController().signal)).toEqual({ ok: true, dir });
    expect(existsSync(join(dir, 'package.json'))).toBe(true);
    expect(opened).toEqual([dir]);
    expect(lines).toHaveBeenCalled();
  });

  it('leaves nothing behind when cancelled', async () => {
    expect(await cancelledAtFirstLine(clone())).toEqual({ ok: false, reason: 'cancelled' });
    expect(readdirSync(folder)).toEqual([]);
    expect(opened).toEqual([]);
  });

  it('ends a clone from a server that never answers, helpers included', async () => {
    const control = new AbortController();
    let hung: Promise<unknown> | undefined;
    const server = createServer((socket: Socket) => {
      hung = new Promise((done) => socket.on('close', done));
      socket.resume();
      control.abort();
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/slow.git`;

    const answer = await bringProject(clone(url), deps(), () => undefined, control.signal);
    await hung;
    server.close();

    expect(answer).toEqual({ ok: false, reason: 'cancelled' });
    expect(readdirSync(folder)).toEqual([]);
  }, PROMPT_MS);

  it('never deletes a folder that was there before', async () => {
    mkdirSync(join(folder, 'shop'));
    writeFileSync(join(folder, 'shop', 'mine.txt'), 'mine');
    const control = new AbortController();
    control.abort();
    await bringProject(clone(), deps(), () => undefined, control.signal);

    expect(readdirSync(join(folder, 'shop'))).toEqual(['mine.txt']);
  });

  it('says why git failed and leaves nothing behind', async () => {
    const answer = await bringProject(clone(join(root, 'absent.git')), deps(), () => undefined, new AbortController().signal);

    expect(answer).toMatchObject({ ok: false, reason: expect.stringContaining('does not exist') });
    expect(readdirSync(folder)).toEqual([]);
  });

  it.each(['not an address', 'ext::sh -c id', '-u/tmp/x', 'https://host/..'])('refuses %s', async (url) => {
    expect(await bringProject(clone(url), deps(), () => undefined, new AbortController().signal)).toEqual({ ok: false, reason: 'that is not a repository address' });
    expect(readdirSync(folder)).toEqual([]);
  });

  it('says so when what it cloned has no web app', async () => {
    const answer = await bringProject(clone(), deps({ open: () => ({ ok: false, reason: 'no web app' }) }), () => undefined, new AbortController().signal);

    expect(answer).toEqual({ ok: false, reason: `${join(folder, 'shop')}: no web app` });
  });
});

describe('a project from a template', () => {
  it('writes it, installs it and opens it', async () => {
    fakeNpm('exit 0');
    const dir = join(folder, 'my-shop');

    expect(await bringProject(template(), deps(), () => undefined, new AbortController().signal)).toEqual({ ok: true, dir });
    expect(existsSync(join(dir, 'package.json'))).toBe(true);
    expect(opened).toEqual([dir]);
  });

  it('leaves nothing behind when cancelled while installing, even if npm is slow to stop', async () => {
    fakeNpm(SLOW_TO_DIE);
    const control = new AbortController();
    const before = Date.now();
    const answer = await bringProject(template(), deps(), (line) => line === 'started' && control.abort(), control.signal);
    await new Promise((done) => setTimeout(done, 500));

    expect(Date.now() - before).toBeLessThan(PROMPT_MS);
    expect(answer).toEqual({ ok: false, reason: 'cancelled' });
    expect(readdirSync(folder)).toEqual([]);
    expect(opened).toEqual([]);
  });

  it('keeps an empty folder that was there before, and empties it', async () => {
    fakeNpm(SLOW_TO_DIE);
    mkdirSync(join(folder, 'my-shop'));
    const control = new AbortController();
    await bringProject(template(), deps(), (line) => line === 'started' && control.abort(), control.signal);
    await new Promise((done) => setTimeout(done, 500));

    expect(readdirSync(folder)).toEqual(['my-shop']);
    expect(readdirSync(join(folder, 'my-shop'))).toEqual([]);
  });

  it('touches nothing in a folder that has files', async () => {
    mkdirSync(join(folder, 'my-shop'));
    writeFileSync(join(folder, 'my-shop', 'mine.txt'), 'mine');
    const answer = await bringProject(template(), deps(), () => undefined, new AbortController().signal);

    expect(answer).toMatchObject({ ok: false, reason: expect.stringContaining('already has files') });
    expect(readdirSync(join(folder, 'my-shop'))).toEqual(['mine.txt']);
  });
});
