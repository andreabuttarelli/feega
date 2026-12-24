<script lang="ts">
  import type { Snippet } from 'svelte';

  type Props = { name: string; tag?: string; dragType: string; dragData: string; testid: string; onpick: () => void; thumb: Snippet<[number]> };

  let { name, tag, dragType, dragData, testid, onpick, thumb }: Props = $props();

  let width = $state(0);

  function start(event: DragEvent) {
    event.dataTransfer?.setData(dragType, dragData);
    event.dataTransfer && (event.dataTransfer.effectAllowed = 'copy');
  }
</script>

<div class="card" role="listitem" draggable="true" ondragstart={start} data-testid={testid}>
  <button type="button" class="thumb" aria-label="insert {name}" bind:clientWidth={width} onclick={onpick}>{@render thumb(width)}</button>
  <div class="meta">
    <span class="name" title={name}>{name}</span>
    {#if tag}<span class="tag">{tag}</span>{/if}
  </div>
</div>

<style>
  .card {
    display: flex;
    flex-direction: column;
    min-width: 0;
    overflow: hidden;
    border-radius: 18px;
    background: var(--ui-input);
  }

  .thumb {
    position: relative;
    display: block;
    width: 100%;
    aspect-ratio: 16 / 10;
    padding: 0;
    overflow: hidden;
    border: 0;
    background: #fff;
    cursor: pointer;
  }

  .meta {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 48px;
    padding: 0 14px;
  }

  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: var(--ui-text);
    font-size: 13px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tag {
    flex: none;
    padding: 2px 8px;
    border-radius: 10px;
    background: var(--ui-accent);
    color: #fff;
    font-size: 11px;
  }
</style>
