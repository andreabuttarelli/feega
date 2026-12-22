<script lang="ts">
  import GitBranch from '@lucide/svelte/icons/git-branch';
  import RailTip from './RailTip.svelte';

  let { open, ontoggle }: { open: boolean; ontoggle: () => void } = $props();
</script>

{#snippet button()}
  <button type="button" class:on={open} aria-label="Branches and worktrees" data-testid="rail-branches" onclick={ontoggle}><GitBranch size={16} /></button>
{/snippet}

{#if open}
  {@render button()}
{:else}
  <RailTip label="Branches and worktrees">{@render button()}</RailTip>
{/if}

<style>
  button {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-md, 8px);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  button:hover,
  button.on {
    background: var(--ui-input);
    color: var(--ui-text);
  }
</style>
