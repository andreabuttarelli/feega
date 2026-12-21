import { describe, expect, it } from 'vitest';
import { cwdOfHead, parseCodex } from './codex';
import { EntryKind, Role, countOf } from './turns';

const line = (value: object): string => JSON.stringify(value);

const message = (role: string, type: string, text: string, timestamp: string) => line({ timestamp, type: 'response_item', payload: { type: 'message', role, content: [{ type, text }] } });

const ROLLOUT = [
  line({ timestamp: '2026-12-02T09:00:00Z', type: 'session_meta', payload: { id: 'c-1', timestamp: '2026-12-02T09:00:00Z', cwd: '/work/site', originator: 'codex_cli', cli_version: '0.1' } }),
  message('user', 'input_text', '<environment_context>\n  <cwd>/work/site</cwd>\n</environment_context>', '2026-12-02T09:00:01Z'),
  message('user', 'input_text', '# AGENTS.md instructions for /work/site', '2026-12-02T09:00:01Z'),
  message('user', 'input_text', 'Add a dark mode toggle', '2026-12-02T09:00:02Z'),
  line({ timestamp: '2026-12-02T09:00:02Z', type: 'event_msg', payload: { type: 'user_message', message: 'Add a dark mode toggle' } }),
  line({ timestamp: '2026-12-02T09:00:03Z', type: 'response_item', payload: { type: 'reasoning', summary: [] } }),
  message('assistant', 'output_text', 'I will add a toggle to the header.', '2026-12-02T09:00:04Z'),
  line({ timestamp: '2026-12-02T09:00:05Z', type: 'response_item', payload: { type: 'custom_tool_call', name: 'apply_patch', call_id: 'k', input: '*** Begin Patch\n*** Update File: src/Header.svelte\n@@\n-a\n+b\n*** Add File: src/theme.ts\n+x\n*** End Patch' } }),
  line({ timestamp: '2026-12-02T09:00:06Z', type: 'response_item', payload: { type: 'function_call_output', call_id: 'k', output: 'ok' } }),
  message('assistant', 'output_text', 'Toggle added.', '2026-12-02T09:00:07Z')
].join('\n');

describe('parseCodex', () => {
  it('reads the id and cwd from the meta line', () => {
    const parsed = parseCodex(ROLLOUT);

    expect(parsed.id).toBe('c-1');
    expect(parsed.cwd).toBe('/work/site');
  });

  it('keeps conversation messages and drops injected context', () => {
    const texts = parseCodex(ROLLOUT).entries.flatMap((entry) => (entry.kind === EntryKind.Say ? [[entry.role, entry.text]] : []));

    expect(texts).toEqual([
      [Role.User, 'Add a dark mode toggle'],
      [Role.Assistant, 'I will add a toggle to the header.'],
      [Role.Assistant, 'Toggle added.']
    ]);
  });

  it('reads files touched by apply_patch', () => {
    const paths = parseCodex(ROLLOUT).entries.flatMap((entry) => (entry.kind === EntryKind.Edit ? [entry.path] : []));

    expect(paths).toEqual(['src/Header.svelte', 'src/theme.ts']);
  });

  it('counts messages and titles with the first ask', () => {
    const parsed = parseCodex(ROLLOUT);

    expect(countOf(parsed)).toBe(3);
    expect(parsed.title).toBe('Add a dark mode toggle');
  });

  it('reads the cwd from the first line alone', () => {
    expect(cwdOfHead(ROLLOUT.split('\n')[0])).toBe('/work/site');
    expect(cwdOfHead('garbage')).toBeNull();
    expect(cwdOfHead(line({ type: 'event_msg', payload: {} }))).toBeNull();
  });
});
