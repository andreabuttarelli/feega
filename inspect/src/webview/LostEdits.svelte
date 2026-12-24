<script lang="ts">
  import CornerCard from './CornerCard.svelte';

  let { lost }: { lost: string[] } = $props();

  let closed = $state(false);
</script>

{#if lost.length > 0 && !closed}
  <CornerCard label="Edits that may be missing" testid="lost-edits" button={{ label: 'OK', testid: 'lost-edits-ok', onclick: () => (closed = true) }}>
    <b>Check your last edits.</b> The connection dropped, so these may be missing: {lost.join(', ')}.
  </CornerCard>
{/if}
