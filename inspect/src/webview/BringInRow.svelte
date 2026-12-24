<script lang="ts">
  import DesignLogos from './DesignLogos.svelte';
  import { bring } from './design-bring.svelte';
  import { ImportSource, SOURCE_LABEL } from './import-sources';
</script>

<div class="row" data-testid="bring-in-row">
  <span class="label">bring in a design</span>
  {#each Object.values(ImportSource) as source (source)}
    <button type="button" data-testid="bring-in-{source}" aria-label="Bring in from {SOURCE_LABEL[source]}" onclick={() => bring.open(source)}><DesignLogos {source} /></button>
  {/each}
</div>

<style>
  .row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    margin: 8px 0 0;
    color: var(--ui-text-3);
    font-size: 14px;
  }

  button {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    padding: 0;
    border: 1px solid #2a2a2a;
    border-radius: var(--ui-radius-sm, 10px);
    background: transparent;
    cursor: pointer;
  }

  button:hover {
    background: #1c1c1c;
  }
</style>
