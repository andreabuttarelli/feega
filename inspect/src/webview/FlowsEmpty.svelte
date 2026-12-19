<script lang="ts">
  import { ai } from './ai-state.svelte';
  import { markOf } from './ai-view';
  import { AGENT_FLOWS_ASK_LABEL, AGENT_FLOWS_PROMPT, FLOWS_ASK_LABEL, FLOWS_EMPTY_TITLE, FLOWS_PROMPT, hintAgentOf } from './flows-ask';

  type Props = { onask: (prompt: string) => void };

  let { onask }: Props = $props();

  const agent = $derived(hintAgentOf(ai.agents, ai.agent));
  const mark = $derived(markOf(agent.id, agent.label));
</script>

<div class="empty" data-testid="flows-empty" data-place="center">
  <span class="logo" title={agent.label} aria-label={agent.label} data-testid="flows-empty-logo">
    {#if mark.logo}<svg viewBox={mark.logo.viewBox} width="16" height="16" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d={mark.logo.path} /></svg>{:else}{mark.initial}{/if}
  </span>
  <span class="title">{FLOWS_EMPTY_TITLE}</span>
  <button type="button" class="ask" data-testid="flows-empty-ask" onclick={() => onask(FLOWS_PROMPT)}>{FLOWS_ASK_LABEL}</button>
  <button type="button" class="ask secondary" data-testid="flows-ask-agent" onclick={() => onask(AGENT_FLOWS_PROMPT)}>{AGENT_FLOWS_ASK_LABEL}</button>
</div>

<style>
  .empty {
    position: absolute;
    top: 50%;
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
    transform: translate(-50%, -50%);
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

  .ask.secondary {
    background: var(--ui-input);
    color: var(--ui-text);
  }


</style>
