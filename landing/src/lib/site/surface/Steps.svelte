<script lang="ts">
  import Pixel from '../alternatives/Pixel.svelte';
  import type { PixelIcon } from '../alternatives/pixel';

  let { steps, icons }: { steps: readonly { title: string; body: string }[]; icons: readonly PixelIcon[] } = $props();
</script>

<ol class:four={steps.length === 4}>
  {#each steps as step, i (step.title)}
    <li>
      <span class="art"><Pixel icon={icons[i]} size={9} /></span>
      <span class="label"><em>{i + 1}</em>{step.title}</span>
      <span class="body">{step.body}</span>
    </li>
  {/each}
</ol>

<style>
  ol {
    display: grid;
    gap: 12px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    align-content: start;
    overflow: hidden;
    border-radius: 14px;
    background: #0d0d0d;
  }

  .art {
    display: grid;
    place-items: center;
    height: 150px;
  }

  .label {
    padding: 16px 20px 0;
    font-size: 18px;
    letter-spacing: -0.02em;
  }

  .label em {
    margin-right: 10px;
    color: #c24a14;
    font-family: 'Fragment Mono', monospace;
    font-style: normal;
    font-size: 14px;
  }

  .body {
    padding: 8px 20px 20px;
    color: rgb(255 255 255 / 0.55);
    font-size: 15px;
    line-height: 1.45;
  }

  @media (min-width: 810px) {
    ol {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }

    ol.four {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }
</style>
