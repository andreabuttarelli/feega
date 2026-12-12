<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import { ai } from './ai-state.svelte';
  import { markOf } from './ai-view';
  import { FLOWS_ASK_LABEL, FLOWS_EMPTY_TITLE, FLOWS_PROMPT, hintAgentOf } from './flows-ask';

  type Props = { onask: (prompt: string) => void; ondismiss: () => void };

  let { onask, ondismiss }: Props = $props();

  const agent = $derived(hintAgentOf(ai.agents, ai.agent));
  const mark = $derived(markOf(agent.id, agent.label));
</script>

<div class="empty" data-testid="flows-empty" data-place="top-center">
  <span class="logo" title={agent.label} aria-label={agent.label} data-testid="flows-empty-logo">
    {#if mark.logo}<svg viewBox={mark.logo.viewBox} width="16" height="16" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d={mark.logo.path} /></svg>{:else}{mark.initial}{/if}
  </span>
  <span class="title">{FLOWS_EMPTY_TITLE}</span>
  <button type="button" class="ask" data-testid="flows-empty-ask" onclick={() => onask(FLOWS_PROMPT)}>{FLOWS_ASK_LABEL}</button>
  <button type="button" class="close" aria-label="Dismiss" title="Dismiss" data-testid="flows-empty-dismiss" onclick={ondismiss}><X size={14} strokeWidth={1.5} /></button>
</div>

<style>
  .empty {
    position: absolute;
    top: 12px;
    left: 50%;
    z-index: 5;
    display: flex;
    align-items: center;
    gap: 10px;
    width: max-content;
    max-width: calc(100% - 24px);
    padding: 4px 4px 4px 12px;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-panel);
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--ui-text) 10%, transparent),
      0 6px 20px color-mix(in srgb, #000 28%, transparent);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    transform: translateX(-50%);
  }

  .logo {
    display: grid;
    place-items: center;
    flex: none;
    color: var(--ui-text);
  }

  .title {
    min-width: 0;
    overflow: hidden;
    color: var(--ui-text);
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ask {
    flex: none;
    padding: 6px 12px;
    border: 0;
    border-radius: var(--ui-radius-md);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }

  .ask:hover {
    filter: brightness(1.1);
  }

  .close {
    display: grid;
    place-items: center;
    flex: none;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-md);
    background: none;
    color: var(--ui-text-3);
    cursor: pointer;
  }

  .close:hover {
    background: color-mix(in srgb, var(--ui-text) 8%, transparent);
    color: var(--ui-text);
  }
</style>
