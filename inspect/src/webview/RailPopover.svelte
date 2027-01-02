<script lang="ts">
  import type { Snippet } from 'svelte';

  type Props = { label: string; testid: string; onclose: () => void; children: Snippet };

  let { label, testid, onclose, children }: Props = $props();

  let panel = $state<HTMLDivElement | null>(null);

  function close() {
    (document.activeElement as HTMLElement | null)?.blur();
    onclose();
  }

  $effect(() => panel?.focus());
</script>

<svelte:window onpointerdown={(event) => !panel?.contains(event.target as Node) && close()} onkeydown={(event) => event.key === 'Escape' && close()} />

<div class="fm-kit fmenu" role="dialog" aria-label={label} tabindex="-1" data-testid={testid} bind:this={panel}>
  {@render children()}
</div>

<style>
  .fmenu {
    position: fixed;
    z-index: 90;
    bottom: 12px;
    left: calc(var(--rail-now, 0px) + 4px);
    width: min(var(--pop-w, 340px), calc(100vw - var(--rail-now, 0px) - 8px));
    max-height: calc(100vh - 24px);
    box-sizing: border-box;
    padding: 8px;
    overflow-y: auto;
    border-radius: var(--sh-r-menu);
    background: var(--sh-card);
    box-shadow: var(--sh-shadow);
    outline: none;
  }
</style>
