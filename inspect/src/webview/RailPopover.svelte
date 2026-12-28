<script lang="ts">
  import type { Snippet } from 'svelte';
  import './rail-popover.css';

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

<div class="face-panel rail-popover fmenu" role="dialog" aria-label={label} tabindex="-1" data-testid={testid} bind:this={panel}>
  <div class="fm-group">{@render children()}</div>
</div>
