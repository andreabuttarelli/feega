import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runnerOf } from '../git-runner';
import { joinChanges } from './join';
import { toDrop } from './prune';
import { retitle } from './retitle';
import { Reason, goBack, listCheckpoints, makeCheckpoint } from './snapshot';
import { Lang, Who, editTitle, plainTitle } from './titles';
import { undoOne } from './undo-one';
import { pauseDue, PAUSE_MS } from './policy';

const git = runnerOf('git');
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8' });
const WORDS = { title: 'T', line: 'L', reason: Reason.ByHand };

let dir: string;

const state = (cwd: string) => ['rev-parse HEAD', 'symbolic-ref HEAD', 'status --porcelain', 'stash list', 'write-tree', 'config --list'].map((cmd) => { try { return sh(cwd, ...cmd.split(' ')); } catch { return 'none'; } }).join('|');

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'ck-test-'));
  sh(dir, 'init', '-q', '-b', 'main');
  sh(dir, 'config', 'user.email', 'a@b.c');
  sh(dir, 'config', 'user.name', 'A');
  writeFileSync(join(dir, 'a.txt'), 'one');
  writeFileSync(join(dir, '.gitignore'), 'ignored.txt\n');
  sh(dir, 'add', '.');
  sh(dir, 'commit', '-q', '-m', 'init');
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('checkpoints', () => {
  it('non tocca ramo, indice, HEAD, status, stash', async () => {
    writeFileSync(join(dir, 'a.txt'), 'two');
    writeFileSync(join(dir, 'new.txt'), 'n');
    const before = state(dir);
    const made = await makeCheckpoint(git, dir, WORDS);
    expect(made?.created).toBe(true);
    expect(state(dir)).toBe(before);
  });

  it('include i file nuovi, esclude ignorati e segreti', async () => {
    writeFileSync(join(dir, 'new.txt'), 'n');
    writeFileSync(join(dir, 'ignored.txt'), 'x');
    writeFileSync(join(dir, '.env'), 'KEY=1');
    mkdirSync(join(dir, '.ssh'));
    writeFileSync(join(dir, '.ssh', 'id_rsa'), 'k');
    const made = await makeCheckpoint(git, dir, WORDS);
    const files = sh(dir, 'ls-tree', '-r', '--name-only', made!.checkpoint.tree).split('\n');
    expect(files).toContain('new.txt');
    expect(files).not.toContain('ignored.txt');
    expect(files).not.toContain('.env');
    expect(files).not.toContain('.ssh/id_rsa');
  });

  it('niente da salvare: nessun checkpoint nuovo', async () => {
    await makeCheckpoint(git, dir, WORDS);
    const again = await makeCheckpoint(git, dir, WORDS);
    expect(again?.created).toBe(false);
    expect((await listCheckpoints(git, dir)).length).toBe(1);
  });

  it('cartella senza git: null e nessun git init', async () => {
    const bare = mkdtempSync(join(tmpdir(), 'ck-bare-'));
    expect(await makeCheckpoint(git, bare, WORDS)).toBeNull();
    expect(() => readFileSync(join(bare, '.git'))).toThrow();
    rmSync(bare, { recursive: true, force: true });
  });

  it('torna indietro, ne fa uno prima, e si annulla', async () => {
    const first = await makeCheckpoint(git, dir, { ...WORDS, title: 'First' });
    writeFileSync(join(dir, 'a.txt'), 'changed');
    writeFileSync(join(dir, 'extra.txt'), 'e');
    const back = await goBack(git, dir, first!.checkpoint);
    expect(readFileSync(join(dir, 'a.txt'), 'utf8')).toBe('one');
    expect(() => readFileSync(join(dir, 'extra.txt'))).toThrow();
    const undo = (await listCheckpoints(git, dir)).find((one) => one.ref === back!.undo.ref)!;
    await goBack(git, dir, undo);
    expect(readFileSync(join(dir, 'a.txt'), 'utf8')).toBe('changed');
    expect(readFileSync(join(dir, 'extra.txt'), 'utf8')).toBe('e');
  });
});

describe('undo di una modifica', () => {
  it('rifiuta se una modifica successiva tocca lo stesso file', async () => {
    const file = join(dir, 'a.txt');
    writeFileSync(file, 'later');
    const step = [{ full: file, before: 'one', after: 'two' }];
    const out = await undoOne(step);
    expect(out.ok).toBe(false);
    expect(readFileSync(file, 'utf8')).toBe('later');
  });

  it('annulla quando il file è com\'era dopo', async () => {
    const file = join(dir, 'a.txt');
    writeFileSync(file, 'two');
    expect((await undoOne([{ full: file, before: 'one', after: 'two' }])).ok).toBe(true);
    expect(readFileSync(file, 'utf8')).toBe('one');
  });
});

const change = (id: number, prop: string, time: number, extra: Record<string, unknown> = {}) => ({ id, at: 'a.tsx:1:1', prop, value: '20px', scope: 's', files: ['a.tsx'], time, ...extra });

describe('unione e titoli', () => {
  it('unisce modifiche a mano vicine sullo stesso elemento', () => {
    const out = joinChanges([
      { change: change(1, 'font-size', 100, { selector: 'h1' }), who: Who.You },
      { change: change(2, 'font-size', 160, { selector: 'h1' }), who: Who.You }
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].ids).toEqual([1, 2]);
  });

  it('non unisce oltre la finestra o con autori diversi', () => {
    const far = joinChanges([
      { change: change(1, 'font-size', 100, { selector: 'h1' }), who: Who.You },
      { change: change(2, 'font-size', 600_000, { selector: 'h1' }), who: Who.You }
    ]);
    expect(far).toHaveLength(2);
    const mixed = joinChanges([
      { change: change(1, 'font-size', 100, { selector: 'h1' }), who: Who.You },
      { change: change(2, 'font-size', 110, { selector: 'h1' }), who: Who.Feego }
    ]);
    expect(mixed).toHaveLength(2);
  });

  it('titolo dalla tabella, senza AI', () => {
    expect(editTitle({ prop: 'font-size', value: '32px', was: '24px', selector: 'h1' })).toBe('Title bigger');
    expect(editTitle({ prop: 'color', value: 'red', selector: 'button.cta' })).toBe('Button colour');
    expect(editTitle({ prop: 'font-size', value: '32px', was: '24px', selector: 'h1' }, Lang.It)).toBe('Titolo più grande');
    expect(editTitle({ prop: 'z-index', value: '3' })).toBeNull();
  });

  it('titolo semplice da pagine e file, mai un nome di file', () => {
    expect(plainTitle(['/pricing'], ['src/a.tsx'])).toBe('Changes on pricing');
    expect(plainTitle([], ['src/a.tsx'])).not.toMatch(/\.tsx|\//);
  });

  it('un solo giro all\'agente, e senza permesso nessuna chiamata', async () => {
    const items = [{ id: 'x', diff: 'd', pages: [], files: ['a.ts'] }, { id: 'y', diff: 'd', pages: ['/'], files: ['b.ts'] }];
    let calls = 0;
    const ask = async () => { calls++; return '[{"id":"x","title":"Softer cards","line":"Rounder corners."},{"id":"y","title":"src/b.ts","line":""}]'; };
    const done = await retitle(items, ask, { allowed: true, speaks: 'hello' });
    expect(calls).toBe(1);
    expect(done.x.title).toBe('Softer cards');
    expect(done.y.title).not.toBe('src/b.ts');
    calls = 0;
    await retitle(items, ask, { allowed: false, speaks: 'hello' });
    expect(calls).toBe(0);
  });
});

describe('quando e quanti', () => {
  it('pausa di 10 minuti con modifiche, mai mentre un agente scrive', () => {
    const base = { lastChangeAt: 0, lastCheckpointAt: null, now: PAUSE_MS, agentWriting: false };
    expect(pauseDue(base)).toBe(true);
    expect(pauseDue({ ...base, agentWriting: true })).toBe(false);
    expect(pauseDue({ ...base, lastCheckpointAt: 1 })).toBe(false);
    expect(pauseDue({ ...base, now: PAUSE_MS - 1 })).toBe(false);
  });

  it('tiene gli ultimi 50 poi uno al giorno', () => {
    const DAY = 86_400_000;
    const now = 100 * DAY;
    const all = Array.from({ length: 80 }, (_, i) => ({ ref: `r${i}`, commit: '', tree: '', title: '', line: '', reason: '', at: now - i * 3_600_000 }));
    const drop = toDrop(all, now);
    expect(drop.length).toBeLessThan(30);
    expect(drop.every((one) => all.indexOf(one) >= 50)).toBe(true);
  });
});
