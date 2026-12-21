import { describe, expect, it } from 'vitest';
import { ItemKind } from '../ai/transcript';
import { ToolStatus } from '../ai/agent-session';
import { DEFAULT_EXPIRY_MS, approvalRow, waitText } from './approvals';

const item = {
  kind: ItemKind.Permission as const,
  id: '2',
  tool: { id: 't', title: 'composio GMAIL_SEND_EMAIL', kind: 'other', status: ToolStatus.Pending, diffs: [] },
  options: [
    { id: 'reject', name: 'Reject', allows: false },
    { id: 'allow', name: 'Allow', allows: true }
  ]
};

describe('an approval card', () => {
  it('names the chat, the agent and what it wants to do', () => {
    const row = approvalRow({ chat: 'c1', agent: 'claude', project: 'site', item, openedAt: 1000, ttlMs: DEFAULT_EXPIRY_MS });

    expect(row).toMatchObject({ id: 'c1:2', chat: 'c1', permission: '2', agent: 'claude', project: 'site', allowId: 'allow', denyId: 'reject' });
    expect(row.line).toBe('composio GMAIL_SEND_EMAIL');
  });

  it('expires after the time given, thirty minutes by default', () => {
    expect(DEFAULT_EXPIRY_MS).toBe(30 * 60_000);
    expect(approvalRow({ chat: 'c1', agent: 'claude', project: 'site', item, openedAt: 1000, ttlMs: DEFAULT_EXPIRY_MS }).expiresAt).toBe(1000 + DEFAULT_EXPIRY_MS);
  });

  it('has no allowing id when the agent offered none', () => {
    const row = approvalRow({ chat: 'c1', agent: 'claude', project: 'site', item: { ...item, options: [item.options[0]] }, openedAt: 0, ttlMs: 1 });

    expect(row.allowId).toBeNull();
  });
});

describe('waitText', () => {
  it.each([
    [30_000, '30 seconds'],
    [60_000, '1 minute'],
    [90_000, '2 minutes'],
    [DEFAULT_EXPIRY_MS, '30 minutes']
  ])('says %i ms as %s', (ms, text) => {
    expect(waitText(ms)).toBe(text);
  });
});
