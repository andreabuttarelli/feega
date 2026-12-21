import { describe, expect, it } from 'vitest';
import { AgentEventKind, ToolStatus, type AgentEvent, type ToolView } from '../ai/agent-session';
import { activityOf } from './activity';

const tool = (over: Partial<ToolView>): AgentEvent => ({ kind: AgentEventKind.Tool, tool: { id: 't1', title: 'Edit src/routes/pricing/+page.svelte', kind: 'edit', status: ToolStatus.Running, diffs: [], ...over } });

describe('activityOf', () => {
  it('names the worktree, the step and the file relative to it', () => {
    const found = activityOf('chat-1', '/trees/a', tool({ paths: ['/trees/a/src/routes/pricing/+page.svelte'] }), 100);

    expect(found).toEqual({ chat: 'chat-1', path: '/trees/a', what: 'Edit src/routes/pricing/+page.svelte', file: 'src/routes/pricing/+page.svelte', route: '/pricing', at: 100, done: false });
  });

  it('takes the file from the diff when the tool names no path', () => {
    const found = activityOf('c', '/trees/a', tool({ diffs: [{ path: 'index.html', before: '', after: '' }] }), 1);

    expect(found?.file).toBe('index.html');
  });

  it('has no route for a file that is not a page', () => {
    expect(activityOf('c', '/trees/a', tool({ paths: ['/trees/a/src/lib/util.ts'] }), 1)?.route).toBeNull();
  });

  it('marks a finished step done', () => {
    expect(activityOf('c', '/trees/a', tool({ status: ToolStatus.Done }), 1)?.done).toBe(true);
  });

  it('keeps a tool without a file as a step with no file', () => {
    const found = activityOf('c', '/trees/a', tool({ title: 'npm test', kind: 'execute' }), 1);

    expect(found).toMatchObject({ what: 'npm test', file: null, route: null });
  });

  it('ignores a file outside the worktree', () => {
    expect(activityOf('c', '/trees/a', tool({ paths: ['/elsewhere/x.html'] }), 1)?.file).toBeNull();
  });

  it('ignores events that are not tools', () => {
    expect(activityOf('c', '/trees/a', { kind: AgentEventKind.Text, text: 'hi' }, 1)).toBeNull();
  });

  it('cuts a long title', () => {
    expect(activityOf('c', '/trees/a', tool({ title: 'x'.repeat(300) }), 1)?.what.length).toBeLessThanOrEqual(80);
  });
});
