import { describe, expect, it } from 'vitest';
import { Hub } from './hub';
import { isAway, readOnly } from './away';
import type { Thread, Transport } from './types';

const thread = (id: string, project: string): Thread => ({ id, agent: 'claude', title: id, last: '', updatedAt: 1, running: false, project });
const source = (id: string, threads: Thread[], project?: string) => ({ id, label: id, project, transport: { listThreads: async () => threads } as unknown as Transport });

describe('chats of other projects on the phone', () => {
  it('knows one by the id the screens use', () => {
    expect(isAway('mac|away:k:c1')).toBe(true);
    expect(isAway('away:k:c1')).toBe(true);
    expect(isAway('mac|c1')).toBe(false);
  });

  it('keeps its own project name under a computer linked to one project', async () => {
    const rows = await new Hub([source('mac', [thread('own', 'x'), thread('away:k:c1', 'shop')], 'site')]).listThreads();

    expect(rows.map((row) => row.project)).toEqual(['site', 'shop']);
  });

  it('hides the saved copy of a chat another connection has live', async () => {
    const rows = await new Hub([source('a', [thread('away:k:c1', 'shop'), thread('away:k:c2', 'shop')]), source('b', [thread('c1', 'shop')])]).listThreads();

    expect(rows.map((row) => row.id).sort()).toEqual(['a|away:k:c2', 'b|c1']);
  });
});

describe('writing in another project', () => {
  it('is closed unless the desktop app can open it', () => {
    expect(readOnly('source|away:k:c1', null)).toBe(true);
    expect(readOnly('source|away:k:c1', { reachable: true })).toBe(false);
    expect(readOnly('c1', null)).toBe(false);
  });
});
