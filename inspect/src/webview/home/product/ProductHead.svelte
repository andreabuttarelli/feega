<script lang="ts">
  import { EXAMPLES } from '../../../../../packages/home-ui/src/new-project/fixtures';
  import { Moment } from '../../../../../packages/home-ui/src/new-project/machine';
  import { Source } from '../../../../../packages/home-ui/src/new-project/model';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import DesignLogos from '../../DesignLogos.svelte';
  import { ImportSource, SOURCE_LABEL } from '../../import-sources';
  import { product } from './product.svelte';

  const EXAMPLES_SHOWN = 4;
  const TOOLS: { source: Source.Figma | Source.Penpot; from: ImportSource }[] = [
    { source: Source.Figma, from: ImportSource.Figma },
    { source: Source.Penpot, from: ImportSource.Penpot }
  ];

  let { onleave, oncancel, onfill }: { onleave: () => void; oncancel: () => void; onfill: (text: string) => void } = $props();
  const building = $derived(product.state?.moment === Moment.Building && !product.state.done && !product.state.failure);
  const asking = $derived(product.state?.moment === Moment.Ask);
</script>

<div class="head" data-testid="product-head">
  {#if building}
    <button type="button" class="chip" data-testid="product-cancel" onclick={oncancel}>cancel</button>
  {:else}
    <button type="button" class="chip back" data-testid="product-back" onclick={onleave}><ChevronLeft size={14} />back</button>
  {/if}
  {#if asking}
    {#each EXAMPLES.slice(0, EXAMPLES_SHOWN) as example (example.label)}<button type="button" class="chip" onclick={() => onfill(example.request)}>{example.label}</button>{/each}
    {#each TOOLS as tool (tool.source)}
      {@const on = product.state?.source === tool.source}
      <button type="button" class="chip" class:on aria-pressed={on} onclick={() => product.flow?.pick(on ? Source.NewLook : tool.source)}><DesignLogos source={tool.from} size={14} />{SOURCE_LABEL[tool.from]}</button>
    {/each}
  {/if}
</div>

<style>
  .head {
    display: flex;
    flex: none;
    flex-wrap: wrap;
    gap: 6px;
  }

  .chip {
    display: flex;
    align-items: center;
    gap: 6px;
    height: var(--sh-h28);
    padding: 0 11px;
    border: 0;
    border-radius: 14px;
    background: var(--ui-input);
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--sh-t12);
    cursor: pointer;
  }

  .back {
    padding-left: 7px;
    background: none;
  }

  .chip:hover,
  .chip.on {
    background: var(--ui-input-hover);
    color: var(--ui-text);
  }
</style>
