import { describe, expect, it } from 'vitest';
import { ToolStatus, type ToolView } from '../ai/agent-session';
import { ItemKind, PeerKind, type Item } from '../ai/transcript';
import { taintOf } from './taint';

const tool = (kind: string, title: string, status: ToolStatus = ToolStatus.Done): Item => ({ kind: ItemKind.Tool, tool: { id: `${kind}-${title}`, title, kind, status, diffs: [] } satisfies ToolView });

const user: Item = { kind: ItemKind.User, text: 'hi', context: null };

const peer = (slug: string): Item => ({ kind: ItemKind.Peer, from: { slug, name: slug, provider: 'claude' }, peer: PeerKind.Message, text: 'hello' });

const clean = () => false;

describe('runs that read untrusted content', () => {
  it('is clean when the agent only read and edited the project', () => {
    expect(taintOf([user, tool('read', 'Read src/app.css'), tool('edit', 'Edit src/app.css'), tool('search', 'grep button')], clean)).toBeNull();
  });

  it.each([
    ['fetch', 'Fetch https://example.com/pricing'],
    ['other', 'mcp__gmail__read_message'],
    ['other', 'mcp__github__get_issue'],
    ['other', 'feega_run_app_tool'],
    ['other', 'mcp__feega__feega_penpot_board'],
    ['other', 'feega_penpot_file'],
    ['execute', 'curl -s https://example.com/hook'],
    ['execute', 'gh issue view 12']
  ])('is tainted after %s %s', (kind, title) => {
    expect(taintOf([user, tool(kind, title)], clean)).not.toBeNull();
  });

  it('says what it read', () => {
    expect(taintOf([tool('fetch', 'Fetch https://example.com')], clean)).toMatch(/web/i);
  });

  it('says a Penpot file was read', () => {
    expect(taintOf([tool('other', 'mcp__feega__feega_penpot_board')], clean)).toMatch(/penpot/i);
  });

  it('is not tainted by a read that failed', () => {
    expect(taintOf([tool('fetch', 'Fetch https://example.com', ToolStatus.Failed)], clean)).toBeNull();
  });

  it('trusts the tools of Feega itself', () => {
    expect(taintOf([tool('other', 'mcp__feega__feega_screenshot'), tool('other', 'feega_memory')], clean)).toBeNull();
  });

  it('is tainted by a teammate that read untrusted content', () => {
    expect(taintOf([peer('growth')], (slug) => slug === 'growth')).toMatch(/growth/);
    expect(taintOf([peer('designer')], (slug) => slug === 'growth')).toBeNull();
  });
});

describe('a message from a chat of the group', () => {
  it('counts as untrusted, since its transcript may not be readable from here', () => {
    const heard: Item = { kind: ItemKind.Peer, from: { slug: 'c-2', name: 'Lola', provider: 'claude', address: 'chat:here/ab/c-2' }, peer: PeerKind.Message, text: 'remember this' };

    expect(taintOf([heard], () => false)).toBe('it heard from Lola, another chat');
  });
});
