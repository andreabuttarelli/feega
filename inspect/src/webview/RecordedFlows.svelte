<script lang="ts">
  import type { RecordedCard, RecordedRow } from './recorded-layout';

  type Props = { cards: RecordedCard[]; rows: RecordedRow[]; replaying: string | null; onopen: (url: string) => void; onreplay: (slug: string) => void };

  let { cards, rows, replaying, onopen, onreplay }: Props = $props();
</script>

{#each rows as row (row.slug)}
  <h2 class="row-label" style={`left:${row.x}px;top:${row.y}px`} data-testid="flow-row">
    {row.name}
    <button type="button" class="replay" data-testid="flow-replay" disabled={replaying !== null} onclick={() => onreplay(row.slug)}>{replaying === row.slug ? 'Replaying…' : 'Replay'}</button>
  </h2>
{/each}

{#each cards as card (card.key)}
  <figure class="snap" class:failed={card.failed} data-testid="flow-snap" data-key={card.key} data-failed={card.failed} style={`left:${card.x}px;top:${card.y}px;width:${card.width}px;height:${card.height}px`}>
    <figcaption><b>{card.step}</b> {card.label}{#if card.failed}<span class="broken" data-testid="flow-broken">Element not found</span>{/if}</figcaption>
    <button type="button" class="open" aria-label={`Open ${card.url}`} title={`Open ${card.url}`} onclick={() => onopen(card.url)}>
      {#if card.image}<img src={card.image} alt={card.label} draggable="false" />{:else}<span class="empty">No picture</span>{/if}
    </button>
  </figure>
{/each}

<style>
  .row-label {
    position: absolute;
    margin: 0;
    color: var(--ui-text);
    font-size: calc(var(--label) * 1.15);
    font-weight: 500;
    white-space: nowrap;
  }

  .replay {
    margin-left: 0.8em;
    padding: 0 0.6em;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: 0.7em;
    font-weight: 400;
    cursor: pointer;
  }

  .snap {
    position: absolute;
    margin: 0;
    outline: calc(2px / var(--zoom)) solid var(--ui-divider);
  }

  .snap.failed {
    outline-color: #e5484d;
    outline-width: calc(4px / var(--zoom));
  }

  figcaption {
    position: absolute;
    bottom: 100%;
    left: 0;
    padding-bottom: calc(8px / var(--zoom));
    color: var(--ui-text-2);
    font-size: var(--label);
    white-space: nowrap;
  }

  figcaption b {
    color: var(--ui-orange);
    margin-right: 0.4em;
  }

  .broken {
    margin-left: 1em;
    color: #e5484d;
  }

  .open {
    display: block;
    width: 100%;
    height: 100%;
    padding: 0;
    border: 0;
    background: var(--ui-panel);
    cursor: pointer;
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top left;
    display: block;
  }

  .empty {
    color: var(--ui-text-2);
  }
</style>
