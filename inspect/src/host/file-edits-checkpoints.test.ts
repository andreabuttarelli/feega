import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LiveProp, Side } from '@feega/live-edit/live-fields';
import { StylingChoice } from '../settings';
import { fileEdits } from './file-edits';
import { gitRepo } from './git-session/git-cli';
import { SessionState, sessions } from './git-session/sessions';

const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const ENV = { ...process.env, ...IDENTITY };
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim();
const PAGE = '<section class="px-4 py-8"></section>\n';
const PADDING = { at: 'src/Page.svelte:1:1', prop: LiveProp.Padding, side: Side.X, value: '24px', rem: 16 };

function app(git = true) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'feega-edits-session-')));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ devDependencies: { tailwindcss: '^4.0.0' } }));
  writeFileSync(join(root, 'src/Page.svelte'), PAGE);
  if (git) {
    sh(root, 'init', '-q', '-b', 'main');
    sh(root, 'add', '-A');
    sh(root, 'commit', '-q', '-m', 'first');
  }
  const warned: string[] = [];
  const book = sessions({ repo: gitRepo(root, ENV), warn: (text) => warned.push(text) });
  const edits = fileEdits(root, () => StylingChoice.Auto, undefined, undefined, undefined, book);
  const page = () => readFileSync(join(root, 'src/Page.svelte'), 'utf8');
  const refs = () => sh(root, 'for-each-ref', '--format=%(refname)', 'refs/feega/sessions').split('\n').filter(Boolean);

  return { root, edits, book, warned, page, refs };
}

describe('fileEdits with git checkpoints', () => {
  it('records an edit as one commit on the session ref, with the file changed on disk', async () => {
    const a = app();
    const head = sh(a.root, 'rev-parse', 'HEAD');

    const out = await a.edits.edit(PADDING);

    expect(out.ok).toBe(true);
    expect(a.page()).toContain('px-6');
    const [ref] = a.refs();
    expect(sh(a.root, 'rev-list', '--count', `${head}..${ref}`)).toBe('1');
    expect(sh(a.root, 'show', `${ref}:src/Page.svelte`)).toContain('px-6');
    expect(sh(a.root, 'rev-parse', 'HEAD')).toBe(head);
    expect(sh(a.root, 'show', 'HEAD:src/Page.svelte')).toContain('px-4');
    expect(sh(a.root, 'status', '--porcelain')).toBe('M src/Page.svelte');
  });

  it('records the undo and the redo as commits too', async () => {
    const a = app();
    await a.edits.edit(PADDING);
    await a.edits.undo();

    const [ref] = a.refs();
    expect(a.page()).toBe(PAGE);
    expect(sh(a.root, 'log', '--format=%s', ref).split('\n')[0]).toMatch(/^Undo: /);
    expect(sh(a.root, 'show', `${ref}:src/Page.svelte`)).toContain('px-4');

    await a.edits.redo();

    expect(sh(a.root, 'log', '--format=%s', ref).split('\n')[0]).toMatch(/^Redo: /);
    expect(sh(a.root, 'rev-list', '--count', `HEAD..${ref}`)).toBe('3');
  });

  it('records an edit written by an agent through MCP', async () => {
    const a = app();

    await a.edits.agentWrite('src/Page.svelte', '<main></main>\n', 'claude');

    const [ref] = a.refs();
    expect(sh(a.root, 'show', `${ref}:src/Page.svelte`)).toBe('<main></main>');
    expect(sh(a.root, 'log', '--format=%s', '-1', ref)).toContain('agent');
  });

  it('records an edit an agent already wrote to disk', async () => {
    const a = app();
    writeFileSync(join(a.root, 'src/Page.svelte'), '<main></main>\n');

    await a.edits.agentRecord('src/Page.svelte', PAGE, '<main></main>\n', 'claude');

    const [ref] = a.refs();
    expect(sh(a.root, 'show', `${ref}:src/Page.svelte`)).toBe('<main></main>');
    expect(sh(a.root, 'show', `${ref}~1:src/Page.svelte`)).toContain('px-4');
  });

  it('discards the whole session back to its start and records it', async () => {
    const a = app();
    await a.edits.edit(PADDING);
    await a.edits.edit({ ...PADDING, side: Side.Y, value: '8px', rem: 16 });

    const out = await a.edits.discardSession();

    expect(out.ok).toBe(true);
    expect(a.page()).toBe(PAGE);
    expect(sh(a.root, 'status', '--porcelain')).toBe('');
    const [ref] = a.refs();
    expect(sh(a.root, 'log', '--format=%s', '-1', ref)).toBe('Discard all');
    expect(await a.book.view()).toMatchObject({ files: 0, canApply: false });
  });

  it('lets Undo bring a discarded session back', async () => {
    const a = app();
    await a.edits.edit(PADDING);
    await a.edits.discardSession();

    await a.edits.undo();

    expect(a.page()).toContain('px-6');
  });

  it('discards a file Feega created by removing it, and keeps the work of the user', async () => {
    const a = app();
    writeFileSync(join(a.root, 'src/Page.svelte'), `${PAGE}<!-- mine -->\n`);
    await a.edits.edit(PADDING);
    await a.edits.agentWrite('src/new.css', '.a { color: red }\n', 'claude');

    await a.edits.discardSession();

    expect(a.page()).toBe(`${PAGE}<!-- mine -->\n`);
    expect(() => readFileSync(join(a.root, 'src/new.css'))).toThrow();
  });

  it('applies the edits onto the branch', async () => {
    const a = app();
    await a.edits.edit(PADDING);

    const out = await a.book.apply();

    expect(out).toMatchObject({ ok: true, committed: ['src/Page.svelte'] });
    expect(sh(a.root, 'show', 'HEAD:src/Page.svelte')).toContain('px-6');
    expect((await a.book.view()).state).toBe(SessionState.Applied);
  });

  it('keeps today behaviour, with one warning, outside a git repository', async () => {
    const a = app(false);

    const first = await a.edits.edit(PADDING);
    await a.edits.undo();
    await a.edits.redo();

    expect(first.ok).toBe(true);
    expect(a.page()).toContain('px-6');
    expect(a.warned).toHaveLength(1);
  });
});
