<script lang="ts">
  import BranchChip from '../real/BranchChip.svelte';
  import ChatColumn from '../../../../../../inspect/src/webview/ChatColumn.svelte';
  import { ai, chatState } from '../../../../../../inspect/src/webview/ai-state.svelte';
  import { AiState } from '../../../../../../inspect/src/messages';
  import { chatDetail } from '../../../../../../inspect/src/webview/chat-detail.svelte';
  import { ChatDetail } from '../../../../../../inspect/src/chat-detail';
  import type { AcpId } from '../../../../../../inspect/src/host/ai/acp-agents';
  import { AGENT, isWorking, itemsAt } from './demo';
  import type { Frame } from './timeline';

  let { frame, project }: { frame: Frame; project: string } = $props();

  const store = chatState();
  const PROVIDER = 'gemini' as AcpId;

  ai.agents = [{ id: PROVIDER, label: 'your agent', installed: true, install: '', adapter: true }];
  ai.listed = true;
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

{#snippet branch()}
  <BranchChip />
{/snippet}

<ChatColumn def={AGENT} {store} {project} {branch} folders={[]} context={null} tohost={() => undefined} capture={async () => null} />
