import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AgentEventKind, ToolStatus } from '../../ai/agent-session';
import { appendRecord, eventsOf, lastOf, readRecords } from './run-log';

const logIn = () => join(mkdtempSync(join(tmpdir(), 'rl-')), 'c.jsonl');

const text = (value: string) => ({ kind: AgentEventKind.Text as const, text: value });

const asked = { kind: AgentEventKind.Permission as const, id: '1', tool: { id: 't', title: 'Write', kind: 'edit', status: ToolStatus.Pending, diffs: [] }, options: [] };

describe('the run log', () => {
  it('replays records in order after the point a reader has already seen', () => {
    const path = logIn();
    appendRecord(path, { n: 1, event: text('a') });
    appendRecord(path, { n: 2, event: text('b') });
    appendRecord(path, { n: 3, event: text('c') });

    expect(eventsOf(readRecords(path, 1)).map((record) => record.n)).toEqual([2, 3]);
    expect(lastOf(path)).toBe(3);
  });

  it('reads nothing from a log that does not exist', () => {
    expect(readRecords(join(tmpdir(), 'no-such-run.jsonl'), 0)).toEqual([]);
  });

  it('skips a half-written last line', () => {
    const path = logIn();
    appendRecord(path, { n: 1, event: text('a') });
    writeFileSync(path, `${JSON.stringify({ n: 1, event: text('a') })}\n{"n":2,"ev`);

    expect(readRecords(path, 0).map((record) => record.n)).toEqual([1]);
  });

  it('leaves out a permission that was answered before the replay', () => {
    const path = logIn();
    appendRecord(path, { n: 1, event: asked });
    appendRecord(path, { n: 2, answered: '1' });
    appendRecord(path, { n: 3, event: text('after') });

    expect(eventsOf(readRecords(path, 0)).map((record) => record.n)).toEqual([3]);
  });

  it('keeps a permission nobody answered yet', () => {
    const path = logIn();
    appendRecord(path, { n: 1, event: asked });

    expect(eventsOf(readRecords(path, 0)).map((record) => record.event.kind)).toEqual([AgentEventKind.Permission]);
  });
});
