<script lang="ts">
  import { onMount } from 'svelte';
  import tokens from '../../../../../packages/desktop-ui/tokens.css?inline';
  import looks from '../../../../../packages/home-ui/new-project.css?inline';
  import type { Flow } from '../../../../../packages/home-ui/src/new-project/flow';
  import own from './product-stage.css?inline';

  let { flow }: { flow: Flow } = $props();
  let host: HTMLElement;

  onMount(() => {
    const root = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = [tokens.replaceAll(':root', ':host'), looks, own].join('\n');
    root.append(style, flow.view().build());
  });
</script>

<div class="stage" data-testid="product-stage" bind:this={host}></div>

<style>
  .stage {
    position: absolute;
    inset: 0;
    z-index: 22;
  }
</style>
