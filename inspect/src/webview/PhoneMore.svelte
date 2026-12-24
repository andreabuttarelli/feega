<script lang="ts">
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import type { Snippet } from 'svelte';
  import { StructureOp } from '@feega/live-edit/structure';
  import type { Palette, Pick } from '../messages';
  import type { Row, Section } from './controls';
  import PhoneRows from './PhoneRows.svelte';
  import { SECTION_TITLE, foldsOf, type Kind } from './phone-element';
  import { roleOf } from './roles';

  type Props = {
    pick: Pick;
    palette: Palette;
    kind: Kind;
    advanced: Snippet;
    onpreview: (row: Row, value: string) => void;
    onchange: (row: Row, value: string, token?: string) => void;
    onstructure: (op: StructureOp) => void;
  };

  let { pick, palette, kind, advanced, onpreview, onchange, onstructure }: Props = $props();

  enum Own {
    Structure = 'structure',
    All = 'all'
  }

  const STRUCTURE = [
    { op: StructureOp.Wrap, label: 'put in a box' },
    { op: StructureOp.Unwrap, label: 'take out of its box' }
  ];

  let open = $state<Section | Own | null>(null);

  const folds = $derived(foldsOf(kind, roleOf({ tag: pick.tag, ownText: pick.ownText, elements: pick.elements, display: pick.styles.display ?? '', inlineText: pick.inlineText })));
  const toggle = (fold: Section | Own) => (open = open === fold ? null : fold);
</script>

{#snippet fold(id: Section | Own, title: string, content: Snippet)}
  <section class="fold" class:expert={id === Own.All} data-fold={id}>
    <button type="button" class="head" aria-expanded={open === id} data-testid={`phone-fold-${id}`} onclick={() => toggle(id)}>
      <span>{title}</span>
      <ChevronDown size={20} class={open === id ? 'up' : ''} />
    </button>
    {#if open === id}<div class="content">{@render content()}</div>{/if}
  </section>
{/snippet}

{#snippet structure()}
  <div class="actions">
    {#each STRUCTURE as { op, label } (op)}
      <button type="button" class="action" data-testid={`phone-structure-${op}`} onclick={() => onstructure(op)}>{label}</button>
    {/each}
  </div>
{/snippet}

<div class="folds" data-testid="phone-more-folds">
  {#each folds as { section, names } (section)}
    {#snippet rows()}<PhoneRows {pick} {palette} {names} {onpreview} {onchange} />{/snippet}
    {@render fold(section, SECTION_TITLE[section] ?? section.toLowerCase(), rows)}
  {/each}
  {@render fold(Own.Structure, 'boxes', structure)}
  {@render fold(Own.All, 'all settings, for experts', advanced)}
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

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .action {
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
