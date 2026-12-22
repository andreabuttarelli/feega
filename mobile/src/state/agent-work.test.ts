import { describe, expect, it } from 'vitest';
import type { Thread } from '../transport/types';
import { workLine } from './agent-work';
import { ChoiceKind } from './new-chat';

const chat = (slug: string | null, over: Partial<Thread> = {}): Thread => ({ id: slug ?? 'x', agent: 'claude', title: 't', last: '', updatedAt: 0, running: false, project: 'p', slug, ...over });

const ask = (slug: string, id: string) => chat(slug, { id, waiting: true });
const team = (key: string) => ({ kind: ChoiceKind.Team, key });
const alone = (key: string) => ({ kind: ChoiceKind.Provider, key });

describe('what an agent is doing in the list', () => {
  it('counts the chats waiting for an answer', () => {
    expect(workLine(team('a'), [ask('a', '1'), ask('a', '2'), chat('b', { waiting: true })])).toBe('2 to answer');
  });

  it('says working when a chat runs and none waits', () => {
    expect(workLine(team('a'), [chat('a', { running: true })])).toBe('working');
  });

  it('puts the answer first when both happen', () => {
    expect(workLine(team('a'), [chat('a', { running: true }), ask('a', '1')])).toBe('1 to answer');
  });

  it('says nothing for an idle agent', () => {
    expect(workLine(team('a'), [chat('a')])).toBeNull();
  });

  it('counts a plain provider by the chats that run alone', () => {
    expect(workLine(alone('claude'), [chat(null, { running: true }), chat('a', { running: true, agent: 'claude' })])).toBe('working');
    expect(workLine(alone('claude'), [chat('a', { running: true })])).toBeNull();
  });
});
