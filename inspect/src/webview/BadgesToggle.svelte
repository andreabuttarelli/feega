<script lang="ts">
  import Eye from '@lucide/svelte/icons/eye';
  import EyeOff from '@lucide/svelte/icons/eye-off';
  import { BadgeVisibility } from './problem-pins';

  let { visibility, ontoggle }: { visibility: BadgeVisibility; ontoggle: () => void } = $props();

  const shown = $derived(visibility === BadgeVisibility.Shown);
  const label = $derived(shown ? 'Hide checks on the page' : 'Show checks on the page');
</script>

<button type="button" class="badges-toggle" title={label} aria-label={label} aria-pressed={shown} data-testid="badges-toggle" onclick={ontoggle}>
  {#if shown}<Eye size={12} />{:else}<EyeOff size={12} />{/if}
</button>

<style>
  .badges-toggle {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    flex: none;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: transparent;
    color: var(--ui-text-3);
    cursor: pointer;
  }

  .badges-toggle:hover,
  .badges-toggle[aria-pressed='true'] {
    color: var(--ui-text);
  }

  .badges-toggle:hover {
    background: var(--ui-hover, rgba(127, 127, 127, 0.18));
  }
</style>
