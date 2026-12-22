<script lang="ts">
  import type { Entered } from '../host/agent-runs/entry';

  let { entered, onback, oncompare }: { entered: Entered | null; onback: () => void; oncompare?: () => void } = $props();
</script>

{#if entered}
  <div class="border" data-testid="worktree-border" aria-hidden="true"></div>
  <div class="label" data-testid="worktree-label" role="status">
    <span>{entered.following ? `Following ${entered.agent}` : `${entered.agent} · worktree ${entered.label}`}</span>
    {#if oncompare}<button type="button" data-testid="worktree-compare" onclick={oncompare}>Compare with main</button>{/if}
    <button type="button" data-testid="worktree-back" onclick={onback}>Back to main</button>
  </div>
{/if}

<style>
  .border {
    position: fixed;
    inset: 0;
    z-index: 900;
    border: 3px solid var(--ui-accent);
    pointer-events: none;
  }

  .label {
    position: fixed;
    top: 0;
    left: 50%;
    z-index: 901;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 2px 6px 2px 12px;
    transform: translateX(-50%);
    border-radius: 0 0 var(--ui-radius-md) var(--ui-radius-md);
    background: var(--ui-accent);
    color: var(--ui-accent-fg, #fff);
    font-size: var(--ui-text-xs);
    font-weight: 600;
  }

  button {
    padding: 1px 8px;
    border: 1px solid currentColor;
    border-radius: var(--ui-radius-md);
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
</style>
