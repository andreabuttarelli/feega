<script lang="ts">
  import Blocks from '@lucide/svelte/icons/blocks';
  import RailTip from './RailTip.svelte';
  import { openConnectors } from './connectors.svelte';

  let { disabled = false }: { disabled?: boolean } = $props();
</script>

<RailTip label="Connect apps"><button type="button" aria-label="Connect apps" data-testid="rail-connectors" {disabled} onclick={openConnectors}><Blocks size={16} /></button></RailTip>

<style>
  button {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-md, 8px);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  button:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }
</style>
