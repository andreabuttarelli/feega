<script lang="ts">
  import Paged from './Paged.svelte';
  import type { Section } from './design-groups';

  const FILTERED_COUNT = 30;

  let { items, section }: { items: string[]; section: Section } = $props();
  let filtered = $state(false);
  let extra = $state(0);

  const listed = $derived(filtered ? items.slice(0, FILTERED_COUNT) : [...items, ...Array.from({ length: extra }, (_, at) => `extra${at}`)]);
</script>

<button type="button" data-testid="filter" onclick={() => (filtered = true)}>filter</button>
<button type="button" data-testid="grow" onclick={() => (extra += 1)}>grow</button>

<Paged items={listed} {section} resetKey={filtered ? 'unlinked' : 'all'}>
  {#snippet children(visible)}
    <ul data-paged-grid>
      {#each visible as item (item)}
        <li data-testid="entry">{item}</li>
      {/each}
    </ul>
  {/snippet}
</Paged>
