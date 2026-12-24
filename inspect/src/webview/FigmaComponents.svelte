<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import { Proposal } from '@feega/figma-components/match';
  import { EditOp, type ComponentRow, type ComponentsView, type MapRow, type PickEdit } from '../host/figma-view';
  import Segmented from './Segmented.svelte';
  import { CARD_SHARE, sketch } from './sketch';
  import { tick } from 'svelte';
  import { ADD_NEW, GROUP_AT, NO_PROP, SEARCH_AT, USE_MINE, figmaLine, imagesLine, questionsLabel, plainNote, quietLine, sectionsOf, stepOf, targetOf, unmatchedOptions, useMineLine, variantsLabel, withValue, yoursLine } from './figma-components-copy';

  type Props = { data: ComponentsView; onpick: (id: string, edit: PickEdit) => void };

  let { data, onpick }: Props = $props();

  const FRAME_MS = 800;

  let open = $state<string | null>(null);
  let detailed = $state<string | null>(null);
  let query = $state('');
  let panel = $state<string | null>(null);
  let root = $state<HTMLElement | null>(null);
  let hovered = $state<string | null>(null);
  let frame = $state(0);

  const images = $derived(imagesLine(data.images));
  const sections = $derived(sectionsOf(data.rows, query));
  const panelRow = $derived(data.rows.find((row) => row.id === panel) ?? null);
  const grouped = $derived(data.rows.length > GROUP_AT);

  $effect(() => {
    if (!hovered) {
      frame = 0;
      return;
    }
    const timer = setInterval(() => (frame += 1), FRAME_MS);
    return () => clearInterval(timer);
  });

  const on = (row: ComponentRow) => row.action !== Proposal.Skip;

  function flip(row: ComponentRow) {
    const back = row.target ? Proposal.Link : Proposal.Add;
    onpick(row.id, { op: EditOp.Choose, action: on(row) ? Proposal.Skip : back, target: row.target ?? undefined });
  }

  function choose(row: ComponentRow, value: string) {
    onpick(row.id, value === USE_MINE ? { op: EditOp.Choose, action: Proposal.Link, target: row.target ?? undefined } : { op: EditOp.Choose, action: Proposal.Add });
  }

  function setAll(include: boolean) {
    for (const row of data.rows) {
      if (on(row) === include) {
        continue;
      }
      flip(row);
    }
  }

  const stop = (e: Event) => e.stopPropagation();

  export async function showQuestion() {
    const ask = data.rows.find((row) => !row.confirmed && asksOf(row).length);
    if (!ask) {
      return;
    }
    query = '';
    panel = ask.id;
    await tick();
    root?.querySelector(`[data-row="${ask.id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  const asksOf = (row: ComponentRow): MapRow[] => (row.action === Proposal.Link ? row.mapping.filter((map) => map.uncertain) : []);

  const chipOf = (row: ComponentRow): string | null => {
    const asked = asksOf(row).length;
    const target = targetOf(row, data.targets);
    if (asked && !row.confirmed) {
      return questionsLabel(asked);
    }
    if (target) {
      return row.action === Proposal.Link ? `Uses your ${target.name}` : `Your ${target.name} exists`;
    }

    return quietLine(row);
  };

  const choiceOf = (row: ComponentRow) => (row.action === Proposal.Add ? ADD_NEW : USE_MINE);

  const shownOf = (row: ComponentRow): string => {
    const at = hovered === row.id && row.shown.length > 1 ? frame % row.shown.length : 0;

    return row.shown[at]?.html ?? '';
  };

  const keyActivate = (e: KeyboardEvent, run: () => void) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      run();
    }
  };
</script>

{#if data.rows.length > 1}
  <div class="tools" data-testid="figma-tools">
    {#if data.rows.length > SEARCH_AT}<input type="search" placeholder="Search components" aria-label="Search components" data-testid="figma-search" bind:value={query} />{/if}
    <span class="spacer"></span>
    <button type="button" class="quiet" data-testid="figma-all" onclick={() => setAll(true)}>All</button>
    <button type="button" class="quiet" data-testid="figma-none" onclick={() => setAll(false)}>None</button>
  </div>
{/if}

<div class="sections" data-testid="figma-components" bind:this={root}>
  {#each sections as section (section.title ?? '')}
    {#if section.title}<h3 class="group" data-testid="figma-group-title">{section.title} <span>{section.rows.length}</span></h3>{/if}
    <div class="cards">
      {#each section.rows as row (row.id)}
        {@const chip = chipOf(row)}
        <div class="card" class:off={!on(row)} class:picked={panel === row.id} role="button" tabindex="0" aria-pressed={on(row)} aria-label={`${on(row) ? 'Leave out' : 'Import'} ${row.name}`} data-row={row.id} data-testid="figma-component" data-action={row.action} onclick={() => flip(row)} onkeydown={(e) => keyActivate(e, () => flip(row))} onmouseenter={() => (hovered = row.id)} onmouseleave={() => (hovered = null)}>
          <span class="tick" class:on={on(row)} aria-hidden="true">{#if on(row)}<Check size={14} />{/if}</span>
          <span class="sketch" use:sketch={{ css: row.css, html: shownOf(row), share: CARD_SHARE }}></span>
          <div class="meta">
            <span class="name">{row.name}</span>
            <button type="button" class="quiet" aria-expanded={open === row.id} data-testid="figma-component-open" onclick={(e) => (stop(e), (open = open === row.id ? null : row.id))}>{variantsLabel(row.variants)}</button>
          </div>
          <div class="chips">
            {#if chip}<button type="button" class="chip" class:ask={asksOf(row).length > 0 && !row.confirmed} data-testid="figma-chip" onclick={(e) => (stop(e), (panel = row.id))}>{chip}</button>{/if}
          </div>
        </div>
      {/each}
    </div>
    {#each section.rows.filter((row) => open === row.id) as row (row.id)}
      <div class="variants" data-testid="figma-variants">
        {#each row.shown as variant, at (`${at}${variant.label}`)}
          <figure>
            <span class="sketch small" use:sketch={{ css: row.css, html: variant.html, share: CARD_SHARE }}></span>
            <figcaption>{variant.label}</figcaption>
          </figure>
        {/each}
        {#if row.states.length}<p class="muted wide">States: {row.states.join(', ')}</p>{/if}
      </div>
    {/each}
  {/each}
</div>

{#if panelRow}
  {@const target = targetOf(panelRow, data.targets)}
  {@const asks = asksOf(panelRow)}
  {@const note = quietLine(panelRow)}
  <aside class="panel" aria-label={`${panelRow.name} match`} data-testid="figma-panel">
    <header>
      <h3>{panelRow.name}</h3>
      <button type="button" class="quiet" aria-label="Close" data-testid="figma-panel-close" onclick={() => (panel = null)}>Close</button>
    </header>
    <span class="sketch" use:sketch={{ css: panelRow.css, html: panelRow.shown[0]?.html ?? '', share: CARD_SHARE }}></span>

    {#if target}
      <div class="match">
        <p class="line">{panelRow.action === Proposal.Link ? useMineLine(target.name) : `You already have ${target.name}`}</p>
        <div class="pair">
          <div><b>In Figma</b><span>{figmaLine(panelRow)}</span></div>
          <div><b>Yours</b><span>{yoursLine(target.file, target.props)}</span></div>
        </div>
        <Segmented label={`${panelRow.name}: use yours or add as new`} options={[{ value: USE_MINE, label: 'Use mine' }, { value: ADD_NEW, label: 'Add as new' }]} bind:value={() => choiceOf(panelRow), (value) => choose(panelRow, value)} />
      </div>
    {/if}

    {#if asks.length}
      <div class="asks" data-testid="figma-mapping">
        {#each asks as map (map.from)}
          {#each unmatchedOptions(map) as option (option)}
            {@const seen = stepOf(panelRow.shown, option)}
            <div class="ask">
              {#if seen}<span class="sketch tiny" use:sketch={{ css: panelRow.css, html: seen.html }}></span>{/if}
              <span class="words"><b>{option}</b> in Figma is</span>
              <select aria-label={`${option} in Figma is`} data-testid="figma-map-value" value={NO_PROP} onchange={(e) => onpick(panelRow.id, { op: EditOp.Map, link: withValue(map, option, e.currentTarget.value) })}>
                <option value={NO_PROP}>not in yours</option>
                {#each target?.props?.find((prop) => prop.key === map.link.to)?.options ?? [] as mine (mine)}<option value={mine}>{mine}</option>{/each}
              </select>
              <span class="words">in yours</span>
            </div>
          {/each}
        {/each}
        {#if !panelRow.confirmed}<button type="button" class="ghost" data-testid="figma-confirm" onclick={() => onpick(panelRow.id, { op: EditOp.Confirm })}>Looks right</button>{/if}
      </div>
    {/if}

    {#if note}
      <p class="muted">{note} <button type="button" class="quiet" data-testid="figma-details" onclick={() => (detailed = detailed === panelRow.id ? null : panelRow.id)}>{detailed === panelRow.id ? 'Hide' : 'Details'}</button></p>
      {#if detailed === panelRow.id}
        <ul class="details">{#each panelRow.warnings as warning, at (`${at}${warning}`)}<li>{plainNote(warning)}</li>{/each}</ul>
      {/if}
    {/if}
  </aside>
{/if}

{#if images}<p class="note" data-testid="figma-images">{images}</p>{/if}
{#each data.images.failed as miss (miss.layer + miss.reason)}<p class="muted" data-testid="figma-image-failed">{miss.layer}: {miss.reason}</p>{/each}

<style>
  .tools {
    display: flex;
    align-items: center;
    gap: var(--ui-space-3);
    margin-bottom: var(--ui-space-4);
  }

  .spacer {
    flex: 1;
  }

  .tools input {
    width: min(320px, 100%);
    height: 36px;
    padding: 0 14px;
    border: 0;
    border-radius: 999px;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  .sections {
    --ground-dark: #17181b;
    --ground-light: #eceef1;
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-5);
  }

  .group {
    margin: var(--ui-space-3) 0 calc(var(--ui-space-2) * -1);
    font-size: var(--ui-text-md, 14px);
    font-weight: 600;
  }

  .group span {
    color: var(--ui-text-2);
    font-weight: 400;
  }

  .cards {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--ui-space-4);
  }

  @media (max-width: 1100px) {
    .cards {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  @media (max-width: 720px) {
    .cards {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 440px) {
    .cards {
      grid-template-columns: minmax(0, 1fr);
    }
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
    animation: arrive 360ms cubic-bezier(0.16, 1, 0.3, 1) both;
  }

  .card:nth-child(2) { animation-delay: 80ms; }
  .card:nth-child(3) { animation-delay: 160ms; }
  .card:nth-child(4) { animation-delay: 240ms; }
  .card:nth-child(5) { animation-delay: 320ms; }
  .card:nth-child(6) { animation-delay: 400ms; }
  .card:nth-child(n + 7) { animation-delay: 480ms; }

  @keyframes arrive {
    from {
      opacity: 0;
      transform: translateY(10px) scale(0.98);
    }
  }

  .card:focus-visible {
    box-shadow: 0 0 0 2px var(--ui-accent);
  }

  .card.off {
    opacity: 0.45;
  }

  .tick {
    position: absolute;
    top: 18px;
    right: 18px;
    z-index: 1;
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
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
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
    height: 200px;
    overflow: hidden;
    border-radius: var(--ui-radius-sm);
    background: var(--ground-dark);
    pointer-events: none;
  }

  .sketch[data-ground='light'] {
    background: var(--ground-light);
  }

  .sketch.tiny {
    flex: none;
    width: 72px;
    min-height: 44px;
    height: 44px;
  }

  .sketch.small {
    height: 110px;
  }

  .chips {
    display: flex;
    min-height: 26px;
    padding: 0 var(--ui-space-1);
  }

  .chip {
    max-width: 100%;
    height: 24px;
    padding: 0 10px;
    overflow: hidden;
    border: 0;
    border-radius: 999px;
    background: var(--ui-panel);
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }

  .chip.ask {
    color: #f97316;
  }

  .card.picked {
    box-shadow: 0 0 0 2px var(--ui-accent);
  }

  .panel {
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    z-index: 5;
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-4);
    width: min(400px, 100vw);
    padding: var(--ui-space-5);
    overflow-y: auto;
    background: var(--ui-input);
    box-shadow: -24px 0 48px rgb(0 0 0 / 0.35);
  }

  .panel header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
  }

  .panel h3 {
    margin: 0;
    font-size: var(--ui-text-md, 14px);
  }

  .panel .sketch {
    background: var(--ground-dark);
  }

  .panel .sketch[data-ground='light'] {
    background: var(--ground-light);
  }

  .panel .asks,
  .panel .pair div {
    background: var(--ui-panel);
  }


  .meta {
    display: flex;
    align-items: baseline;
    gap: var(--ui-space-3);
    padding: 0 var(--ui-space-1);
  }

  .name {
    overflow: hidden;
    font-size: var(--ui-text-md, 14px);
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
    cursor: pointer;
  }

  .meta .quiet {
    margin-left: auto;
  }

  .quiet:hover {
    color: var(--ui-text);
  }

  .tools .quiet {
    height: 32px;
    padding: 0 12px;
    border-radius: 999px;
    background: var(--ui-input);
    font-size: var(--ui-text-sm);
  }

  .muted {
    margin: 0;
    padding: 0 var(--ui-space-1);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    line-height: 1.45;
  }

  .match {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-2);
    cursor: default;
  }

  .line {
    margin: 0;
    padding: 0 var(--ui-space-1);
    font-weight: 600;
  }

  .pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--ui-space-2);
  }

  .pair div {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    padding: var(--ui-space-2) var(--ui-space-3);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-panel);
    font-size: var(--ui-text-xs);
  }

  .pair b {
    color: var(--ui-text-2);
    font-weight: 600;
  }

  .pair span {
    overflow-wrap: anywhere;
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

  .words {
    font-size: var(--ui-text-xs);
  }

  select {
    height: 28px;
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
    height: 28px;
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
    grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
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
