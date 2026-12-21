import { describe, expect, it } from 'vitest';
import { agentFromMarkdown, agentToMarkdown } from './agent-def';
import { AgentState, Reach, STATES, allows, parseState, refusalOf } from './agent-state';

const agent = { slug: 'ana', name: 'Ana', role: 'Writes', provider: 'claude', instructions: 'Write.' };

describe('agent states', () => {
  it('Active is in the rail, callable, starts alone and opens', () => {
    expect(STATES[AgentState.Active]).toEqual({ inRail: true, callable: true, startsAlone: true, openable: true });
  });

  it('Hidden leaves the rail but stays callable and keeps its routines', () => {
    expect(STATES[AgentState.Hidden]).toEqual({ inRail: false, callable: true, startsAlone: true, openable: true });
  });

  it('Off is not in the rail, not callable and never starts alone', () => {
    expect(STATES[AgentState.Off]).toEqual({ inRail: false, callable: false, startsAlone: false, openable: true });
  });

  it('no state means Active', () => {
    expect(allows(agent, Reach.InRail)).toBe(true);
    expect(parseState(undefined)).toBe(AgentState.Active);
    expect(parseState('nonsense')).toBe(AgentState.Active);
  });

  it('answers each way of reaching an agent from the table', () => {
    const off = { ...agent, state: AgentState.Off };
    const hidden = { ...agent, state: AgentState.Hidden };

    expect(allows(hidden, Reach.Callable)).toBe(true);
    expect(allows(hidden, Reach.InRail)).toBe(false);
    expect(allows(off, Reach.Callable)).toBe(false);
    expect(allows(off, Reach.StartsAlone)).toBe(false);
    expect(allows(off, Reach.Openable)).toBe(true);
  });

  it('refuses with a clear reply naming the agent', () => {
    expect(refusalOf({ ...agent, state: AgentState.Off }, Reach.Callable)).toBe('Ana is off and not available. Ask the user to turn it on.');
    expect(refusalOf({ ...agent, state: AgentState.Hidden }, Reach.Callable)).toBeNull();
  });

  it('is stored in the agent file and Active writes nothing', () => {
    expect(agentToMarkdown(agent)).not.toContain('state:');
    expect(agentToMarkdown({ ...agent, state: AgentState.Hidden })).toContain('state: hidden\n');
    expect(agentFromMarkdown('ana', agentToMarkdown({ ...agent, state: AgentState.Off }))?.state).toBe(AgentState.Off);
    expect(agentFromMarkdown('ana', agentToMarkdown(agent))).toEqual(agent);
  });
});
