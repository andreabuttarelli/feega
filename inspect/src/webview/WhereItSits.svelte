<script lang="ts">
  import Layers from '@lucide/svelte/icons/layers';
  import Breadcrumb from './Breadcrumb.svelte';
  import { showStrip, where } from './layers-strip.svelte';
</script>

{#if where.pick}
  <div class="row" data-testid="where-it-sits">
    <span class="label">where it sits</span>
    <div class="path"><Breadcrumb pick={where.pick} onselect={where.onselect} /></div>
    <button type="button" aria-label="show the layers" title="show the layers" data-testid="where-layers" onclick={() => showStrip(true)}><Layers size={16} /></button>
  </div>
{/if}

<style>
  .row {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 48px;
    padding: 0 8px 0 18px;
    border-radius: 24px;
    background: var(--ui-input);
    color: var(--ui-text);
    font-size: 14px;
  }

  .label {
    flex: none;
    color: var(--ui-text-3);
  }

  .path {
    flex: 1;
    min-width: 0;
  }

  button {
    display: grid;
    flex: none;
    place-items: center;
    width: 34px;
    height: 34px;
    border: 0;
    border-radius: 17px;
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  button:hover {
    background: var(--ui-input-hover);
    color: var(--ui-text);
  }
</style>
