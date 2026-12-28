<script lang="ts">
  import type { Tile } from './board-frame';
  import { STANDING_LABEL, coverOf, type Judged } from './prototype-view';

  type Props = { tiles: Tile[]; directions: Judged[] };

  let { tiles, directions }: Props = $props();

  const placed = $derived(directions.flatMap((one) => tiles.filter((tile) => tile.key === one.id).map((tile) => ({ tile, one, cover: coverOf(one) }))));
</script>

{#each placed as { tile, one, cover } (one.id)}
  {#if cover}
    <div class="cover" data-testid="direction-cover" data-direction={one.id} style={`left:${tile.x}px;top:${tile.y}px;width:${tile.width}px;height:${tile.height}px`}><span>{cover}</span></div>
  {/if}
  <div class="caption" data-testid="direction-caption" data-direction={one.id} data-standing={one.standing} style={`left:${tile.x}px;top:${tile.y + tile.height}px;width:${tile.width}px`}>
    <b>{STANDING_LABEL[one.standing]}</b><span>{one.idea}</span>
  </div>
{/each}

<style>
  .cover {
    position: absolute;
    display: grid;
    place-items: center;
    padding: calc(16px / var(--zoom));
    background: var(--ui-panel);
    color: var(--ui-text-2);
    font-size: calc(var(--ui-text-sm) / var(--zoom));
    text-align: center;
    pointer-events: none;
  }

  .caption {
    position: absolute;
    display: flex;
    flex-direction: column;
    gap: calc(2px / var(--zoom));
    padding-top: calc(8px / var(--zoom));
    color: var(--ui-text-2);
    font-size: calc(var(--ui-text-sm) / var(--zoom));
    line-height: 1.4;
    pointer-events: none;
  }

  .caption b {
    color: var(--ui-text);
    font-weight: 600;
  }
</style>
