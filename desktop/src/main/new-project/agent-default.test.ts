import { describe, expect, it } from 'vitest';
import { defaultAgent } from './agent-default';

const installed = [{ id: 'claude-acp' }, { id: 'opencode' }, { id: 'gemini' }];
const used: Record<string, string[]> = { '/new': [], '/gone': ['codex-acp'], '/old': ['codex-acp', 'opencode', 'claude-acp'] };
const usedIn = (dir: string) => used[dir] ?? [];

describe('the agent of a chat with no project', () => {
  it('is the one already chosen', () => {
    expect(defaultAgent({ chosen: 'gemini', installed, dirs: ['/old'], usedIn })).toBe('gemini');
    expect(defaultAgent({ chosen: 'feega', installed, dirs: ['/old'], usedIn })).toBe('feega');
  });

  it('is the one of the latest chat that still works here', () => {
    expect(defaultAgent({ chosen: null, installed, dirs: ['/new', '/gone', '/old'], usedIn })).toBe('opencode');
    expect(defaultAgent({ chosen: 'codex-acp', installed, dirs: ['/old'], usedIn })).toBe('opencode');
  });

  it('is the first one found when no chat exists', () => {
    expect(defaultAgent({ chosen: null, installed, dirs: [], usedIn })).toBe('claude-acp');
  });

  it('is nobody on a computer without agents', () => {
    expect(defaultAgent({ chosen: null, installed: [], dirs: ['/old'], usedIn })).toBeNull();
  });
});
