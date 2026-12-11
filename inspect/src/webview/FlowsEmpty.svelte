<script lang="ts">
  import { FLOWS_EMPTY_BODY, FLOWS_EMPTY_TITLE, FLOWS_PROMPT } from './flows-ask';

  type Props = { onask: (prompt: string) => void };

  let { onask }: Props = $props();
</script>

<div class="empty" data-testid="flows-empty">
  <b>{FLOWS_EMPTY_TITLE}</b>
  <span>{FLOWS_EMPTY_BODY}</span>
  <button type="button" data-testid="flows-empty-ask" onclick={() => onask(FLOWS_PROMPT)}>{FLOWS_PROMPT}</button>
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
    max-width: 320px;
    padding: 12px 14px;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-panel);
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--ui-text) 10%, transparent),
      0 6px 20px color-mix(in srgb, #000 28%, transparent);
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
  }

  b {
    color: var(--ui-text);
    font-weight: 600;
  }

  button {
    padding: 6px 10px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: color-mix(in srgb, var(--ui-accent) 20%, transparent);
    color: var(--ui-accent-text, var(--ui-accent));
    font: inherit;
    font-weight: 500;
    text-align: left;
    cursor: pointer;
  }

  button:hover {
    background: color-mix(in srgb, var(--ui-accent) 30%, transparent);
  }
</style>
