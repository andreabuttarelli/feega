import { describe, expect, it } from 'vitest';
import { DEFAULT_AGENTS, WORK_RULE,QUICK_ASK_SLUG, agentFromMarkdown, agentToMarkdown, rolePrompt, slugOf, uniqueSlug } from './agent-def';

describe('agent definitions', () => {
  it('ships Designer, Developer, SEO & GEO and Growth', () => {
    expect(DEFAULT_AGENTS.map((agent) => agent.name)).toEqual(['Designer', 'Developer', 'SEO & GEO', 'Growth']);
    DEFAULT_AGENTS.forEach((agent) => {
      expect(agent.role).not.toBe('');
      expect(agent.instructions).not.toBe('');
    });
  });

  it('tells Growth to read analytics through the connected apps', () => {
    const growth = DEFAULT_AGENTS.find((agent) => agent.slug === 'growth')!;

    expect(growth.instructions).toContain('Google Analytics');
    expect(growth.instructions).toContain('PostHog');
    expect(growth.instructions).toContain('feega_app_tools find');
  });

  it('sends quick asks to the Designer', () => {
    expect(DEFAULT_AGENTS.some((agent) => agent.slug === QUICK_ASK_SLUG && agent.name === 'Designer')).toBe(true);
  });

  it('round-trips through markdown', () => {
    const agent = { slug: 'growth', name: 'Growth', role: 'Tightens the words', provider: 'codex', instructions: 'Cut every filler word.\n\nKeep the tone.' };

    expect(agentFromMarkdown('growth', agentToMarkdown(agent))).toEqual(agent);
  });

  it('refuses a file without a name', () => {
    expect(agentFromMarkdown('x', 'just text')).toBeNull();
  });

  it('builds a slug and keeps it unique', () => {
    expect(slugOf('  My New Agent! ')).toBe('my-new-agent');
    expect(uniqueSlug('Growth', ['growth'])).toBe('growth-2');
  });

  it('builds the role prompt from name, role and instructions', () => {
    const prompt = rolePrompt(DEFAULT_AGENTS[0]);

    expect(prompt).toContain('Designer');
    expect(prompt).toContain(DEFAULT_AGENTS[0].role);
    expect(prompt).toContain(DEFAULT_AGENTS[0].instructions);
  });

  it('gives every agent the same work rule, with no order to delegate everything', () => {
    DEFAULT_AGENTS.forEach((agent) => {
      const prompt = rolePrompt(agent);

      expect(prompt).toContain(WORK_RULE);
      expect(prompt).not.toMatch(/orchestrator|delegate every/i);
    });
  });

  it('has a small change done at once, in the project, with no plan', () => {
    expect(WORK_RULE).toMatch(/edit the project folder yourself, now/);
    expect(WORK_RULE).toMatch(/No worktree, subagent or plan/);
  });

  it('sends bigger work to a fresh reviewer with the page tools, three faults at most, one round', () => {
    expect(WORK_RULE).toMatch(/fresh reviewer gets the request, the diff and the route, not your reasons/);
    expect(WORK_RULE).toContain('feega_screenshot');
    expect(WORK_RULE).toContain('feega_check');
    expect(WORK_RULE).toMatch(/three faults at most/);
    expect(WORK_RULE).toMatch(/Fix once, no loop/);
    expect(WORK_RULE).toContain('Reviewed by Developer, fixed 2 things');
  });

  it('picks a QA teammate, else a read-only subagent, and adds a Reviewer only after a yes', () => {
    expect(WORK_RULE).toMatch(/a QA teammate, else a read-only subagent/);
    expect(WORK_RULE).toMatch(/offer once to add a Reviewer, only after a yes/);
  });

  it('skips the review when the user is in a hurry, only asks, or the budget is nearly used', () => {
    expect(WORK_RULE).toMatch(/in a hurry, only asks, or the budget is nearly used/);
  });

  it('keeps QA with the Developer, who judges and does not edit when asked to review', () => {
    const developer = DEFAULT_AGENTS.find((agent) => agent.slug === 'developer')!;

    expect(developer.role).toMatch(/QA/);
    expect(developer.instructions).toMatch(/review, judge and name faults; do not edit/);
  });
});
