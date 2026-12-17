<script lang="ts">
  import '$lib/pitch/deck.css';
  import '$lib/pitch/print.css';
  import { PITCH_SLIDES } from '$lib/pitch/slides';
</script>

<svelte:head>
  <title>Feega pitch print</title>
  <meta name="robots" content="noindex, nofollow" />
</svelte:head>

<div class="pitch print">
  {#each PITCH_SLIDES as slide}
    <div class="page">{@html slide}</div>
  {/each}
</div>
