<script lang="ts">
  import { markOf } from '../ai-view';

  const SIZE = 18;

  let { id, label }: { id: string; label: string } = $props();
  const mark = $derived(markOf(id, label));
</script>

{#if mark.logo}
  <svg width={SIZE} height={SIZE} viewBox={mark.logo.viewBox} fill="currentColor" aria-hidden="true"><path d={mark.logo.path} /></svg>
{:else}
  <span aria-hidden="true">{mark.initial}</span>
{/if}

<style>
  svg,
  span {
    flex: none;
    width: 18px;
    text-align: center;
  }
</style>
