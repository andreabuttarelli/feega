import { describe, expect, it } from 'vitest';
import type { CloudComment } from '../host/cloud-api';
import { HandoffKind } from '../host/session-prompt';
import type { ChangeRow } from '../messages';
import { handoffLines } from './session-handoff';

const comment = (over: Partial<CloudComment> = {}): CloudComment => ({
  id: 'c1',
  sessionId: 's1',
  authorId: 'u1',
  authorName: 'Ada',
  body: 'Shorter',
  selector: 'h1',
  sourceFile: 'src/App.tsx',
  sourceLine: 10,
  sourceCol: 1,
  parentId: null,
  createdAt: '2026-12-14T10:00:00Z',
  resolvedAt: null,
  resolvedBy: null,
  ...over
});

const row: ChangeRow = { id: 1, at: 'src/App.tsx:30:1', prop: 'padding', value: '24px', was: '16px', scope: '', files: ['src/App.tsx'], time: 2, selector: 'section', page: '/' };

describe('handoffLines', () => {
  it('keeps open comments and drops resolved ones', () => {
    const lines = handoffLines([row], [comment(), comment({ id: 'c2', body: 'Done', resolvedAt: '2026-12-14T11:00:00Z' })], '/');

    expect(lines.map((line) => line.kind)).toEqual([HandoffKind.Style, HandoffKind.Comment]);
    expect(lines[1]).toMatchObject({ at: 'src/App.tsx:10:1', value: 'Shorter', page: '/' });
  });
});
