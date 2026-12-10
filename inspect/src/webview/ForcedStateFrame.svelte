<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import { PageStateChoice, labelOf } from './page-states';

  type Props = { active: PageStateChoice; onreset: () => void };

  let { active, onreset }: Props = $props();
</script>

{#if active !== PageStateChoice.Default}
  <div class="forced-frame" data-testid="forced-state-frame">
    <span class="forced-label" data-testid="forced-state-label">Showing: {labelOf(active)}<button type="button" class="forced-reset" title="Back to Default" aria-label="Back to Default" data-testid="forced-state-reset" onclick={onreset}><X size={11} /></button></span>
  </div>
{/if}

<style>
  .forced-frame {
    position: absolute;
    inset: 0;
    z-index: 5;
    border: 1px solid var(--ui-accent);
    pointer-events: none;
  }

  .forced-label {
    position: absolute;
    top: 0;
    left: 50%;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 20px;
    padding: 0 4px 0 8px;
    transform: translateX(-50%);
    border-radius: 0 0 var(--ui-radius-sm) var(--ui-radius-sm);
    background: var(--ui-accent);
    color: #fff;
    font-size: var(--ui-text-sm);
    white-space: nowrap;
    pointer-events: auto;
  }

  .forced-reset {
    display: grid;
    place-items: center;
    width: 16px;
    height: 16px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: inherit;
    cursor: pointer;
  }

  .forced-reset:hover {
    background: rgb(255 255 255 / 0.25);
  }
</style>
