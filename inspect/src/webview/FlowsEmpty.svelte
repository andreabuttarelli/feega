<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import { FLOWS_EMPTY_BODY, FLOWS_EMPTY_TITLE, FLOWS_PROMPT } from './flows-ask';

  type Props = { onask: (prompt: string) => void; ondismiss: () => void };

  let { onask, ondismiss }: Props = $props();
</script>

<div class="empty" data-testid="flows-empty">
  <button type="button" class="close" aria-label="Dismiss" title="Dismiss" data-testid="flows-empty-dismiss" onclick={ondismiss}><X size={12} /></button>
  <b>{FLOWS_EMPTY_TITLE}</b>
  <span>{FLOWS_EMPTY_BODY}</span>
  <button type="button" class="ask" data-testid="flows-empty-ask" onclick={() => onask(FLOWS_PROMPT)}>{FLOWS_PROMPT}</button>
</div>

<style>
  .empty {
    position: absolute;
    bottom: 72px;
    left: 16px;
    z-index: 5;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    max-width: 220px;
    padding: 10px 12px;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-panel);
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--ui-text) 10%, transparent),
      0 6px 20px color-mix(in srgb, #000 28%, transparent);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    line-height: 1.35;
  }

  b {
    color: var(--ui-text);
    font-weight: 600;
  }

  .ask {
    padding: 5px 9px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: color-mix(in srgb, var(--ui-accent) 20%, transparent);
    color: var(--ui-accent-text, var(--ui-accent));
    font: inherit;
    font-weight: 500;
    text-align: left;
    cursor: pointer;
  }

  .ask:hover {
    background: color-mix(in srgb, var(--ui-accent) 30%, transparent);
  }

  .close {
    position: absolute;
    top: 6px;
    right: 6px;
    display: grid;
    place-items: center;
    width: 18px;
    height: 18px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-3);
    cursor: pointer;
  }

  .close:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }
</style>
