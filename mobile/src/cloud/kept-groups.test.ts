import { describe, expect, it } from 'vitest';
import { KeptStatus, type KeptChatRow, type KeptReply } from './kept-chats';
import { fetchGroups } from './kept-groups';

const row = (id: string): KeptChatRow => ({
  id,
  title: id,
  agentName: 'feega',
  machineChat: null,
  createdBy: 'u1',
  updatedAt: '2026-01-01T00:00:00Z',
  pending: 1
});

describe('fetchGroups', () => {
  it('requests all projects in parallel', async () => {
    const started: string[] = [];
    const resolvers = new Map<string, (reply: KeptReply<KeptChatRow[]>) => void>();

    const loading = fetchGroups(
      [
        { id: 'p1', name: 'one' },
        { id: 'p2', name: 'two' }
      ],
      [],
      (project) => {
        started.push(project);

        return new Promise((resolve) => {
          resolvers.set(project, resolve);
        });
      }
    );

    expect(started).toEqual(['p1', 'p2']);
    resolvers.get('p1')!({ status: KeptStatus.Ok, data: [row('c1')] });
    resolvers.get('p2')!({ status: KeptStatus.Ok, data: [row('c2')] });

    expect(await loading).toEqual({
      off: false,
      groups: [
        { project: 'p1', name: 'one', rows: [row('c1')] },
        { project: 'p2', name: 'two', rows: [row('c2')] }
      ]
    });
  });

  it('keeps the previous rows of a project whose request fails', async () => {
    const previous = [{ project: 'p1', name: 'one', rows: [row('kept-1')] }];
    const result = await fetchGroups(
      [
        { id: 'p1', name: 'one' },
        { id: 'p2', name: 'two' }
      ],
      previous,
      async (project) => (project === 'p1' ? { status: KeptStatus.Failed } : { status: KeptStatus.Ok, data: [row('c2')] })
    );

    expect(result).toEqual({
      off: false,
      groups: [
        { project: 'p1', name: 'one', rows: [row('kept-1')] },
        { project: 'p2', name: 'two', rows: [row('c2')] }
      ]
    });
  });
});
