<script lang="ts">
  import { avatarSeedOf, type BuyerPersona } from '../personas/persona';
  import { Idle } from './pixel-animals';
  import PersonaAvatar from './PersonaAvatar.svelte';

  type Props = { persona: BuyerPersona; selected?: boolean; onselect: () => void };

  let { persona, selected = false, onselect }: Props = $props();

  let hovered = $state(false);

  const AVATAR_SIZE = 128;
  const SENTENCE_END = /[.!?](\s|$)/;
  const QUOTE_LIMIT = 90;

  const quote = $derived.by(() => {
    const source = persona.goals.trim() || persona.frustrations.trim() || persona.companyType.trim();
    const first = source.split(SENTENCE_END)[0].trim();

    return first.length > QUOTE_LIMIT ? `${first.slice(0, QUOTE_LIMIT).trimEnd()}…` : first;
  });
  const chips = $derived([persona.device, `Patience ${persona.patience}/5`, `Price ${persona.priceSensitivity}/5`]);
</script>

<button type="button" class="card" class:selected data-testid="persona-card" data-slug={persona.slug} aria-pressed={selected} onclick={onselect} onpointerenter={() => (hovered = true)} onpointerleave={() => (hovered = false)} onfocus={() => (hovered = true)} onblur={() => (hovered = false)}>
  <span class="stage"><PersonaAvatar seed={avatarSeedOf(persona)} size={AVATAR_SIZE} idle={hovered ? Idle.On : Idle.Off} /></span>
  <span class="name" data-testid="persona-card-name">{persona.name}</span>
  <span class="role">{persona.role}{persona.role && persona.companyType ? ' · ' : ''}{persona.companyType}</span>
  {#if quote}<span class="quote">“{quote}”</span>{/if}
  <span class="chips">{#each chips as chip (chip)}<span class="chip">{chip}</span>{/each}</span>
</button>

<style>
  .card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--ui-space-2);
    padding: 28px 20px 24px;
    border: 0;
    border-radius: var(--ui-radius-md);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider);
    color: var(--ui-text);
    font: inherit;
    text-align: center;
    cursor: pointer;
    transition: box-shadow 120ms, background 120ms;
  }

  .card:hover {
    background: var(--ui-input);
  }

  .card.selected {
    box-shadow: 0 0 0 2px #0a84ff;
  }

  .stage {
    display: grid;
    place-items: center;
    margin-bottom: var(--ui-space-2);
  }

  .name {
    font-size: 17px;
    font-weight: 600;
    letter-spacing: -0.01em;
  }

  .role {
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
  }

  .quote {
    max-width: 26ch;
    margin-top: var(--ui-space-1, 4px);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
    line-height: 1.4;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 6px;
    margin-top: var(--ui-space-2);
  }

  .chip {
    padding: 2px 8px;
    border-radius: 999px;
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    text-transform: capitalize;
  }
</style>
