import { describe, expect, it } from 'vitest';
import { DEFAULT_AGENTS, QUICK_ASK_SLUG, agentFromMarkdown, agentToMarkdown, rolePrompt, slugOf, uniqueSlug } from './agent-def';

describe('agent definitions', () => {
  it('ships UX Reviewer, UI Polisher, Copy Editor and Flow Tester', () => {
    expect(DEFAULT_AGENTS.map((agent) => agent.name)).toEqual(['UX Reviewer', 'UI Polisher', 'Copy Editor', 'Flow Tester']);
    DEFAULT_AGENTS.forEach((agent) => {
      expect(agent.role).not.toBe('');
      expect(agent.instructions).not.toBe('');
    });
  });

  it('sends quick asks to the UI Polisher', () => {
    expect(DEFAULT_AGENTS.some((agent) => agent.slug === QUICK_ASK_SLUG && agent.name === 'UI Polisher')).toBe(true);
  });

  it('round-trips through markdown', () => {
    const agent = { slug: 'copy-editor', name: 'Copy Editor', role: 'Tightens the words', provider: 'codex', instructions: 'Cut every filler word.\n\nKeep the tone.' };

    expect(agentFromMarkdown('copy-editor', agentToMarkdown(agent))).toEqual(agent);
  });

  it('refuses a file without a name', () => {
    expect(agentFromMarkdown('x', 'just text')).toBeNull();
  });

  it('builds a slug and keeps it unique', () => {
    expect(slugOf('  My New Agent! ')).toBe('my-new-agent');
    expect(uniqueSlug('Copy Editor', ['copy-editor'])).toBe('copy-editor-2');
  });

  it('builds the role prompt from name, role and instructions', () => {
    const prompt = rolePrompt(DEFAULT_AGENTS[0]);

    expect(prompt).toContain('UX Reviewer');
    expect(prompt).toContain(DEFAULT_AGENTS[0].role);
    expect(prompt).toContain(DEFAULT_AGENTS[0].instructions);
  });
});
