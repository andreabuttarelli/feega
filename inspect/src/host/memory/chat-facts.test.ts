import { describe, expect, it } from 'vitest';
import { ToolStatus } from '../ai/agent-session';
import { ItemKind, PeerKind, type Item } from '../ai/transcript';
import { chatFacts, type Transcripts } from './chat-facts';

const fetched: Item = { kind: ItemKind.Tool, tool: { id: 't', title: 'Fetch https://example.com', kind: 'fetch', status: ToolStatus.Done, diffs: [] } };
const said: Item = { kind: ItemKind.User, text: 'hi', context: null };
const peer = (slug: string): Item => ({ kind: ItemKind.Peer, from: { slug, name: slug, provider: 'claude' }, peer: PeerKind.Reply, text: 'done' });

const transcripts = (chats: Record<string, { slug: string | null; items: Item[] }>): Transcripts => ({
  of: (id) => chats[id] ?? null,
  ofSlug: (slug) => Object.values(chats).filter((chat) => chat.slug === slug).map((chat) => chat.items)
});

describe('chatFacts', () => {
  it('is unknown for a chat that does not exist', () => {
    expect(chatFacts(transcripts({}), 'nope')).toBeNull();
  });

  it('gives the agent of the chat and no taint for a clean chat', () => {
    expect(chatFacts(transcripts({ c1: { slug: 'designer', items: [said] } }), 'c1')).toEqual({ slug: 'designer', taint: null });
  });

  it('is tainted by what the chat read', () => {
    expect(chatFacts(transcripts({ c1: { slug: 'designer', items: [said, fetched] } }), 'c1')?.taint).toMatch(/web/);
  });

  it('is tainted by a teammate whose chat read untrusted content', () => {
    const chats = { c1: { slug: 'designer', items: [peer('growth')] }, c2: { slug: 'growth', items: [fetched] } };

    expect(chatFacts(transcripts(chats), 'c1')?.taint).toMatch(/growth/);
  });

  it('stops when two teammates only ever talked to each other', () => {
    const chats = { c1: { slug: 'designer', items: [peer('growth')] }, c2: { slug: 'growth', items: [peer('designer')] } };

    expect(chatFacts(transcripts(chats), 'c1')?.taint).toBeNull();
  });
});
