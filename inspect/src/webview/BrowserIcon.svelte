<script lang="ts">
  import type { Browser } from '../messages';

  let { browser, src, size = 14 }: { browser: Browser; src?: string; size?: number } = $props();
</script>

{#if src}
  <img {src} width={size} height={size} alt="" aria-hidden="true" draggable="false" data-browser={browser} />
{:else}
  <span class="blank" style={`width:${size}px;height:${size}px`} data-browser={browser}></span>
{/if}

<style>
  img,
  .blank {
    flex: none;
    object-fit: contain;
  }
</style>
