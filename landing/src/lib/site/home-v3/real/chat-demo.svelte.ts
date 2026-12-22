import { AiState } from '../../../../../../inspect/src/messages';
import { ItemKind } from '../../../../../../inspect/src/host/ai/transcript';
import { ToolStatus } from '../../../../../../inspect/src/host/ai/agent-session';
import { ChatDetail } from '../../../../../../inspect/src/chat-detail';
import { ai, chatState, type ChatState } from '../../../../../../inspect/src/webview/ai-state.svelte';
import { chatDetail } from '../../../../../../inspect/src/webview/chat-detail.svelte';

export enum Scene {
  Edit = 'edit',
  Attach = 'attach',
  Background = 'background'
}

const STEP_MS = 1300;
const BACKGROUND_STEPS = ['Read tokens.css', 'Read plans.ts', 'Read Pricing.svelte', 'Edit Pricing.svelte', 'Edit Hero.svelte'];
const PROMPT = { kind: ItemKind.User as const, text: 'build the pricing grid', context: null };
const CTA_BEFORE = ['.cta {', '  border-radius: 6px;', '}'].join('\n');
const CTA_AFTER = ['.cta {', '  border-radius: 999px;', '}'].join('\n');

const tool = (id: string, title: string, status: ToolStatus, diffs: { path: string; before: string | null; after: string }[] = []) => ({
  kind: ItemKind.Tool as const,
  tool: { id, title, kind: diffs.length ? 'edit' : 'read', status, diffs }
});

const scenes: Record<Scene, (store: ChatState) => void> = {
  [Scene.Edit]: (store) => {
    store.items = [
      { kind: ItemKind.User, text: 'make the hero cta match the pricing button', context: null },
      tool('read-hero', 'Read Hero.svelte', ToolStatus.Done),
      tool('read-pricing', 'Read Pricing.svelte', ToolStatus.Done),
      tool('edit-hero', 'Edit Hero.svelte', ToolStatus.Done, [{ path: 'src/lib/Hero.svelte', before: CTA_BEFORE, after: CTA_AFTER }]),
      { kind: ItemKind.Agent, text: 'Done. The hero button is a pill.' }
    ];
  },
  [Scene.Attach]: (store) => {
    store.images = true;
    store.draft = 'Match the pricing button on the hero';
  },
  [Scene.Background]: (store) => {
    store.state = AiState.Busy;
    store.items = [PROMPT, tool('step-0', BACKGROUND_STEPS[0], ToolStatus.Running)];
  }
};

const PROVIDER_OF: Record<Scene, string> = {
  [Scene.Edit]: 'codex',
  [Scene.Attach]: 'gemini',
  [Scene.Background]: 'opencode'
};

export function demoChat(scene: Scene): ChatState {
  const store = chatState();
  const provider = PROVIDER_OF[scene];

  ai.agents = [
    { id: 'codex', label: 'your agent', installed: true, install: '', adapter: true },
    { id: 'gemini', label: 'your agent', installed: true, install: '', adapter: true },
    { id: 'opencode', label: 'your agent', installed: true, install: '', adapter: true }
  ] as typeof ai.agents;
  ai.listed = true;
  chatDetail.level = ChatDetail.Full;

  store.agent = provider;
  store.state = AiState.Ready;
  scenes[scene](store);

  return store;
}

export function keepWorking(store: ChatState): () => void {
  let done = 0;

  const advance = () => {
    done = done === BACKGROUND_STEPS.length ? 1 : done + 1;
    const shown = BACKGROUND_STEPS.slice(0, Math.min(done + 1, BACKGROUND_STEPS.length));
    store.items = [PROMPT, ...shown.map((title, at) => tool(`step-${at}`, title, at < done ? ToolStatus.Done : ToolStatus.Running))];
  };

  const timer = setInterval(advance, STEP_MS);

  return () => clearInterval(timer);
}
