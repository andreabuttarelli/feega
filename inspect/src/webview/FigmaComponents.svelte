<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import { Proposal } from '@feega/figma-components/match';
  import { EditOp, type ComponentRow, type ComponentsView, type MapRow, type PickEdit } from '../host/figma-view';
  import Segmented from './Segmented.svelte';
  import { ADD_NEW, NO_PROP, USE_MINE, imagesLine, matchLine, plainNote, quietLine, stepOf, targetOf, unmatchedOptions, variantsLabel, withTarget, withValue } from './figma-components-copy';

  type Props = { data: ComponentsView; onpick: (id: string, edit: PickEdit) => void };

  let { data, onpick }: Props = $props();

  const LIGHT_AT = 0.6;
  const SOLID_AT = 0.4;
  const CHANNEL_MAX = 255;
  const GROUND_SCALE = 1.5;

  let open = $state<string | null>(null);
  let detailed = $state<string | null>(null);

  const images = $derived(imagesLine(data.images));

  function lightness(colour: string): { light: number; alpha: number } {
    const found = colour.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0];
    const [r, g, b, alpha = 1] = found;

    return { light: (0.299 * r + 0.587 * g + 0.114 * b) / CHANNEL_MAX, alpha };
  }

  function groundOf(root: ShadowRoot): 'dark' | 'light' {
    const first = root.querySelector('div > *:not(style)');
    if (!first) {
      return 'dark';
    }
    const style = getComputedStyle(first);
    const fill = lightness(style.backgroundColor);
    if (fill.alpha > SOLID_AT) {
      return fill.light > LIGHT_AT ? 'dark' : 'light';
    }

    return lightness(style.color).light > LIGHT_AT ? 'dark' : 'light';
  }

  function sketch(node: HTMLElement, shown: { css: string; html: string; zoom: number }) {
    const root = node.shadowRoot ?? node.attachShadow({ mode: 'open' });
    const paint = (next: { css: string; html: string; zoom: number }) => {
      root.innerHTML = `<style>${next.css}</style><div style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;zoom:${next.zoom}">${next.html}</div>`;
      node.dataset.ground = groundOf(root);
    };
    paint(shown);

    return { update: paint };
  }

  const on = (row: ComponentRow) => row.action !== Proposal.Skip;

  function flip(row: ComponentRow) {
    const back = row.target ? Proposal.Link : Proposal.Add;
    onpick(row.id, { op: EditOp.Choose, action: on(row) ? Proposal.Skip : back, target: row.target ?? undefined });
  }

  function choose(row: ComponentRow, value: string) {
    onpick(row.id, value === USE_MINE ? { op: EditOp.Choose, action: Proposal.Link, target: row.target ?? undefined } : { op: EditOp.Choose, action: Proposal.Add });
  }

  const stop = (e: Event) => e.stopPropagation();

  const asksOf = (row: ComponentRow): MapRow[] => (row.action === Proposal.Link ? row.mapping.filter((map) => map.uncertain) : []);

  const choiceOf = (row: ComponentRow) => (row.action === Proposal.Add ? ADD_NEW : USE_MINE);
</script>

{#snippet preview(row: ComponentRow, html: string, zoom: number)}
  <span class="sketch" use:sketch={{ css: row.css, html, zoom }}></span>
{/snippet}

<div class="cards" data-testid="figma-components">
  {#each data.rows as row (row.id)}
    {@const target = targetOf(row, data.targets)}
    {@const asks = asksOf(row)}
    {@const note = quietLine(row)}
    <div class="card" class:off={!on(row)} class:open={open === row.id} role="button" tabindex="0" aria-pressed={on(row)} aria-label={`${on(row) ? 'Leave out' : 'Import'} ${row.name}`} data-testid="figma-component" data-action={row.action} onclick={() => flip(row)} onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), flip(row))}>
      <span class="tick" class:on={on(row)} aria-hidden="true">{#if on(row)}<Check size={12} />{/if}</span>
      {@render preview(row, row.shown[0]?.html ?? '', GROUND_SCALE)}
      <div class="meta">
        <span class="name">{row.name}</span>
        <button type="button" class="quiet" aria-expanded={open === row.id} data-testid="figma-component-open" onclick={(e) => (stop(e), (open = open === row.id ? null : row.id))}>{variantsLabel(row.variants)}</button>
      </div>

      {#if target}
        <div class="choice" role="group" tabindex="-1" onclick={stop} onkeydown={stop}>
          <p class="muted">{matchLine(target.name)}</p>
          <Segmented label={`${row.name}: use yours or add as new`} options={[{ value: USE_MINE, label: 'Use mine' }, { value: ADD_NEW, label: 'Add as new' }]} bind:value={() => choiceOf(row), (value) => choose(row, value)} />
        </div>
      {/if}

      {#if asks.length}
        <div class="asks" role="group" tabindex="-1" data-testid="figma-mapping" onclick={stop} onkeydown={stop}>
          {#each asks as map (map.from)}
            {#each unmatchedOptions(map) as option (option)}
              {@const seen = stepOf(row.shown, option)}
              <div class="ask">
                {#if seen}{@render preview(row, seen.html, 1)}{/if}
                <span class="words"><b>{option}</b> in Figma is</span>
                <select aria-label={`${option} in Figma is`} data-testid="figma-map-value" value={NO_PROP} onchange={(e) => onpick(row.id, { op: EditOp.Map, link: withValue(map, option, e.currentTarget.value) })}>
                  <option value={NO_PROP}>left out</option>
                  {#each target?.props?.find((prop) => prop.key === map.link.to)?.options ?? [] as mine (mine)}<option value={mine}>{mine}</option>{/each}
                </select>
                <span class="words">in yours</span>
              </div>
            {/each}
          {/each}
          {#if !row.confirmed}<button type="button" class="ghost" data-testid="figma-confirm" onclick={() => onpick(row.id, { op: EditOp.Confirm })}>Looks right</button>{/if}
        </div>
      {/if}

      {#if note}
        <p class="muted" role="presentation" onclick={stop}>{note} <button type="button" class="quiet" data-testid="figma-details" onclick={(e) => (stop(e), (detailed = detailed === row.id ? null : row.id))}>{detailed === row.id ? 'Hide' : 'Details'}</button></p>
        {#if detailed === row.id}
          <ul class="details" role="presentation" onclick={stop}>{#each row.warnings as warning (warning)}<li>{plainNote(warning)}</li>{/each}</ul>
        {/if}
      {/if}
    </div>

    {#if open === row.id}
      <div class="variants" data-testid="figma-variants">
        {#each row.shown as variant (variant.label)}
          <figure>
            {@render preview(row, variant.html, 1)}
            <figcaption>{variant.label}</figcaption>
          </figure>
        {/each}
        {#if row.states.length}<p class="muted wide">States: {row.states.join(', ')}</p>{/if}
      </div>
    {/if}
  {/each}
</div>

{#if images}<p class="note" data-testid="figma-images">{images}</p>{/if}
{#each data.images.failed as miss (miss.layer + miss.reason)}<p class="muted" data-testid="figma-image-failed">{miss.layer}: {miss.reason}</p>{/each}

<style>
  .cards {
    --ground-dark: #17181b;
    --ground-light: #eceef1;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
    gap: var(--ui-space-4);
  }

  .card {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-3);
    padding: var(--ui-space-3);
    border-radius: var(--ui-radius-md, 10px);
    background: var(--ui-input);
    cursor: pointer;
    outline: none;
    transition: opacity 120ms ease;
  }

  .card:focus-visible {
    box-shadow: 0 0 0 2px var(--ui-accent);
  }

  .card.off {
    opacity: 0.45;
  }

  .tick {
    position: absolute;
    top: 16px;
    right: 16px;
    z-index: 1;
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    border-radius: var(--ui-radius-full);
    background: rgb(0 0 0 / 0.35);
    box-shadow: inset 0 0 0 1.5px rgb(255 255 255 / 0.5);
  }

  .tick.on {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    box-shadow: none;
  }

  .sketch {
    display: block;
    flex: none;
    height: 190px;
    min-height: 0;
    overflow: hidden;
    border-radius: var(--ui-radius-sm);
    background: var(--ground-dark);
    pointer-events: none;
  }

  .sketch[data-ground='light'] {
    background: var(--ground-light);
  }

  .meta {
    display: flex;
    align-items: baseline;
    gap: var(--ui-space-3);
    padding: 0 var(--ui-space-1);
  }

  .name {
    overflow: hidden;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .quiet {
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    text-decoration: underline;
    text-underline-offset: 2px;
    cursor: pointer;
  }

  .meta .quiet {
    margin-left: auto;
    text-decoration: none;
  }

  .quiet:hover {
    color: var(--ui-text);
  }

  .muted {
    margin: 0;
    padding: 0 var(--ui-space-1);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    line-height: 1.45;
  }

  .choice {
    display: flex;
    flex-direction: column;
    gap: 6px;
    cursor: default;
  }

  .asks {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-3);
    padding: var(--ui-space-3);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-panel);
    cursor: default;
  }

  .ask {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--ui-space-2);
  }

  .ask .sketch {
    width: 72px;
    height: 44px;
  }

  .words {
    font-size: var(--ui-text-xs);
  }

  select {
    height: 26px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
  }

  .ghost {
    align-self: flex-start;
    height: 26px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    font-weight: 600;
    cursor: pointer;
  }

  .details {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0;
    padding: 0 var(--ui-space-1) 0 var(--ui-space-5);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    cursor: default;
  }

  .variants {
    display: grid;
    grid-column: 1 / -1;
    grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
    gap: var(--ui-space-3);
    padding: var(--ui-space-3);
    border-radius: var(--ui-radius-md, 10px);
    background: var(--ui-input);
  }

  figure {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    margin: 0;
  }

  figure .sketch {
    height: 96px;
  }

  figcaption {
    overflow: hidden;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .wide {
    grid-column: 1 / -1;
  }

  .note {
    margin: var(--ui-space-3) 0 0;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }
</style>
