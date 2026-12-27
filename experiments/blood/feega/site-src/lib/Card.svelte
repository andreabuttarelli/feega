<script lang="ts">
  import type { Snippet } from 'svelte';
  let { title, children }: { title: string; children: Snippet } = $props();
</script>

<section class="card">
  <h3>{title}</h3>
  {@render children()}
</section>

<style>
  .card { display: flex; flex-direction: column; gap: 8px; padding: 16px; border: 1px solid #d1d5db; border-radius: 8px; background: var(--surface); }
</style>
