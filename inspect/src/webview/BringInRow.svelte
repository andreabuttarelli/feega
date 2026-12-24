<script lang="ts">
  import DesignLogos from './DesignLogos.svelte';
  import { bring } from './design-bring.svelte';
  import { ImportSource, SOURCE_LABEL } from './import-sources';

  type Props = { onpick?: (source: ImportSource) => void };

  let { onpick = (source) => bring.open(source) }: Props = $props();
</script>

<div class="row" data-testid="bring-in-row">
  {#each Object.values(ImportSource) as source (source)}
    <button type="button" class="chip" data-testid="bring-in-{source}" aria-label="Bring in from {SOURCE_LABEL[source]}" onclick={() => onpick(source)}><DesignLogos {source} size={16} />{SOURCE_LABEL[source]}</button>
  {/each}
</div>

<style>
  .row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    margin: 8px 0 0;
  }

  .chip {
    display: flex;
    align-items: center;
    gap: 8px;
    height: var(--sh-h36);
    padding: 0 16px 0 12px;
    border: 0;
    border-radius: 18px;
    background: #1f1f1f;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--sh-t14);
    cursor: pointer;
  }

  .chip:hover {
    background: var(--sh-raised);
  }
</style>
