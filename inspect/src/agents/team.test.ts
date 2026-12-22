import { describe, expect, it } from 'vitest';
import { DEFAULT_AGENTS, rolePrompt } from './agent-def';
import { AgentState } from './agent-state';
import { Refusal, TEAM_LIMITS, vet, type Run } from './team';

const polisher = DEFAULT_AGENTS.find((agent) => agent.slug === 'designer')!;
const run = (messages = 0): Run => ({ messages, stopped: false });

describe('the team in the role prompt', () => {
  it('leaves an Off agent out and keeps a Hidden one', () => {
    const team = DEFAULT_AGENTS.map((agent) => (agent.slug === 'growth' ? { ...agent, state: AgentState.Off } : agent.slug === 'developer' ? { ...agent, state: AgentState.Hidden } : agent));
    const prompt = rolePrompt(polisher, team);

    expect(prompt).not.toContain('Growth (growth');
    expect(prompt).toContain('Developer (developer');
  });

  it('lists every other agent with name, slug, role and provider', () => {
    const prompt = rolePrompt(polisher, DEFAULT_AGENTS);

    expect(prompt).toContain('Your team');
    expect(prompt).toContain('Growth (growth, claude): Works on real analytics data');
    expect(prompt).toContain('Developer (developer, claude)');
  });

  it('leaves the agent itself out of the list', () => {
    expect(rolePrompt(polisher, DEFAULT_AGENTS)).not.toContain('(designer, claude)');
  });

  it('says how to reach a teammate', () => {
    expect(rolePrompt(polisher, DEFAULT_AGENTS)).toContain('feega_team message');
  });

  it('says nothing about a team when the agent works alone', () => {
    expect(rolePrompt(polisher, [polisher])).toBe(rolePrompt(polisher));
    expect(rolePrompt(polisher)).not.toContain('Your team');
  });
});

describe('who may message whom', () => {
  it('lets a first message through', () => {
    expect(vet({ chain: ['designer'], to: 'growth', run: run(), blocked: false })).toBeNull();
  });

  it('refuses an agent messaging itself', () => {
    expect(vet({ chain: ['designer'], to: 'designer', run: run(), blocked: false })).toBe(Refusal.Self);
  });

  it('refuses a message back along the chain', () => {
    expect(vet({ chain: ['designer', 'growth'], to: 'designer', run: run(), blocked: false })).toBe(Refusal.Cycle);
  });

  it('refuses a hop past the depth limit', () => {
    const chain = Array.from({ length: TEAM_LIMITS.maxDepth + 1 }, (_, at) => `agent-${at}`);

    expect(vet({ chain, to: 'someone-new', run: run(), blocked: false })).toBe(Refusal.Depth);
    expect(vet({ chain: chain.slice(1), to: 'someone-new', run: run(), blocked: false })).toBeNull();
  });

  it('refuses a message past the per-turn limit', () => {
    expect(vet({ chain: ['a'], to: 'b', run: run(TEAM_LIMITS.maxMessages - 1), blocked: false })).toBeNull();
    expect(vet({ chain: ['a'], to: 'b', run: run(TEAM_LIMITS.maxMessages), blocked: false })).toBe(Refusal.Budget);
  });

  it('refuses once the user stopped the chain', () => {
    expect(vet({ chain: ['a'], to: 'b', run: { ...run(), stopped: true }, blocked: false })).toBe(Refusal.Stopped);
  });

  it('refuses a wait that would block on itself', () => {
    expect(vet({ chain: ['a'], to: 'b', run: run(), blocked: true })).toBe(Refusal.Deadlock);
  });
});
