<script lang="ts">
  import Scene from './Scene.svelte';
  import DesignChat from './DesignChat.svelte';
  import DesignCanvas from './DesignCanvas.svelte';
</script>

<Scene id="design" label="design" height={340}>
  <div class="editor">
    <DesignChat />
    <DesignCanvas />
  </div>
</Scene>

<style>
  .editor {
    position: absolute;
    inset: 0;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    background: #101010;
  }

  @media (min-width: 900px) {
    .editor {
      grid-template-columns: 440px 1fr;
      grid-template-rows: 1fr;
    }
  }
</style>
