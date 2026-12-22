import { describe, expect, it } from 'vitest';
import { App, Scope, type FoundView } from '../agents/agent-import/found';
import { appsLine, countTitle } from './agent-import-view';

const row = (name: string, app: App, label = app as string, scope = Scope.Repo): FoundView => ({ ref: name, app, appLabel: label, scope, name, description: '', prompt: '' });

describe('agent import view', () => {
  it('titles the count', () => {
    expect(countTitle(1)).toBe('Found 1 agent');
    expect(countTitle(3)).toBe('Found 3 agents');
  });

  it('names the source apps once each', () => {
    const claude = row('a', App.ClaudeCode, 'Claude Code');
    const codex = row('c', App.Codex, 'Codex');
    const cursor = row('d', App.Cursor, 'Cursor');

    expect(appsLine([claude, row('b', App.ClaudeCode, 'Claude Code'), codex])).toBe('Claude Code and Codex');
    expect(appsLine([claude, codex, cursor])).toBe('Claude Code, Codex and Cursor');
    expect(appsLine([claude])).toBe('Claude Code');
  });
});
