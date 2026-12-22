<script lang="ts">
  import type { Item } from '../../../packages/boards/src/model';
  import { pictureLoaded } from './boards-state.svelte';

  type Props = { item: Item; editing: boolean; onwrite: (content: string) => void; onleave: () => void };

  let { item }: Props = $props();
</script>

{#if item.content}
  <img class="image" src={item.content} alt={item.id} draggable="false" data-testid="board-image" onload={(e) => pictureLoaded(item.id, { w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} />
{:else}
  <div class="missing" data-testid="board-image-missing">Image not found</div>
{/if}

<style>
  .image {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    object-position: top left;
    pointer-events: none;
  }

  .missing {
    color: var(--ui-text-3);
    font-size: 18px;
  }
</style>
