<script lang="ts">
  import BadgeCheck from '@lucide/svelte/icons/badge-check';
  import { LINKS, type CardView } from './connect-card';

  type Props = { card: CardView; onact: () => void; ondetails: () => void };

  const ICON_PX = 28;

  let { card, onact, ondetails }: Props = $props();

  const state = $derived(LINKS[card.link]);
</script>

<div class="card" data-testid={`ai-connect-card-${card.toolkit}`}>
  <span class="tile">
    <svg viewBox="0 0 24 24" width={ICON_PX} height={ICON_PX} aria-hidden="true"><path d={card.path ?? ''} fill={card.fill === '#FFFFFF' ? '#111' : card.fill} /></svg>
  </span>
  <div class="body">
    <span class="name">{card.name}<BadgeCheck size={14} class="verified" /></span>
    <span class="status">{state.status}</span>
  </div>
  <button type="button" class="details" onclick={ondetails}>Details</button>
  <button type="button" class="cta" data-testid={`ai-connect-${card.toolkit}`} onclick={onact}>{state.cta}</button>
</div>

<style>
  .card {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 14px;
    border: 1px solid var(--ui-border, rgba(255, 255, 255, 0.1));
    border-radius: 20px;
    background: var(--ui-surface, rgba(255, 255, 255, 0.04));
  }

  .tile {
    display: grid;
    place-items: center;
    flex: none;
    width: 56px;
    height: 56px;
    border-radius: 14px;
    background: #f4f4f5;
  }

  .body {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .name {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--ui-text);
    font-size: 15px;
    font-weight: 500;
  }

  .name :global(.verified) {
    color: #2f6bff;
  }

  .status {
    color: var(--ui-text-2);
    font-size: 13px;
  }

  .details {
    border: 0;
    background: transparent;
    color: var(--ui-text-2);
    font: inherit;
    font-size: 13px;
    cursor: pointer;
  }

  @container (max-width: 360px) {
    .details {
      display: none;
    }
  }

  .cta {
    padding: 8px 18px;
    border: 0;
    border-radius: 999px;
    background: var(--ui-text, #fff);
    color: var(--ui-bg, #111);
    font: inherit;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
  }
</style>
