<svelte:options css="injected" />

<script lang="ts">
  import type { Pick } from '../messages';
  import Breadcrumb from './Breadcrumb.svelte';

  type Props = { pick: Pick; inside: boolean; ask: boolean; room: number | null; scale: number };

  let { pick, inside, ask, room, scale }: Props = $props();

  let width = $state(0);
  const shift = $derived(room === null ? 0 : Math.max(0, width * scale - room));
</script>

<div class="tags" class:inside style={`margin-left:${-shift}px`} bind:offsetWidth={width}><span class="label"><Breadcrumb {pick} onselect={() => undefined} compact /></span>{#if ask}<div class="ask-slot"></div>{/if}</div>

<style>
  .tags {
    position: absolute;
    top: calc(-18px / var(--zoom));
    left: calc(-2px / var(--zoom));
    display: flex;
    align-items: center;
    height: 18px;
    transform: scale(var(--tag-scale));
    transform-origin: 0 0;
  }

  .tags.inside {
    top: calc(2px / var(--zoom));
    left: calc(2px / var(--zoom));
  }

  .label {
    max-width: 320px;
    padding: 0 4px;
    border-radius: var(--ui-radius-xs);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font-size: var(--ui-text-xs);
    line-height: 18px;
  }

  .ask-slot {
    margin-left: 6px;
    pointer-events: auto;
  }

  .label :global(.crumbs) {
    pointer-events: none;
  }
</style>
