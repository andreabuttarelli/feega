import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LiveProp, Side } from '@feega/live-edit/live-fields';
import { StylingChoice } from '../settings';
import { fileEdits } from './file-edits';
import { gitRepo } from './git-session/git-cli';
import { sessions } from './git-session/sessions';

const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const ENV = { ...process.env, ...IDENTITY };
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim();
const PAGE = '<section class="px-4 py-8"></section>\n';
const PADDING = { at: 'src/Page.svelte:1:1', prop: LiveProp.Padding, side: Side.X, value: '24px', rem: 16 };
const SWARM = '{"agents":["designer"]}\n';

function app() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'feega-edits-settings-')));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ devDependencies: { tailwindcss: '^4.0.0' } }));
  writeFileSync(join(root, 'src/Page.svelte'), PAGE);
  sh(root, 'init', '-q', '-b', 'main');
  sh(root, 'add', '-A');
  sh(root, 'commit', '-q', '-m', 'first');
  const book = sessions({ repo: gitRepo(root, ENV), warn: () => undefined });
  const edits = fileEdits(root, () => StylingChoice.Auto, undefined, undefined, undefined, book);
  const read = (path: string) => readFileSync(join(root, path), 'utf8');

  return { root, edits, read };
}

describe('Feega settings survive Discard and Revert', () => {
  it('Discard all reverts the code and keeps a settings file created in the session', async () => {
    const a = app();
    await a.edits.edit(PADDING);
    await a.edits.agentWrite('.feega/swarm.json', SWARM, 'claude');

    await a.edits.discardSession();

    expect(a.read('src/Page.svelte')).toBe(PAGE);
    expect(a.read('.feega/swarm.json')).toBe(SWARM);
  });

  it('Discard all keeps a settings file the session changed', async () => {
    const a = app();
    mkdirSync(join(a.root, '.feega'));
    writeFileSync(join(a.root, '.feega/swarm.json'), '{}\n');
    writeFileSync(join(a.root, '.feega/swarm.json'), SWARM);
    await a.edits.agentRecord('.feega/swarm.json', '{}\n', SWARM, 'claude');

    await a.edits.discardSession();

    expect(a.read('.feega/swarm.json')).toBe(SWARM);
  });

  it('Revert all keeps the settings file', async () => {
    const a = app();
    await a.edits.agentWrite('.feega/agents/designer.md', '---\nname: Designer\n---\n', 'claude');

    await a.edits.undoKeepingSettings();

    expect(existsSync(join(a.root, '.feega/agents/designer.md'))).toBe(true);
  });

  it('still reverts ordinary new files', async () => {
    const a = app();
    await a.edits.agentWrite('src/new.css', '.a { color: red }\n', 'claude');

    await a.edits.discardSession();

    expect(existsSync(join(a.root, 'src/new.css'))).toBe(false);
  });
});
