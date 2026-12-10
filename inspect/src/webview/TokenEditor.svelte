<script lang="ts">
  import { colourOf } from '@feega/live-edit/token-colour';
  import type { DesignItem, FontChoice, Palette } from '../messages';
  import { Section } from './controls';
  import { Control, controlOf, familyOf, unitsOf, valueIn, withFamily } from './design-controls';
  import ColorPicker from './ColorPicker.svelte';
  import Field from './Field.svelte';
  import FontPicker from './FontPicker.svelte';
  import ShadowList from './ShadowList.svelte';
  import { Unit, convert, parseLength, type UnitContext } from './units';
  import type { TokenChange } from './design-groups';
  import type { Snippet } from 'svelte';

  type Props = { item: DesignItem; mode: string; palette: Palette; onpreview: (value: string) => void; oncommit: (change: TokenChange) => void };

  let { item, mode, palette, onpreview, oncommit }: Props = $props();

  const REM_PX = 16;
  const CONTEXT: UnitContext = { rem: REM_PX, em: REM_PX, parent: 0, viewport: { w: 0, h: 0 } };
  const NO_LIMIT = { min: -100000, max: 100000 };

  const value = $derived(valueIn(item, mode));
  const control = $derived(controlOf(item, mode));
  const length = $derived(parseLength(value, Unit.Px) ?? { value: 0, unit: Unit.Px });
  const px = $derived(convert(length, Unit.Px, CONTEXT).value);
  const hex = $derived(colourOf(value) ?? value);
  const others = $derived({ ...palette, tokens: palette.tokens.filter((token) => token.name !== item.token) });

  const commit = (next: string) => oncommit({ value: next });

  function leaveText(e: KeyboardEvent & { currentTarget: HTMLInputElement }) {
    if (e.key === 'Escape') {
      e.currentTarget.value = value;
    }
  }

  function pickFont(font: FontChoice) {
    oncommit({ value: withFamily(value, font.family), loads: font.google ? font.family : undefined });
  }
</script>

{#snippet header(_section: Section, action?: Snippet)}{#if action}<div class="effect-add">{@render action()}</div>{/if}{/snippet}
{#snippet row(label: string, content: Snippet)}<div class="effect-row"><span>{label}</span>{@render content()}</div>{/snippet}

<div class="token-editor" data-testid="token-editor" data-control={control}>
  {#if control === Control.Colour}
    <ColorPicker value={hex} palette={others} onchange={(pick) => commit(pick.css)} onpreview={onpreview} />
  {:else if control === Control.Font}
    <FontPicker family={familyOf(value)} project={palette.fonts} onpick={pickFont} />
  {:else if control === Control.Length}
    <Field name={item.token ?? 'token'} px={px} units={unitsOf(item.kind)} unit="" start={length.unit} context={CONTEXT} min={NO_LIMIT.min} max={NO_LIMIT.max} onpreview={onpreview} onchange={commit} />
  {:else if control === Control.Shadow}
    <ShadowList palette={others} css={value} text={null} {header} {row} onchange={commit} ontext={commit} onpreview={onpreview} onpreviewtext={onpreview} />
  {:else}
    <input type="text" class="token-text" aria-label="Value" data-field="value" {value} oninput={(e) => onpreview(e.currentTarget.value)} onkeydown={leaveText} onchange={(e) => commit(e.currentTarget.value)} />
  {/if}
</div>

<style>
  .token-editor {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .token-editor :global(.unit) {
    flex: none;
    width: 52px;
    max-width: none;
    height: auto;
    padding-right: 4px;
    background: none;
  }

  .token-text {
    padding: 0 8px;
  }

  .effect-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }
</style>
