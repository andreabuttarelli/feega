<script lang="ts">
  import './fragment.css';

  const INDENT_PX = 12;

  const LAYERS = [
    { name: 'section', depth: 0, component: false, picked: false },
    { name: 'Card', depth: 1, component: true, picked: false },
    { name: 'div', depth: 2, component: false, picked: false },
    { name: 'Button', depth: 3, component: true, picked: true },
    { name: 'span', depth: 4, component: false, picked: false }
  ];
</script>

<div class="fr">
  <ul>
    {#each LAYERS as layer (layer.name)}
      <li class="row" class:on={layer.picked} style:padding-left="{8 + layer.depth * INDENT_PX}px">
        <span class="glyph" class:component={layer.component}></span>
        <span class="grow" class:comp={layer.component}>{layer.name}</span>
        {#if layer.picked}<span class="badge">hover</span>{/if}
      </li>
    {/each}
  </ul>
</div>

<style>
  .row {
    height: 26px;
  }

  .glyph {
    flex: none;
    width: 9px;
    height: 9px;
    border: 1.5px solid currentColor;
    border-radius: 2px;
    opacity: 0.6;
  }

  .glyph.component {
    border-color: var(--ui-accent);
    transform: rotate(45deg) scale(0.85);
    opacity: 1;
  }

  .comp {
    color: var(--ui-accent);
  }

  .on .comp {
    color: #fff;
  }

  .on .glyph.component {
    border-color: #fff;
  }

  .badge {
    padding: 0 5px;
    border-radius: 4px;
    background: rgb(255 255 255 / 0.2);
    font-size: 10px;
  }
</style>
