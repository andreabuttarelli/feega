<script lang="ts">
  import { Tooltip } from 'bits-ui';
  import Plus from '@lucide/svelte/icons/plus';
  import type { AgentDef } from '../agents/agent-def';
  import type { ChatRow } from '../messages';
  import AgentAvatar from './AgentAvatar.svelte';
  import RailTip from './RailTip.svelte';
  import { AgentStatus, lastTitle, statusOf, type Unread } from './agent-status';

  type Props = { defs: AgentDef[]; chats: ChatRow[]; unread: Unread; needsReply: string | null; current: string | null; onpick: (def: AgentDef) => void; onnew: () => void };

  let { defs, chats, unread, needsReply, current, onpick, onnew }: Props = $props();
</script>

<Tooltip.Provider delayDuration={250}>
<div class="agents" data-testid="rail-agents">
  {#each defs as def (def.slug)}
    {@const status = statusOf(def.slug, chats, unread, needsReply)}
    <RailTip label={def.name} detail={lastTitle(def.slug, chats)}>
      <button type="button" class="agent" class:on={current === def.slug} aria-label={def.name} data-testid="rail-agent" data-slug={def.slug} data-status={status} onclick={() => onpick(def)}>
        <AgentAvatar seed={def.slug} provider={def.provider} label={def.provider} size={26} />
        {#if status !== AgentStatus.Idle}<span class="dot {status}" data-testid="agent-dot"></span>{/if}
      </button>
    </RailTip>
  {/each}
  <RailTip label="New agent">
    <button type="button" class="add" aria-label="New agent" data-testid="rail-agent-new" onclick={onnew}><Plus size={14} /></button>
  </RailTip>
</div>
</Tooltip.Provider>

<style>
  .agents {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    width: 100%;
    margin-top: 8px;
    padding-top: 8px;
    border-top: 1px solid var(--ui-divider);
  }

  .agent {
    position: relative;
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-md, 8px);
    background: none;
    cursor: pointer;
  }

  .agent:hover,
  .agent.on {
    background: var(--ui-hover);
  }

  .agent.on {
    box-shadow: inset 0 0 0 1.5px var(--ui-accent);
  }

  .dot {
    position: absolute;
    top: 1px;
    right: 1px;
    width: 9px;
    height: 9px;
    box-sizing: border-box;
    border-radius: 50%;
    border: 1.5px solid var(--ui-panel);
  }

  .dot.working {
    background: var(--ui-accent);
    animation: pulse 1.2s ease-in-out infinite;
  }

  .dot.done {
    background: var(--ui-orange, #ff7a1a);
  }

  .dot.needs-reply {
    background: transparent;
    border: 2px solid var(--ui-orange, #ff7a1a);
  }

  .add {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 1px dashed var(--ui-divider);
    border-radius: var(--ui-radius-md, 8px);
    background: none;
    color: var(--ui-text-3);
    cursor: pointer;
  }

  .add:hover {
    color: var(--ui-text);
    background: var(--ui-hover);
  }

  @keyframes pulse {
    50% {
      opacity: 0.35;
    }
  }
</style>
