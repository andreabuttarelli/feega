<script lang="ts">
  import AppHead from '$lib/components/app/AppHead.svelte';
  import type { InternalScope } from '$lib/admin/internal-scope';
  import InternalToggle from './InternalToggle.svelte';
  import RangeFilter from './RangeFilter.svelte';

  type Range = { preset: string; from: string; to: string };
  type Internal = { scope: InternalScope; ready: boolean };

  let { title, range, ranged, keep = '', internal = null }: { title: string; range: Range; ranged: boolean; keep?: string; internal?: Internal | null } = $props();
</script>

<AppHead {title} />

{#if ranged}
  <RangeFilter {range} {keep} />
{/if}

{#if internal}
  <InternalToggle scope={internal.scope} ready={internal.ready} {range} {keep} />
{/if}
