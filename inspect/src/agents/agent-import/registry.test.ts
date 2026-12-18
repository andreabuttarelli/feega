import { describe, expect, it } from 'vitest';
import { isRepoSource, watchedBases } from './registry';
import { Scope } from './found';

describe('registry', () => {
  it('recognises the repo paths that hold agent definitions', () => {
    expect(['.claude/agents/a.md', '.codex/agents/a.toml', '.github/agents/a.agent.md', 'AGENTS.md', '.roomodes'].every(isRepoSource)).toBe(true);
  });

  it('ignores everything else', () => {
    expect(['src/a.md', '.claude/settings.json', '.claude/agents/a.txt', 'docs/AGENTS.md'].some(isRepoSource)).toBe(false);
  });

  it('lists the user folders to watch, never a config or credentials folder', () => {
    const bases = watchedBases(Scope.User);

    expect(bases).toContain('.claude/agents');
    expect(bases.filter((base) => !/(agents?|prompts|recipes|microagents)$/.test(base))).toEqual([]);
  });
});
