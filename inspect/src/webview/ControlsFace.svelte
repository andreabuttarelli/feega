<script lang="ts">
  import type { FaceProps } from './chat-registry.svelte';

  let { def }: FaceProps = $props();
</script>

<div class="face" data-testid="face-controls" aria-label="Controls for {def.name}"></div>

<style>
  .face {
    flex: 1;
    min-height: 0;
  }
</style>
