import { describe, expect, it } from 'vitest';
import { DEFAULT_AGENTS, ORCHESTRATOR_RULE, QUICK_ASK_SLUG, agentFromMarkdown, agentToMarkdown, rolePrompt, slugOf, uniqueSlug } from './agent-def';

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

  it('makes every agent an orchestrator that builds through subagents in their own worktrees', () => {
    DEFAULT_AGENTS.forEach((agent) => {
      const prompt = rolePrompt(agent);

      expect(prompt).toContain(ORCHESTRATOR_RULE);
      expect(prompt).toContain('subagent');
      expect(prompt).toContain('worktree');
    });
  });
});
