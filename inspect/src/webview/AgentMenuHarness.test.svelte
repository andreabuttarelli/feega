<script lang="ts">
  import { Tooltip } from 'bits-ui';
  import type { AgentDef } from '../agents/agent-def';
  import type { AgentState } from '../agents/agent-state';
  import AgentMenu from './AgentMenu.svelte';

  let { start }: { start: AgentDef[] } = $props();
  let defs = $state(start);

  const set = (slug: string, state: AgentState) => (defs = defs.map((def) => (def.slug === slug ? { ...def, state } : def)));
</script>

<Tooltip.Provider>
  <AgentMenu {defs} chats={[]} found={[]} ignored={[]} needsReply={null} onopen={() => undefined} onstate={set} onimport={() => undefined} onskipimport={() => undefined} onrestore={() => undefined} />
</Tooltip.Provider>
