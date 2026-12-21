import { describe, expect, it } from 'vitest';
import { parseClaudeCode } from './claude-code';
import { EntryKind, Role, countOf } from './turns';

const line = (value: object): string => JSON.stringify(value);

const SESSION = [
  line({ type: 'file-history-snapshot', snapshot: {} }),
  line({ type: 'user', isMeta: true, sessionId: 's-1', cwd: '/work/site', timestamp: '2026-12-01T10:00:00.000Z', message: { role: 'user', content: 'Caveat: local command' } }),
  line({ type: 'user', sessionId: 's-1', cwd: '/work/site', timestamp: '2026-12-01T10:00:01.000Z', message: { role: 'user', content: 'Make the hero heading smaller' } }),
  line({ type: 'assistant', sessionId: 's-1', timestamp: '2026-12-01T10:00:02.000Z', message: { role: 'assistant', content: [{ type: 'thinking', thinking: 'hmm' }] } }),
  line({ type: 'assistant', sessionId: 's-1', timestamp: '2026-12-01T10:00:03.000Z', message: { role: 'assistant', content: [{ type: 'text', text: 'Looking at the hero.' }] } }),
  line({ type: 'assistant', sessionId: 's-1', timestamp: '2026-12-01T10:00:04.000Z', message: { role: 'assistant', content: [{ type: 'tool_use', id: 't1', name: 'Edit', input: { file_path: '/work/site/src/Hero.svelte', old_string: 'h1 { font-size: 4rem }', new_string: 'h1 { font-size: 3rem }' } }] } }),
  line({ type: 'user', sessionId: 's-1', timestamp: '2026-12-01T10:00:05.000Z', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'ok' }] } }),
  line({ type: 'assistant', sessionId: 's-1', timestamp: '2026-12-01T10:00:06.000Z', message: { role: 'assistant', content: [{ type: 'text', text: 'Done, it is 3rem now.' }] } }),
  line({ type: 'user', isSidechain: true, sessionId: 's-1', timestamp: '2026-12-01T10:00:07.000Z', message: { role: 'user', content: 'subagent prompt' } }),
  line({ type: 'user', sessionId: 's-1', timestamp: '2026-12-01T10:00:08.000Z', message: { role: 'user', content: [{ type: 'text', text: 'Thanks' }] } }),
  '{ not json',
  line({ type: 'summary', summary: 'Shrink hero heading', leafUuid: 'x' })
].join('\n');

describe('parseClaudeCode', () => {
  it('reads the session id and the cwd', () => {
    const parsed = parseClaudeCode(SESSION);

    expect(parsed.id).toBe('s-1');
    expect(parsed.cwd).toBe('/work/site');
  });

  it('keeps human text and drops meta, sidechain, tool results and thinking', () => {
    const texts = parseClaudeCode(SESSION).entries.flatMap((entry) => (entry.kind === EntryKind.Say ? [[entry.role, entry.text]] : []));

    expect(texts).toEqual([
      [Role.User, 'Make the hero heading smaller'],
      [Role.Assistant, 'Looking at the hero.'],
      [Role.Assistant, 'Done, it is 3rem now.'],
      [Role.User, 'Thanks']
    ]);
  });

  it('turns Edit calls into edits', () => {
    const edits = parseClaudeCode(SESSION).entries.filter((entry) => entry.kind === EntryKind.Edit);

    expect(edits).toEqual([{ kind: EntryKind.Edit, path: '/work/site/src/Hero.svelte', before: 'h1 { font-size: 4rem }', after: 'h1 { font-size: 3rem }' }]);
  });

  it('counts messages, not tool calls', () => {
    expect(countOf(parseClaudeCode(SESSION))).toBe(4);
  });

  it('titles with the summary, else the first ask', () => {
    expect(parseClaudeCode(SESSION).title).toBe('Shrink hero heading');
    expect(parseClaudeCode(SESSION.split('\n').slice(0, -1).join('\n')).title).toBe('Make the hero heading smaller');
  });

  it('uses the last timestamp as the date', () => {
    expect(parseClaudeCode(SESSION).at).toBe(Date.parse('2026-12-01T10:00:08.000Z'));
  });

  it('skips slash command noise', () => {
    const noise = line({ type: 'user', sessionId: 's', message: { role: 'user', content: '<command-name>/clear</command-name>' } });

    expect(countOf(parseClaudeCode(noise))).toBe(0);
  });
});
