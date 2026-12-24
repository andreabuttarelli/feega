<script lang="ts">
  import type { FaceProps } from './chat-registry.svelte';

  let { def }: FaceProps = $props();
</script>

<div class="face" data-testid="face-first-run" aria-label="First run with {def.name}"></div>

<style>
  .face {
    flex: 1;
    min-height: 0;
  }
</style>
