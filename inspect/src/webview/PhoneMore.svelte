<script lang="ts">
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import type { Snippet } from 'svelte';
  import type { Palette, Pick } from '../messages';
  import type { Row } from './controls';
  import PhoneLink from './PhoneLink.svelte';
  import PhoneRows from './PhoneRows.svelte';
  import { FOLD_ROWS, Fold, LIMIT_ROWS, colourRowOf, foldsOf, type Kind } from './phone-element';

  type Props = {
    pick: Pick;
    palette: Palette;
    kind: Kind;
    advanced: Snippet;
    onpreview: (row: Row, value: string) => void;
    onchange: (row: Row, value: string, token?: string) => void;
  };

  let { pick, palette, kind, advanced, onpreview, onchange }: Props = $props();

  const ALL = 'all';
  const TITLE: Record<Fold | typeof ALL, string> = {
    [Fold.Size]: 'size',
    [Fold.Space]: 'space',
    [Fold.Text]: 'text',
    [Fold.Colour]: 'colour',
    [Fold.Background]: 'background',
    [Fold.Border]: 'border',
    [Fold.Effects]: 'effects',
    [Fold.Link]: 'link',
    [ALL]: 'all settings, for experts'
  };

  let open = $state<Fold | typeof ALL | null>(null);
  let limits = $state(false);

  const folds = $derived(foldsOf(kind));
  const namesOf = (fold: Fold) => (fold === Fold.Colour ? [colourRowOf(kind)] : fold === Fold.Background ? ['fill'] : FOLD_ROWS[fold]);
  const toggle = (fold: Fold | typeof ALL) => (open = open === fold ? null : fold);
</script>

<div class="folds" data-testid="phone-more-folds">
  {#each [...folds, ALL] as fold (fold)}
    <section class="fold" class:expert={fold === ALL} data-fold={fold}>
      <button type="button" class="head" aria-expanded={open === fold} data-testid={`phone-fold-${fold}`} onclick={() => toggle(fold)}>
        <span>{TITLE[fold]}</span>
        <ChevronDown size={20} class={open === fold ? 'up' : ''} />
      </button>
      {#if open === fold}
        <div class="content">
          {#if fold === ALL}
            {@render advanced()}
          {:else if fold === Fold.Link}
            <PhoneLink {pick} />
          {:else}
            <PhoneRows {pick} {palette} names={namesOf(fold)} {onpreview} {onchange} />
            {#if fold === Fold.Size}
              <button type="button" class="more" aria-expanded={limits} data-testid="phone-limits" onclick={() => (limits = !limits)}>{limits ? 'less' : 'more'}</button>
              {#if limits}<PhoneRows {pick} {palette} names={LIMIT_ROWS} {onpreview} {onchange} />{/if}
            {/if}
          {/if}
        </div>
      {/if}
    </section>
  {/each}
</div>

<style>
  .folds {
    display: flex;
    flex-direction: column;
  }

  .fold {
    border-bottom: 1px solid var(--ui-divider);
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    min-height: 56px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: 18px;
    font-weight: 500;
  }

  .expert .head {
    color: var(--ui-text-2);
    font-size: 16px;
    font-weight: 400;
  }

  .head :global(.up) {
    transform: rotate(180deg);
  }

  .content {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 4px 0 18px;
  }

  .more {
    align-self: flex-start;
    min-height: 48px;
    padding: 0 18px;
    border: 0;
    border-radius: 24px;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: 16px;
  }
</style>
