import { describe, expect, it } from 'vitest';
import { ToolStatus } from '../ai/agent-session';
import { allowed } from './wake-agent';

const call = (title: string, input: Record<string, unknown>) => ({ id: '1', title, kind: 'other', status: ToolStatus.Pending, diffs: [], input });

describe('what an automatic run may do with connected apps', () => {
  it.each([
    ['find', call('mcp__feega__feega_app_tools', { action: 'find' })],
    ['read', call('mcp__feega__feega_app_tools', { action: 'read' })],
    ['read through the lean reader', call('mcp__feega__feega_read', { action: 'app_tools.read' })]
  ])('may %s', (_what, tool) => {
    expect(allowed(tool)).toBe(true);
  });

  it.each([
    ['run a tool', call('mcp__feega__feega_app_tools', { action: 'run' })],
    ['run one behind a read', call('mcp__feega__feega_read', { steps: [{ action: 'app_tools.read' }, { action: 'app_tools.run' }] })],
    ['send', call('mcp__feega__feega_outward', { action: 'app_tools.run' })]
  ])('may not %s', (_what, tool) => {
    expect(allowed(tool)).toBe(false);
  });
});
