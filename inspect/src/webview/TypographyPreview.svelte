<script lang="ts">
  import type { TypeRow } from '@feega/live-edit/type-styles';
  import { Origin } from '@feega/live-edit/type-origin';
  import type { Repeated } from '@feega/live-edit/unlinked-text';
  import type { DriftPlace, Palette, Source, TextDriftView } from '../messages';
  import { SAMPLE_TEXT, rampOf, sampleStyleOf, specsOf } from './type-preview';
  import { driftFor, sourceOf, styleBadge } from './design-drift';
  import { textStylePrompt } from './design-prompts';
  import DriftList from './DriftList.svelte';
  import Paged from './Paged.svelte';
  import { Section } from './design-groups';
  import { quotedFont } from './font-css';

  type Props = { rows: TypeRow[]; palette: Palette; onopen: (at: Source) => void; drift?: TextDriftView | null; onlink?: (token: string, at?: DriftPlace) => void; onexcept?: (token: string, at: DriftPlace) => void; onrestore?: (token: string, at: DriftPlace) => void; onagent?: (prompt: string) => void };

  let { rows: styled, palette, onopen, drift = null, onlink = () => undefined, onexcept = () => undefined, onrestore = () => undefined, onagent = () => undefined }: Props = $props();

  let openText = $state<string | null>(null);

  const extra = $derived((drift?.styles ?? []).filter((style) => !styled.some((row) => row.name === style.token)).map((style): TypeRow => ({ id: `drift:${style.token}`, name: style.token, origin: Origin.Class, family: null, weight: null, size: style.value, leading: null, tracking: null, file: '', line: 0, col: 0 })));
  const rows = $derived([...styled, ...extra]);
  const repeated = $derived<Repeated[]>(drift?.repeated ?? []);
  const listed = $derived(driftFor(drift, openText ?? undefined));

  const GENERIC = new Set(['serif', 'sans-serif', 'monospace', 'system-ui', 'inherit']);

  const familyOf = (stack: string) => stack.split(',')[0].trim().replace(/^["']|["']$/g, '');
  const families = $derived([...new Set([...palette.fonts, ...rows.flatMap((row) => (row.family ? [familyOf(row.family)] : []))])].filter((name) => name && !GENERIC.has(name.toLowerCase())));
</script>

{#if rows.length || families.length || repeated.length}
  <section data-testid="typography">
    <h4>Typography <span class="count">{rows.length}</span></h4>
    <Paged items={rows} section={Section.Typography}>
      {#snippet children(visible)}
        <ul class="rows">
          {#each visible as row (row.id)}
            {@const style = driftFor(drift, row.name)}
            <li data-testid="type-row" data-origin={row.origin}>
              <span class="sample" data-testid="type-sample" style={sampleStyleOf(row)}>{SAMPLE_TEXT}</span>
              <span class="meta">
                {#if row.file}<button type="button" class="name" title={`${row.file}:${row.line}`} onclick={() => onopen(sourceOf(row))}>{row.name}</button>{:else}<span class="name">{row.name}</span>{/if}
                <span class="specs">
                  {#each specsOf(row) as spec (spec.label)}
                    <span class="spec" data-testid="type-spec" data-label={spec.label}><span class="label">{spec.label}</span>{spec.value}</span>
                  {/each}
                </span>
              </span>
              {#if style}
                <button type="button" class="badge" data-testid="text-badge" aria-expanded={openText === row.name} onclick={() => (openText = openText === row.name ? null : row.name)}>{styleBadge(style)}</button>
              {/if}
            </li>
            {#if listed && listed.token === row.name}
              <li class="list"><DriftList style={listed} paint="" onlink={(at) => onlink(listed.token, at)} onexcept={(at) => onexcept(listed.token, at)} onrestore={(at) => onrestore(listed.token, at)} {onopen} onclose={() => (openText = null)} /></li>
            {/if}
          {/each}
        </ul>
      {/snippet}
    </Paged>
    {#if repeated.length}
      <h4 class="fonts">Repeated one-offs <span class="count">{repeated.length}</span></h4>
      <Paged items={repeated} section={Section.RepeatedOneOffs}>
        {#snippet children(visible)}
          <ul class="repeats">
            {#each visible as one (one.label)}
              <li data-testid="type-repeat"><span class="label-text">{one.label}</span><span class="count">{one.count} places</span>
                <span class="places">
                  {#each one.places as at (`${at.file}:${at.line}:${at.col}`)}
                    <button type="button" class="place" data-testid="type-repeat-place" title={`${at.file}:${at.line}`} onclick={() => onopen(sourceOf(at))}>{at.file}:{at.line}</button>
                  {/each}
                </span>
                <button type="button" class="action" data-testid="type-create" onclick={() => onagent(textStylePrompt(one))}>Create text style</button></li>
            {/each}
          </ul>
        {/snippet}
      </Paged>
    {/if}
    {#if families.length}
      <h4 class="fonts">Loaded fonts <span class="count">{families.length}</span></h4>
      <Paged items={families} section={Section.LoadedFonts}>
        {#snippet children(visible)}
          <ul class="families">
            {#each visible as family (family)}
              <li data-testid="type-family">
                <span class="family" style:font-family={quotedFont(family)}>{family}</span>
                <span class="ramp" data-testid="type-ramp">
                  {#each rampOf(family, palette.faces ?? [], rows) as weight (weight)}
                    <span class="stop"><span class="aa" style:font-family={quotedFont(family)} style:font-weight={weight}>Aa</span><span class="weight">{weight}</span></span>
                  {/each}
                </span>
              </li>
            {/each}
          </ul>
        {/snippet}
      </Paged>
    {/if}
  </section>
{/if}

<style>
  h4 {
    margin: 0 0 12px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-weight: 600;
  }

  .fonts {
    margin-top: 32px;
  }

  .count,
  .label,
  .weight {
    color: var(--ui-text-3);
    font-weight: 400;
  }

  ul {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .rows li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 360px;
    align-items: center;
    gap: var(--ui-space-4);
    min-height: 64px;
    padding: 8px;
    border-radius: var(--ui-radius-md);
  }

  .rows li:hover {
    background: var(--ui-input);
  }

  .rows li {
    position: relative;
  }

  .rows li.list {
    display: block;
    padding: 0 8px;
  }

  .rows li.list:hover {
    background: none;
  }

  .badge {
    position: absolute;
    top: 8px;
    right: 8px;
    height: 20px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-orange);
    color: var(--ui-accent-ink);
    font: inherit;
    font-size: var(--ui-text-xs);
    font-weight: 600;
    cursor: pointer;
  }

  .repeats li {
    display: flex;
    align-items: center;
    gap: var(--ui-space-4);
    min-height: 40px;
    padding: 0 8px;
  }

  .label-text {
    font-family: var(--ui-mono);
  }

  .places {
    display: flex;
    flex: 2;
    flex-wrap: wrap;
    gap: 0 var(--ui-space-3);
    min-width: 0;
  }

  .place {
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-family: var(--ui-mono);
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .place:hover {
    color: var(--ui-text);
    text-decoration: underline;
  }

  .repeats .count {
    flex: 1;
  }

  .action {
    height: 24px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .action:hover {
    background: var(--ui-input-hover);
  }

  .sample {
    min-width: 0;
    overflow: hidden;
    color: var(--ui-text);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .meta {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    font-size: var(--ui-text-xs);
  }

  .name {
    align-self: flex-start;
    max-width: 100%;
    overflow: hidden;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text);
    font-family: var(--ui-mono);
    text-align: left;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }

  .name:hover {
    text-decoration: underline;
  }

  .specs {
    display: flex;
    flex-wrap: wrap;
    gap: 2px var(--ui-space-3);
    color: var(--ui-text-2);
  }

  .spec {
    display: inline-flex;
    gap: 4px;
  }

  .families li {
    display: flex;
    align-items: center;
    gap: var(--ui-space-6);
    min-height: 64px;
    padding: 8px;
  }

  .family {
    flex: none;
    width: 200px;
    overflow: hidden;
    font-size: 20px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ramp {
    display: flex;
    flex-wrap: wrap;
    gap: var(--ui-space-4);
  }

  .stop {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    min-width: 36px;
    font-size: var(--ui-text-xs);
  }

  .aa {
    font-size: 24px;
    line-height: 1.2;
  }

  @media (max-width: 640px) {
    .rows li {
      grid-template-columns: minmax(0, 1fr);
    }

    .families li {
      gap: var(--ui-space-3);
    }

    .family {
      flex: 1;
      width: auto;
      min-width: 0;
    }
  }
</style>
