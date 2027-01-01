import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ChatState, type DeskSummary } from '../../../inspect/src/webview/project-menu';
import { deskChats } from './desk';

const project = () => {
  const dir = mkdtempSync(join(tmpdir(), 'feega-desk-chats-'));
  mkdirSync(join(dir, '.feega', 'chats'), { recursive: true });

  return dir;
};

const index = (dir: string, ids: string[]) => {
  const rows = Object.fromEntries(ids.map((id, at) => [id, { id, agent: 'claude', slug: null, title: id, createdAt: at, updatedAt: at }]));
  writeFileSync(join(dir, '.feega', 'chats', 'index.json'), JSON.stringify(rows));
};

describe('desk chats', () => {
  it('marks the chats a project has on the scene from its summary', () => {
    const dir = project();
    index(dir, ['one', 'two']);
    const state = { tabs: [{ id: 'tab-1', dir, name: 'shop' }], recents: [] } as never;
    const summaries: Map<string, DeskSummary> = new Map([['tab-1', { working: false, waiting: 0, chats: ['one'] }]]);
    const rows = deskChats(state, summaries);

    expect(rows.find((row) => row.chat === 'one')?.open).toBe(true);
    expect(rows.find((row) => row.chat === 'two')?.open).toBeUndefined();
    expect(rows[0]?.state).toBe(ChatState.Idle);
  });
});
