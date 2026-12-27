<script lang="ts">
</script>

<div class="stack">
  <img class="code" src="/img/figma-sites/code.webp" alt="The index.astro file open in a code editor" width="1520" height="1980" />
  <img class="app" src="/site/hero/design.webp" alt="Feega with an analytics dashboard open and a heading selected, with the Layers and Properties panels beside it" width="2560" height="1680" />
</div>

<style>
  .stack {
    position: relative;
    aspect-ratio: 1.9;
  }

  img {
    display: block;
    border-radius: 12px;
    box-shadow: 0 0 0 1px rgb(255 255 255 / 0.1);
  }

  .code {
    position: absolute;
    top: 0;
    right: 0;
    width: 40%;
    height: 100%;
    object-fit: cover;
    object-position: left top;
  }

  .app {
    position: absolute;
    top: 0;
    left: 0;
    width: 80%;
    height: auto;
    box-shadow:
      0 0 0 1px rgb(255 255 255 / 0.1),
      0 24px 60px rgb(0 0 0 / 0.6);
  }
</style>
