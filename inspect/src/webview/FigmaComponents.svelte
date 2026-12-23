<script lang="ts">
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import { Proposal } from '@feega/figma-components/match';
  import { EditOp, type ComponentRow, type ComponentsView, type PickEdit } from '../host/figma-view';
  import { NO_PROP, choiceOf, choicesOf, imagesLine, parseChoice, targetOf, variantsLabel, withTarget, withValue } from './figma-components-copy';

  type Props = { data: ComponentsView; onpick: (id: string, edit: PickEdit) => void };

  let { data, onpick }: Props = $props();

  let open = $state<string | null>(null);

  const choices = $derived(choicesOf(data.targets));
  const images = $derived(imagesLine(data.images));

  function sketch(node: HTMLElement, shown: { css: string; html: string }) {
    const root = node.shadowRoot ?? node.attachShadow({ mode: 'open' });
    const paint = (next: { css: string; html: string }) => (root.innerHTML = `<style>:host{display:flex;align-items:center;justify-content:center}${next.css}</style>${next.html}`);
    paint(shown);

    return { update: paint };
  }

  function choose(row: ComponentRow, value: string) {
    const { action, target } = parseChoice(value);
    onpick(row.id, { op: EditOp.Choose, action, target });
  }

  const toggle = (id: string) => (open = open === id ? null : id);
</script>

{#snippet preview(row: ComponentRow, html: string)}
  <span class="sketch" use:sketch={{ css: row.css, html }}></span>
{/snippet}

<div class="parts" data-testid="figma-components">
  {#each data.rows as row (row.id)}
    {@const target = targetOf(row, data.targets)}
    <div class="item" class:skipped={row.action === Proposal.Skip} data-testid="figma-component" data-action={row.action}>
      <div class="line">
        <button type="button" class="head" aria-expanded={open === row.id} aria-label={`Show ${row.name} variants`} data-testid="figma-component-open" onclick={() => toggle(row.id)}>
          <ChevronRight size={14} />
          {@render preview(row, row.shown[0]?.html ?? '')}
          <span class="name">{row.name}</span>
          <span class="count">{variantsLabel(row.variants)}</span>
        </button>
        <select aria-label={`What to do with ${row.name}`} data-testid="figma-component-action" value={choiceOf(row)} onchange={(e) => choose(row, e.currentTarget.value)}>
          {#each choices as choice (choice.value)}<option value={choice.value}>{choice.label}</option>{/each}
        </select>
      </div>

      {#if open === row.id}
        <div class="more" data-testid="figma-component-more">
          <div class="variants" data-testid="figma-variants">
            {#each row.shown as variant (variant.label)}
              <figure>
                {@render preview(row, variant.html)}
                <figcaption>{variant.label}</figcaption>
              </figure>
            {/each}
          </div>
          {#if row.states.length}<p class="muted">States: {row.states.join(', ')}</p>{/if}
          {#each row.warnings as warning (warning)}<p class="warn">{warning}</p>{/each}

          {#if row.action === Proposal.Link && row.mapping.length}
            <div class="mapping" data-testid="figma-mapping">
              {#each row.mapping as map (map.from)}
                <div class="map">
                  <span class="from">{map.label}</span>
                  <span class="arrow">to</span>
                  <select aria-label={`${map.label} maps to`} data-testid="figma-map-to" value={map.link.to ?? NO_PROP} onchange={(e) => onpick(row.id, { op: EditOp.Map, link: withTarget(map, e.currentTarget.value) })}>
                    <option value={NO_PROP}>Not used</option>
                    {#each target?.props ?? [] as prop (prop.key)}<option value={prop.key}>{prop.key}</option>{/each}
                  </select>
                </div>
                {#if map.link.to}
                  {@const options = target?.props?.find((prop) => prop.key === map.link.to)?.options ?? []}
                  {#each options.length ? map.options : [] as figma (figma)}
                    <div class="map value">
                      <span class="from">{figma}</span>
                      <span class="arrow">to</span>
                      <select aria-label={`${figma} maps to`} data-testid="figma-map-value" value={map.link.values?.[figma] ?? NO_PROP} onchange={(e) => onpick(row.id, { op: EditOp.Map, link: withValue(map, figma, e.currentTarget.value) })}>
                        <option value={NO_PROP}>Not used</option>
                        {#each options as option (option)}<option value={option}>{option}</option>{/each}
                      </select>
                    </div>
                  {/each}
                {/if}
              {/each}
              <button type="button" class="confirm" data-testid="figma-confirm" disabled={row.confirmed} onclick={() => onpick(row.id, { op: EditOp.Confirm })}>{row.confirmed ? 'Mapping confirmed' : 'Confirm mapping'}</button>
            </div>
          {/if}
        </div>
      {/if}
    </div>
  {/each}

  {#if images}<p class="note" data-testid="figma-images">{images}</p>{/if}
  {#each data.images.failed as miss (miss.layer + miss.reason)}<p class="warn" data-testid="figma-image-failed">{miss.layer}: {miss.reason}</p>{/each}
</div>

<style>
  .parts {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .item {
    border-radius: var(--ui-radius-sm);
  }

  .item.skipped .head {
    opacity: 0.5;
  }

  .line {
    display: flex;
    align-items: center;
    gap: var(--ui-space-3);
    min-height: 44px;
    padding: 0 var(--ui-space-2);
    border-radius: var(--ui-radius-sm);
  }

  .line:hover {
    background: var(--ui-input);
  }

  .head {
    display: flex;
    flex: 1;
    align-items: center;
    gap: var(--ui-space-3);
    min-width: 0;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .head :global(svg) {
    flex: none;
    color: var(--ui-text-2);
    transition: transform 120ms ease;
  }

  .head[aria-expanded='true'] :global(svg) {
    transform: rotate(90deg);
  }

  .sketch {
    flex: none;
    width: 64px;
    height: 32px;
    overflow: hidden;
    border-radius: var(--ui-radius-xs);
    background: var(--ui-input);
    pointer-events: none;
  }

  .line .sketch {
    background: var(--ui-panel);
  }

  .name {
    overflow: hidden;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .count,
  .muted {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .count {
    flex: none;
    margin-left: auto;
  }

  select {
    flex: none;
    max-width: 180px;
    height: 28px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
  }

  .line:hover select {
    background: var(--ui-panel);
  }

  .more {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-3);
    margin: 0 var(--ui-space-2) var(--ui-space-3);
    padding: var(--ui-space-3);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
  }

  .variants {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
    gap: var(--ui-space-3);
  }

  figure {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    margin: 0;
  }

  figure .sketch {
    width: auto;
    height: 52px;
    background: var(--ui-panel);
  }

  figcaption {
    overflow: hidden;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  p {
    margin: 0;
    line-height: 1.4;
  }

  .warn {
    color: var(--ui-accent);
    font-size: var(--ui-text-xs);
  }

  .note {
    padding: 8px 10px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text-2);
  }

  .mapping {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-top: var(--ui-space-3);
  }

  .map {
    display: flex;
    align-items: center;
    gap: var(--ui-space-3);
  }

  .map.value {
    padding-left: var(--ui-space-6);
  }

  .map .from {
    min-width: 96px;
    font-family: var(--ui-mono, monospace);
    font-size: 12px;
  }

  .arrow {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .map select {
    background: var(--ui-panel);
  }

  .confirm {
    align-self: flex-start;
    height: 28px;
    margin-top: 4px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .confirm:disabled {
    background: var(--ui-panel);
    color: var(--ui-text-2);
    cursor: default;
  }
</style>
