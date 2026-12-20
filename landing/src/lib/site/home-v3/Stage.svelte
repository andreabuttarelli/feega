<script lang="ts">
  import type { Snippet } from 'svelte';
  import Backdrop from './Backdrop.svelte';
  import type { Scene } from '../home/dither';

  let { scene, children }: { scene: Scene; children: Snippet } = $props();
</script>

<div class="stage">
  <Backdrop {scene} />
  <div class="content">{@render children()}</div>
</div>

<style>
  .stage {
    position: relative;
    display: grid;
    place-items: center;
    border-radius: 16px;
    overflow: hidden;
    background: #101010;
  }

  .content {
    position: relative;
    display: grid;
    place-items: center;
    width: 100%;
    padding: 20px;
  }

  @media (min-width: 900px) {
    .content {
      padding: 48px;
    }
  }
</style>
