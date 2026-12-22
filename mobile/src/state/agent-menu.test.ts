import { describe, expect, it } from 'vitest';
import { AgentState, type Thread } from '../transport/types';
import { SEARCH_FROM, Toggle, afterToggle, groupsOf, offAsk } from './agent-menu';

const def = (slug: string, state?: AgentState) => ({ slug, name: slug, role: 'role', provider: 'claude', state });

const chat = (slug: string | null, over: Partial<Thread> = {}): Thread => ({ id: slug ?? 'x', agent: 'claude', title: 't', last: '', updatedAt: 0, running: false, project: 'p', slug, ...over });

describe('the agents menu', () => {
  it('lists Active first, then Hidden, then Off, each under its label', () => {
    const groups = groupsOf([def('a', AgentState.Off), def('b'), def('c', AgentState.Hidden), def('d', AgentState.Active)], '');

    expect(groups.map((group) => [group.label, group.agents.map((each) => each.slug)])).toEqual([
      [null, ['b', 'd']],
      ['Hidden', ['c']],
      ['Off', ['a']]
    ]);
  });

  it('filters by name and role, and drops empty groups', () => {
    const groups = groupsOf([def('designer'), { ...def('dev', AgentState.Off), role: 'writes code' }], 'code');

    expect(groups.map((group) => [group.label, group.agents.map((each) => each.slug)])).toEqual([['Off', ['dev']]]);
  });

  it('searches from more than ten agents', () => {
    expect(SEARCH_FROM).toBe(10);
  });

  it('hides and shows with the eye, turns off and on with the power', () => {
    expect(afterToggle(AgentState.Active, Toggle.Eye)).toBe(AgentState.Hidden);
    expect(afterToggle(AgentState.Hidden, Toggle.Eye)).toBe(AgentState.Active);
    expect(afterToggle(AgentState.Active, Toggle.Power)).toBe(AgentState.Off);
    expect(afterToggle(AgentState.Off, Toggle.Power)).toBe(AgentState.Active);
  });
});

describe('turning an agent off while it works', () => {
  it('asks nothing of an idle agent', () => {
    expect(offAsk('designer', [chat('designer')])).toBeNull();
  });

  it('asks when a chat is running, has queued messages or delegated runs', () => {
    expect(offAsk('designer', [chat('designer', { running: true })])).toBe('Working now. Turn off after this reply?');
    expect(offAsk('designer', [chat('designer', { queued: 2 })])).toBe('2 queued. Turn off after this reply?');
    expect(offAsk('designer', [chat('designer', { id: 'p' }), chat(null, { id: 'k', running: true, parent: 'p' })])).toBe('1 delegated. Turn off after this reply?');
  });

  it('ignores the chats of other agents', () => {
    expect(offAsk('designer', [chat('developer', { running: true })])).toBeNull();
  });
});
