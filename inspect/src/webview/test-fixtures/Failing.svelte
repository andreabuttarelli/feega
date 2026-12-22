<script lang="ts">
  import { untrack } from 'svelte';

  let { where }: { where: string } = $props();
  let clicks = $state(0);
  let echoed = $state(0);
  let broken = $state(false);

  const value = $derived.by(() => {
    if (broken) {
      throw new Error(`no value after ${clicks} clicks`);
    }

    return `value ${clicks}`;
  });

  $effect(() => {
    if (where === 'effect') {
      value;
    }
  });

  $effect(() => {
    echoed = clicks;
  });

  const repair = (reset: () => void) => {
    untrack(() => (broken = false));
    reset();
  };
</script>

<button id="click" onclick={() => (clicks += 1)}>Click</button>
<button id="break" onclick={() => (broken = true)}>Break</button>
{#if where === 'bare'}<p id="area">{value}</p>{/if}
{#if where === 'boundary'}
  <svelte:boundary>
    <p id="area">{value}</p>
    {#snippet failed(_error, reset)}<button id="repair" onclick={() => repair(reset)}>Reload this part</button>{/snippet}
  </svelte:boundary>
{/if}
<i id="rest">{#key clicks}{clicks}{/key}/{#key echoed}{echoed}{/key}</i>
