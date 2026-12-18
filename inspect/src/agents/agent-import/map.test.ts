import { describe, expect, it } from 'vitest';
import { agentFromMarkdown, agentToMarkdown } from '../agent-def';
import { App, Scope, type Found } from './found';
import { toAgentDef } from './map';

const found: Found = { ref: '.claude/agents/reviewer.md', app: App.ClaudeCode, scope: Scope.Repo, name: 'code-reviewer', description: 'Reviews diffs', prompt: 'Review.', model: 'opus', tools: ['Read', 'Grep'] };
const claude = { installed: ['claude'], fallback: 'claude' };

describe('toAgentDef', () => {
  it('references the source and runs on the matching installed provider', () => {
    const def = toAgentDef(found, [], { installed: ['claude', 'codex'], fallback: 'codex' });

    expect(def).toMatchObject({ slug: 'code-reviewer', name: 'code-reviewer', role: 'Reviews diffs', provider: 'claude', instructions: 'Review.', source: '.claude/agents/reviewer.md' });
  });

  it('falls back when the source app is not installed, and says so', () => {
    const def = toAgentDef(found, [], { installed: ['codex'], fallback: 'codex' });

    expect(def.provider).toBe('codex');
    expect(def.note).toContain('codex');
  });

  it('notes the model and tools that Feega does not enforce', () => {
    const def = toAgentDef(found, [], claude);

    expect(def.note).toContain('opus');
    expect(def.note).toContain('Read, Grep');
  });

  it('keeps slugs unique', () => {
    expect(toAgentDef(found, ['code-reviewer'], claude).slug).toBe('code-reviewer-2');
  });

  it('writes no note for a model that inherits', () => {
    expect(toAgentDef({ ...found, model: 'inherit', tools: undefined }, [], claude).note).toBeUndefined();
  });

  it('round-trips source, sync stamp and note through the agent file', () => {
    const def = toAgentDef(found, [], claude);

    expect(agentFromMarkdown(def.slug, agentToMarkdown({ ...def, synced: 'abc' }))).toMatchObject({ source: def.source, note: def.note, synced: 'abc' });
  });
});
