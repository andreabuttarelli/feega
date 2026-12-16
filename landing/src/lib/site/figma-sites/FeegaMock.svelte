<script lang="ts">
  import { FIGMA_SITES_COMPARE } from './index';
</script>

<div class="stack">
  <img class="code" src="/img/figma-sites/code.webp" alt="The imported index.astro file open in a code editor" width="1520" height="960" />
  <img class="app" src="/site/hero/design.webp" alt={FIGMA_SITES_COMPARE.alt} width="2560" height="1680" />
</div>

<style>
  .stack {
    position: relative;
    padding-right: 14%;
  }

  img {
    display: block;
    height: auto;
    border-radius: 12px;
  }

  .code {
    position: absolute;
    top: 0;
    right: 0;
    width: 46%;
    box-shadow: 0 0 0 1px rgb(255 255 255 / 0.08);
  }

  .app {
    position: relative;
    width: 86%;
    box-shadow:
      0 0 0 1px rgb(255 255 255 / 0.1),
      0 24px 60px rgb(0 0 0 / 0.6);
  }
</style>
