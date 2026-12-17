<script lang="ts">
  import type { Snippet } from 'svelte';

  type Props = { count: number; open: boolean; children: Snippet };

  let { count, open = $bindable(), children }: Props = $props();
</script>

<div class="changes" data-testid="changes-button">
  <button type="button" class="trigger" class:on={open} aria-expanded={open} data-testid="changes-trigger" title="Changes" onclick={() => (open = !open)}>{count ? `Changes · ${count}` : 'Changes'}</button>

  {#if open}
    <div class="panel" data-testid="changes-panel">{@render children()}</div>
  {/if}
</div>

<style>
  .changes {
    position: relative;
    flex: none;
  }

  .trigger {
    height: var(--topbar-control-h);
    padding: 0 12px;
    border: 1px solid var(--ui-border, rgba(255, 255, 255, 0.14));
    border-radius: var(--ui-radius-sm);
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
  }

  .trigger.on {
    background: var(--ui-hover, rgb(255 255 255 / 0.08));
  }

  .panel {
    position: absolute;
    top: calc(100% + 8px);
    right: 0;
    z-index: 50;
    width: 360px;
    max-height: min(560px, calc(100vh - 80px));
    overflow: auto;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 12px 32px rgb(0 0 0 / 0.28);
    font-size: 13px;
  }
</style>
