import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AcpId } from '../ai/acp-agents';
import { listSessions, loadSession } from './list';
import { ImportSource, claudeDirOf } from './sources';

const line = (value: object): string => JSON.stringify(value);

const claude = (id: string, cwd: string, ask: string): string =>
  [line({ type: 'user', sessionId: id, cwd, timestamp: '2026-12-01T10:00:00Z', message: { role: 'user', content: ask } }), line({ type: 'assistant', sessionId: id, timestamp: '2026-12-01T10:00:01Z', message: { role: 'assistant', content: [{ type: 'text', text: `Re: ${ask}` }] } })].join('\n');

const codex = (id: string, cwd: string, ask: string): string =>
  [
    line({ timestamp: '2026-12-02T09:00:00Z', type: 'session_meta', payload: { id, cwd } }),
    line({ timestamp: '2026-12-02T09:00:01Z', type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: ask }] } }),
    line({ timestamp: '2026-12-02T09:00:02Z', type: 'response_item', payload: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Sure.' }] } })
  ].join('\n');

const PROJECT = '/work/my.site';

let home = '';

const put = (path: string, text: string, mtime?: number) => {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, text);
  mtime && utimesSync(path, mtime, mtime);
};

const claudeAt = (cwd: string, name: string) => join(home, '.claude', 'projects', claudeDirOf(cwd), `${name}.jsonl`);

const codexAt = (day: string, name: string) => join(home, '.codex', 'sessions', '2026', '12', day, `rollout-2026-12-${day}T09-00-00-${name}.jsonl`);

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'import-home-'));
});

afterEach(() => rmSync(home, { recursive: true, force: true }));

describe('claudeDirOf', () => {
  it('encodes every non alphanumeric character as a dash', () => {
    expect(claudeDirOf('/Users/ada/.config/my site')).toBe('-Users-ada--config-my-site');
  });
});

describe('listSessions', () => {
  it('lists Claude Code sessions of this project only, newest first', async () => {
    put(claudeAt(PROJECT, 'old'), claude('old', PROJECT, 'First thing'), 1_000);
    put(claudeAt(PROJECT, 'new'), claude('new', PROJECT, 'Second thing'), 2_000);
    put(claudeAt('/work/other', 'elsewhere'), claude('elsewhere', '/work/other', 'Other project'));

    const rows = (await listSessions({ home, cwd: PROJECT })).map((one) => one.row);

    expect(rows.map((row) => [row.id, row.title, row.count, row.source, row.agent])).toEqual([
      ['new', 'Second thing', 2, ImportSource.ClaudeCode, AcpId.Claude],
      ['old', 'First thing', 2, ImportSource.ClaudeCode, AcpId.Claude]
    ]);
  });

  it('drops a Claude session whose recorded cwd is another folder with the same encoding', async () => {
    put(claudeAt(PROJECT, 'clash'), claude('clash', '/work/my/site', 'Not mine'));

    expect(await listSessions({ home, cwd: PROJECT })).toEqual([]);
  });

  it('lists Codex rollouts filtered by the cwd in the session meta', async () => {
    put(codexAt('02', 'a'), codex('a', PROJECT, 'Mine'));
    put(codexAt('03', 'b'), codex('b', '/work/other', 'Not mine'));
    put(codexAt('04', 'c'), codex('c', `${PROJECT}/`, 'Mine too'));

    const rows = (await listSessions({ home, cwd: PROJECT })).map((one) => one.row);

    expect(rows.map((row) => [row.id, row.title, row.source, row.agent]).sort()).toEqual([
      ['a', 'Mine', ImportSource.Codex, AcpId.Codex],
      ['c', 'Mine too', ImportSource.Codex, AcpId.Codex]
    ]);
  });

  it('merges both sources, newest first', async () => {
    put(claudeAt(PROJECT, 'cc'), claude('cc', PROJECT, 'Claude ask'), 1_000);
    put(codexAt('02', 'cx'), codex('cx', PROJECT, 'Codex ask'), 3_000);

    expect((await listSessions({ home, cwd: PROJECT })).map((one) => one.row.id)).toEqual(['cx', 'cc']);
  });

  it('skips sessions without messages', async () => {
    put(claudeAt(PROJECT, 'empty'), line({ type: 'file-history-snapshot' }));

    expect(await listSessions({ home, cwd: PROJECT })).toEqual([]);
  });

  it('returns nothing when the agents were never used', async () => {
    expect(await listSessions({ home, cwd: PROJECT })).toEqual([]);
  });

  it('never writes to the agent folders', async () => {
    put(claudeAt(PROJECT, 'x'), claude('x', PROJECT, 'Ask'), 1_000);
    const file = claudeAt(PROJECT, 'x');
    const before = (await import('node:fs')).statSync(file).mtimeMs;

    await listSessions({ home, cwd: PROJECT });

    expect((await import('node:fs')).statSync(file).mtimeMs).toBe(before);
  });
});

describe('loadSession', () => {
  it('parses the file the list pointed at', async () => {
    put(claudeAt(PROJECT, 'one'), claude('one', PROJECT, 'Ask'));
    const [found] = await listSessions({ home, cwd: PROJECT });

    expect((await loadSession(found)).entries).toHaveLength(2);
  });
});
