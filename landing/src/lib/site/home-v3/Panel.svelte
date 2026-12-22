<script lang="ts">
  import type { Snippet } from 'svelte';

  let { id, children }: { id: string; children: Snippet } = $props();
</script>

<section class="panel" {id} aria-labelledby="{id}-title">
  {@render children()}
</section>

<style>
  .panel {
    color: var(--site-ink);
  }
</style>
