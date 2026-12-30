import { describe, expect, it } from 'vitest';
import type { Thread } from '../transport/types';
import { joinedSince } from './joined';

const thread = (id: string, over: Partial<Thread> = {}): Thread => ({ id, agent: 'claude', title: '', last: '', updatedAt: 1, running: false, project: 'shop', ...over });

describe('joinedSince', () => {
  it('names an empty chat opened after the list was first read', () => {
    expect(joinedSince([thread('a')], [thread('b'), thread('a')])?.id).toBe('b');
  });

  it('says nothing for the chats already there, or for one that already has messages', () => {
    expect(joinedSince(null, [thread('a')])).toBeNull();
    expect(joinedSince([thread('a')], [thread('a')])).toBeNull();
    expect(joinedSince([thread('a')], [thread('a'), thread('b', { last: 'Done.' })])).toBeNull();
    expect(joinedSince([thread('a')], [thread('a'), thread('b', { parent: 'a' })])).toBeNull();
  });
});
