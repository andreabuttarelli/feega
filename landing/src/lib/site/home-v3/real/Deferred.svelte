<script lang="ts">
  import { onMount, type Component } from 'svelte';

  type Loaded = { default: Component<any> };

  let { load }: { load: () => Promise<Loaded> } = $props();

  const AHEAD = '800px';

  let Real = $state.raw<Component<any> | null>(null);
  let slot: HTMLElement;

  onMount(() => {
    const watch = new IntersectionObserver(
      async ([entry]) => {
        if (!entry.isIntersecting) {
          return;
        }

        watch.disconnect();
        Real = (await load()).default;
      },
      { rootMargin: AHEAD }
    );

    watch.observe(slot);

    return () => watch.disconnect();
  });
</script>

<div class="slot" bind:this={slot}>
  {#if Real}
    <Real />
  {/if}
</div>

<style>
  .slot {
    width: 100%;
    height: 100%;
    min-height: inherit;
  }
</style>
