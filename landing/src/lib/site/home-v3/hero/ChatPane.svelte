<script lang="ts">
  import AiPanel from '../../../../../../inspect/src/webview/AiPanel.svelte';
  import { ai, chatState } from '../../../../../../inspect/src/webview/ai-state.svelte';
  import { AiState } from '../../../../../../inspect/src/messages';
  import { chatDetail } from '../../../../../../inspect/src/webview/chat-detail.svelte';
  import { ChatDetail } from '../../../../../../inspect/src/chat-detail';
  import type { AcpId } from '../../../../../../inspect/src/host/ai/acp-agents';
  import { AGENT, isWorking, itemsAt } from './demo';
  import type { Frame } from './timeline';

  let { frame }: { frame: Frame } = $props();

  const store = chatState();
  const PROVIDER = 'gemini' as AcpId;

  ai.agents = [{ id: PROVIDER, label: 'your agent', installed: true, install: '', adapter: true }];
  store.agent = PROVIDER;
  chatDetail.level = ChatDetail.Full;

  const itemsKey = $derived(JSON.stringify(itemsAt(frame)));
  const working = $derived(isWorking(frame));

  $effect(() => {
    store.items = JSON.parse(itemsKey);
  });

  $effect(() => {
    store.state = working ? AiState.Busy : AiState.Idle;
  });
</script>

<div class="pane" data-testid="hero-chat" inert>
  <AiPanel {store} title={AGENT.name} seed={AGENT.slug} slug={AGENT.slug} context={null} tohost={() => undefined} capture={async () => null} />
</div>

<style>
  .pane {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    pointer-events: none;
    user-select: none;
  }
</style>
