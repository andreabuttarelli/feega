import { describe, expect, it } from 'vitest';
import type { ChatRow } from '../messages';
import { offWarning } from './agent-switch';

const row = (patch: Partial<ChatRow>): ChatRow => ({ id: 'c1', agent: 'claude' as ChatRow['agent'], slug: 'ana', title: 't', updatedAt: 1, running: false, ...patch });

describe('warning before turning an agent Off', () => {
  it('says nothing for an agent that is idle', () => {
    expect(offWarning('ana', 'Ana', [row({})])).toBeNull();
  });

  it('says the current turn finishes first', () => {
    expect(offWarning('ana', 'Ana', [row({ running: true })])).toBe('Ana is working. Its current turn will finish, then nothing new starts.');
  });

  it('counts queued messages and delegated runs', () => {
    const chats = [row({ running: true, queued: 2 }), row({ id: 'c2', slug: null, parent: 'c1', running: true }), row({ id: 'c3', slug: null, parent: 'c1', running: true })];

    expect(offWarning('ana', 'Ana', chats)).toBe('Ana is working, has 2 queued messages and 2 delegated runs. Its current turn will finish, then nothing new starts.');
  });

  it('ignores other agents', () => {
    expect(offWarning('ana', 'Ana', [row({ slug: 'bo', running: true, queued: 3 })])).toBeNull();
  });
});
