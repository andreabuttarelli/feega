import { mount } from 'svelte';
import AgentSettings from '../../src/webview/AgentSettings.svelte';
import PeerMessage from '../../src/webview/PeerMessage.svelte';
import { ai } from '../../src/webview/ai-state.svelte';
import { PeerKind } from '../../src/host/ai/transcript';

ai.agents = [
  { id: 'claude', label: 'Claude Code', installed: true, install: '', adapter: false, billing: 'subscription', helpers: true },
  { id: 'codex', label: 'Codex', installed: true, install: '', adapter: false, billing: 'checking', helpers: false },
  { id: 'opencode', label: 'OpenCode', installed: true, install: '', adapter: false, billing: 'by use', helpers: false }
] as never;

const peers = document.getElementById('peers')!;
for (const [name, provider, launched] of [['Read title', 'claude', 'Haiku 5.5, low'], ['Read title', 'codex', 'GPT-5.5, medium']] as const) {
  const slot = document.createElement('div');
  peers.append(slot);
  mount(PeerMessage, { target: slot, props: { from: { slug: name + provider, name, provider, chat: provider, launched }, peer: PeerKind.Reply, text: 'The title is "Plan your launch".', open: true, onopen: () => undefined } });
}
mount(AgentSettings, { target: document.getElementById('settings')!, props: { def: { name: 'Feego', slug: 'feego', role: 'lead', provider: 'claude', instructions: '' } as never, onsave: () => undefined, onremove: () => undefined } });
