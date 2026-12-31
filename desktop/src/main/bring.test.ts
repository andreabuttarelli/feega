import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type AddressInfo, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nodePorts } from '../../../cli/lib/scaffold/node-ports';
import { Template } from '../../../cli/lib/scaffold/templates';
import { readFirstRequest } from '../../../inspect/src/host/first-request';
import { AcpId } from '../../../inspect/src/host/ai/acp-agents';
import { BringKind, Taken, type BringAsk, type FirstMessage } from '../../../inspect/src/webview/home/bring';
import { Framework } from '../../../packages/home-ui/src/new-project/model';
import type { Catalog } from '../../../packages/library/src/catalog';
import { bringProject, type BringDeps } from './bring';
import { runGit } from './clone';

const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const ADDRESS = 'https://repos.test/you/shop.git';
const catalog = { items: [], tokens: [] } as unknown as Catalog;

let root: string;
let bare: string;
let folder: string;
let opened: string[];
let path: string | undefined;

const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: { ...process.env, ...IDENTITY } });

const deps = (over: Partial<BringDeps> = {}): BringDeps => ({
  documents: folder,
  git: overHttps,
  ports: nodePorts,
  catalog: async () => catalog,
  open: (dir) => (opened.push(dir), { ok: true }),
  ...over
});

const clone = (url = ADDRESS): BringAsk => ({ kind: BringKind.Clone, url, parent: folder });
const overHttps: BringDeps['git'] = (args, ...rest) => runGit(args.map((arg) => (arg === ADDRESS ? bare : arg.replace('protocol.https.allow', 'protocol.file.allow'))), ...rest);

const message = (text: string): FirstMessage => ({ agent: AcpId.Claude, text, images: [{ mimeType: 'image/png', data: 'cGlj' }], files: [{ name: 'brief.txt', data: 'Ymx1ZQ==' }] });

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
const NO_SHELL_SCRIPTS = process.platform === 'win32';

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
      socket.on('error', () => undefined);
      socket.resume();
      control.abort();
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const url = `https://127.0.0.1:${(server.address() as AddressInfo).port}/slow.git`;

    const answer = await bringProject(clone(url), deps({ git: runGit }), () => undefined, control.signal);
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
    const answer = await bringProject(clone(), deps({ git: (args, ...rest) => runGit(args.map((arg) => (arg === ADDRESS ? join(root, 'absent.git') : arg.replace('protocol.https.allow', 'protocol.file.allow'))), ...rest) }), () => undefined, new AbortController().signal);

    expect(answer).toMatchObject({ ok: false, reason: expect.stringMatching(/does not (exist|appear to be a git repository)/) });
    expect(readdirSync(folder)).toEqual([]);
  });

  it.each(['not an address', 'ext::sh -c id', 'ext::sh', '-u/tmp/x', '--upload-pack=id', 'https://host/..', '/etc', '../here', 'file:///etc', 'http://host/a.git', 'git://host/a.git', 'ssh://-oProxyCommand=id/a', 'ssh://-l@host/a', '-oProxyCommand=id@host:a', 'git@-oProxyCommand=id:a', 'git@host:-a', 'fd::3', 'https://you:secret@host/a.git', 'https://token@host/a.git', 'https://host/a\n--config'])('refuses %s', async (url) => {
    const git = vi.fn();

    expect(await bringProject(clone(url), deps({ git }), () => undefined, new AbortController().signal)).toMatchObject({ ok: false, reason: expect.not.stringContaining('secret') });
    expect(git).not.toHaveBeenCalled();
    expect(readdirSync(folder)).toEqual([]);
  });

  it('says so when what it cloned has no web app', async () => {
    const answer = await bringProject(clone(), deps({ open: () => ({ ok: false, reason: 'no web app' }) }), () => undefined, new AbortController().signal);

    expect(answer).toEqual({ ok: false, reason: `${join(folder, 'shop')}: no web app` });
  });
});

describe('a project started from a message', () => {
  const start = (ask: BringAsk, over: Partial<BringDeps> = {}) => bringProject(ask, deps(over), () => undefined, new AbortController().signal);

  it('makes a folder named after the request and leaves the message in it, attachments included', async () => {
    const dir = join(folder, 'site-for-pottery-studio');

    expect(await start({ kind: BringKind.Fresh, parent: folder, first: message('a site for pottery studio') })).toEqual({ ok: true, dir });
    expect(readFirstRequest(dir)).toMatchObject({ request: 'a site for pottery studio', images: [{ data: 'cGlj' }], files: [{ name: 'brief.txt' }] });
    expect(opened).toEqual([dir]);
  });

  it('takes a new name instead of a folder that is there', async () => {
    mkdirSync(join(folder, 'shop'));
    const both = await Promise.all([1, 2].map(() => start({ kind: BringKind.Fresh, parent: folder, first: message('shop') })));

    expect(both.map((one) => one.ok && one.dir).sort()).toEqual([join(folder, 'shop-2'), join(folder, 'shop-3')]);
    expect(readdirSync(join(folder, 'shop'))).toEqual([]);
  });

  it('says why when the folder cannot be made', async () => {
    writeFileSync(join(folder, 'file'), '');

    expect(await start({ kind: BringKind.Fresh, parent: join(folder, 'file'), first: message('shop') })).toMatchObject({ ok: false });
    expect(opened).toEqual([]);
  });

  it('leaves no folder when it does not open', async () => {
    await start({ kind: BringKind.Fresh, parent: folder, first: message('shop') }, { open: () => ({ ok: false, reason: 'gone' }) });

    expect(readdirSync(folder)).toEqual([]);
  });

  it('clones a repository with the message in it, and refuses a folder that is there', async () => {
    const ask: BringAsk = { ...clone(), first: message('make it blue'), taken: Taken.Refuse } as BringAsk;
    const dir = join(folder, 'shop');

    expect(await start(ask)).toEqual({ ok: true, dir });
    expect(readFirstRequest(dir)?.request).toBe('make it blue');
    expect(await start(ask)).toMatchObject({ ok: false, reason: expect.stringContaining('already a folder') });
    expect(existsSync(join(dir, 'package.json'))).toBe(true);
  });

  it('opens a repository that is here as it is, and refuses a folder that is not one', async () => {
    const source = join(root, 'source');

    expect(await start({ kind: BringKind.Local, dir: source, first: null })).toEqual({ ok: true, dir: source });
    expect(await start({ kind: BringKind.Local, dir: source, first: message('hi') }, { isOpen: () => true })).toMatchObject({ ok: false, reason: expect.stringContaining('open already') });
    expect(readFirstRequest(source)).toBeNull();
    expect(await start({ kind: BringKind.Local, dir: folder, first: message('hi') })).toMatchObject({ ok: false, reason: expect.stringContaining('not a repository') });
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

  it.skipIf(NO_SHELL_SCRIPTS)('leaves nothing behind when cancelled while installing, even if npm is slow to stop', async () => {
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

  it.skipIf(NO_SHELL_SCRIPTS)('keeps an empty folder that was there before, and empties it', async () => {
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

  it('makes a design project: a folder with one board named after it, and no request for an agent', async () => {
    const answer = await bringProject({ kind: BringKind.Design, parent: folder, name: 'Spring campaign' }, deps(), () => undefined, new AbortController().signal);

    const dir = join(folder, 'spring-campaign');
    expect(answer).toEqual({ ok: true, dir });
    expect(opened).toEqual([dir]);
    expect(readdirSync(dir)).toEqual(['.feega']);
    expect(JSON.parse(readFileSync(join(dir, '.feega/boards/spring-campaign/board.json'), 'utf8'))).toEqual({ title: 'Spring campaign', items: [] });
  });

  it('removes only its own folder when a design project cannot open', async () => {
    mkdirSync(join(folder, 'spring-campaign'));
    writeFileSync(join(folder, 'spring-campaign', 'mine.txt'), 'mine');

    const answer = await bringProject({ kind: BringKind.Design, parent: folder, name: 'Spring campaign' }, deps({ open: () => ({ ok: false, reason: 'no' }) }), () => undefined, new AbortController().signal);

    expect(answer.ok).toBe(false);
    expect(readdirSync(folder)).toEqual(['spring-campaign']);
    expect(readdirSync(join(folder, 'spring-campaign'))).toEqual(['mine.txt']);
  });
});
