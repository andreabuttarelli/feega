<script lang="ts">
  import ImageDown from '@lucide/svelte/icons/image-down';
  import Check from '@lucide/svelte/icons/check';
  import Maximize2 from '@lucide/svelte/icons/maximize-2';
  import { onDestroy } from 'svelte';
  import AddToBoard from './AddToBoard.svelte';
  import CopyButton from './CopyButton.svelte';
  import { boardDocOf } from './diagram-doc';
  import { copyPicture } from './diagram-picture';
  import { CopyState, copyFlash } from './share-view';

  type Props = { source: string; svg: string; onzoom: () => void };

  let { source, svg, onzoom }: Props = $props();

  let picture = $state(CopyState.Idle);
  const flash = copyFlash((state) => (picture = state));

  async function copyDrawing() {
    await copyPicture(svg);
    flash.fire();
  }

  onDestroy(flash.stop);
</script>

<div class="bar" role="toolbar" aria-label="Diagram">
  <button type="button" aria-label="Enlarge" title="Enlarge" data-testid="diagram-zoom" onclick={onzoom}><Maximize2 size={14} /></button>
  <CopyButton text={source} label="Copy diagram text" testid="diagram-copy-text" />
  <button type="button" aria-label={picture === CopyState.Copied ? 'Copied' : 'Copy picture'} title="Copy picture" data-testid="diagram-copy-picture" onclick={copyDrawing}>
    {#if picture === CopyState.Copied}<Check size={14} />{:else}<ImageDown size={14} />{/if}
  </button>
  <AddToBoard make={() => boardDocOf(source)} testid="diagram-add-to-board" />
</div>

<style>
  .bar {
    display: flex;
    gap: 2px;
    align-items: center;
  }

  button {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  button:hover,
  button:focus-visible {
    background: var(--ui-input-hover);
    color: var(--ui-text);
  }

  .bar :global(.add) {
    width: 26px;
    height: 26px;
    background: none;
    color: var(--ui-text-2);
  }
</style>
