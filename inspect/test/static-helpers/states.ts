import { mount } from 'svelte';
import AiPanel from '../../src/webview/AiPanel.svelte';
import { ai } from '../../src/webview/ai-state.svelte';
import { ItemKind, PeerKind } from '../../src/host/ai/transcript';

ai.agents = [{ id: 'claude', label: 'Claude Code', installed: true, install: '', adapter: false }] as never;
ai.agent = 'claude';
ai.shown = true;
ai.items = [
  { kind: ItemKind.User, text: 'Review the title and the footer in parallel', context: null },
  { kind: ItemKind.Peer, from: { slug: 'a', name: 'Read title', provider: 'claude', chat: 'a', launched: 'Haiku 5.5, low' }, peer: PeerKind.Reply, text: 'The title is fine.' },
  { kind: ItemKind.Note, text: 'Stopped 1 helper.' },
  { kind: ItemKind.Note, text: 'Read footer was interrupted by a restart and not run again.' },
  { kind: ItemKind.Peer, from: { slug: 'b', name: 'Read footer', provider: 'codex', chat: 'b', launched: 'GPT-5.5, medium' }, peer: PeerKind.Reply, text: 'Continued: the footer links work.' }
] as never;
ai.chats = [
  { id: 'a', agent: 'claude', slug: null, parent: 'p', title: 'Read title', updatedAt: 3, running: true, model: 'Haiku 5.5', effort: 'low' },
  { id: 'b', agent: 'codex', slug: null, parent: 'p', title: 'Read footer', updatedAt: 2, running: false, model: 'GPT-5.5', effort: 'medium', asked: ['GPT-5.5 Pro'] }
] as never;
mount(AiPanel, { target: document.getElementById('app')!, props: { column: true, context: null, tohost: () => undefined, capture: async () => null } });
