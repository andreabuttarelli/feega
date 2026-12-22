<script lang="ts">
  import { canvasFrame } from '../page-effects';
  import Users from '@lucide/svelte/icons/users';
  import type { BandCard } from './variant-band';

  type Props = { cards: BandCard[]; active: string | null; onpick: (card: BandCard) => void };

  let { cards, active, onpick }: Props = $props();
</script>

{#each cards as card (card.key)}
  <div class="variant-card" class:editing={card.id !== null && card.id === active} data-testid="variant-card" data-variant={card.id ?? 'base'} style={`left:${card.x}px;top:${card.y}px;width:${card.width}px`}>
    <h3 class="variant-label"><span class="route">{card.route}</span><button type="button" class="pick" data-testid="variant-pick" title={card.id ? `Edit ${card.label} in the editor` : 'Open the base page in the editor'} onclick={() => onpick(card)}>{card.label}</button>{#if card.shared}<span class="team" title="Shared with the team" data-testid="variant-shared-icon"><Users size="1em" /></span>{/if}</h3>
    <iframe {...canvasFrame} title={`${card.route} ${card.label}`} src={card.url} tabindex="-1" style={`width:${card.width}px;height:${card.height}px`}></iframe>
  </div>
{/each}

<style>
  .variant-card {
    position: absolute;
    transform: translateY(calc(-1 * (var(--label) * 2.2 + var(--label-pad))));
  }

  .variant-card iframe {
    display: block;
    margin-top: calc(var(--label) * 2.2 + var(--label-pad));
    border: 0;
    border-radius: 8px;
    background: #fff;
    box-shadow: 0 0 0 calc(2px / var(--zoom)) var(--ui-divider);
  }

  .variant-card.editing iframe {
    box-shadow: 0 0 0 calc(3px / var(--zoom)) var(--ui-orange, var(--ui-accent));
  }

  .variant-label {
    position: absolute;
    top: 0;
    display: flex;
    align-items: baseline;
    gap: 0.8em;
    margin: 0;
    color: var(--ui-text-2);
    font-size: calc(var(--label) * 1.15);
    font-weight: 600;
    white-space: nowrap;
  }

  .route {
    color: var(--ui-text-3, var(--ui-text-2));
    font-weight: 500;
  }

  .pick {
    padding: 0.1em 0.7em;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: 0.8em;
    cursor: pointer;
  }

  .team {
    display: inline-flex;
    align-self: center;
    color: var(--ui-text-3, var(--ui-text-2));
  }

  .editing .pick {
    background: color-mix(in srgb, var(--ui-orange, var(--ui-accent)) 22%, transparent);
    color: var(--ui-orange, var(--ui-accent));
  }
</style>
