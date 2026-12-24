<script lang="ts">
  import { ToHost } from '../messages';
  import CornerCard from './CornerCard.svelte';
  import { toHost } from './host';
  import { lease } from './lease-state.svelte';
  import { stillThereWords } from './still-there-words';

  const words = $derived(lease.seconds === null ? null : stillThereWords(lease.seconds, lease.because));

  const stay = () => {
    lease.seconds = null;
    toHost({ kind: ToHost.Stay });
  };

  const touched = () => {
    if (words?.canStay) {
      stay();
    }
  };
</script>

<svelte:window onpointerdowncapture={touched} onkeydowncapture={touched} />

{#if words}
  <CornerCard label={words.title} testid="still-there" button={words.canStay ? { label: 'Stay', testid: 'still-there-stay', onclick: stay } : null}>
    <b>{words.title}</b> {words.text}
  </CornerCard>
{/if}
