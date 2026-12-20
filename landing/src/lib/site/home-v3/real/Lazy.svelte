<script lang="ts">
  import { onMount, type Component } from 'svelte';
  import Ui from './Ui.svelte';

  type Loaded = { default: Component<any> };

  let { load, props = {}, height, pad = 0 }: { load: () => Promise<Loaded>; props?: Record<string, unknown>; height: number; pad?: number } = $props();

  let Real = $state<Component<any> | null>(null);

  onMount(async () => {
    Real = (await load()).default;
  });
</script>

<div class="slot" inert style:min-height="{height}px">
  <Ui {pad}>
    {#if Real}
      <Real {...props} />
    {/if}
  </Ui>
</div>

<style>
  .slot {
    display: grid;
  }
</style>
