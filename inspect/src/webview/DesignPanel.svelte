<script lang="ts">
  import { paintValue } from './css-value';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import type { ComponentRow } from '../host/component-list';
  import type { DesignEdit } from '@feega/live-edit/design-system';
  import { Kind } from '@feega/live-edit/design-kind';
  import type { TypeRow } from '@feega/live-edit/type-styles';
  import type { ButtonReport } from '@feega/live-edit/detached-buttons';
  import { DriftScope, type DesignItem, type DriftPlace, type DriftView, type Palette, type Source, type TextDriftView } from '../messages';
  import { groupsOf, placesLabel, Section, tokenEditOf, type TokenChange } from './design-groups';
  import { HAND_PROMPT, behindOf, handLabel, seeThrough, shadesOf } from './design-calm';
  import PanelMenu from './PanelMenu.svelte';
  import { modeOfTheme, valueIn } from './design-controls';
  import { resolveColour } from './design-colour';
  import { CARD_SWATCH_PX, Layout, layoutOf } from './design-look';
  import DesignEditor from './DesignEditor.svelte';
  import Frame from '@lucide/svelte/icons/frame';
  import PenTool from '@lucide/svelte/icons/pen-tool';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import DesignSample from './DesignSample.svelte';
  import DriftList from './DriftList.svelte';
  import ScaleDrift from './ScaleDrift.svelte';
  import Paged from './Paged.svelte';
  import TypographyPreview from './TypographyPreview.svelte';
  import type { PropValue } from './prop-controls';
  import { NO_PREVIEWS, type ComponentPreviews } from './component-previews.svelte';
  import ComponentsGallery from './ComponentsGallery.svelte';
  import ComponentsSection from './ComponentsSection.svelte';
  import { driftFor, styleBadge, totalLabel, unlinkedTotal } from './design-drift';
  import { tokenPreview } from './token-preview';

  type Props = { items: DesignItem[] | null; palette: Palette; theme: string; onedit: (edit: DesignEdit) => void; onopen: (at: Source) => void; onpreview: (name: string, value: string | null) => void; onsettle: (name: string, value: string) => void; onfigma: () => void; onpenpot: () => void; drift?: DriftView | null; typography?: TypeRow[]; textDrift?: TextDriftView | null; scaleDrift?: DriftView | null; buttons?: ButtonReport | null; onlink?: (scope: DriftScope, token: string, at?: DriftPlace) => void; onexcept?: (scope: DriftScope, token: string, at: DriftPlace) => void; onrestore?: (scope: DriftScope, token: string, at: DriftPlace) => void; onbutton?: (at: DriftPlace) => void; onagent?: (prompt: string) => void; components?: ComponentRow[]; onfocus?: (row: ComponentRow, props?: Record<string, PropValue>) => void; previews?: ComponentPreviews };

  let { items, palette, theme, onedit, onopen, onpreview, onsettle, onfigma, onpenpot, drift = null, typography = [], textDrift = null, scaleDrift = null, buttons = null, onlink = () => undefined, onexcept = () => undefined, onrestore = () => undefined, onbutton = () => undefined, onagent = () => undefined, components = [], onfocus = () => undefined, previews: componentShots = NO_PREVIEWS }: Props = $props();

  const KEEPS_OPEN = '[data-testid=design-card], [data-testid=design-editor], [role=dialog], .fill-popover';

  let root = $state<HTMLElement>();
  const calm = $derived(!!root?.closest('.chat-shell'));
  const mode = $derived(modeOfTheme(theme));
  const behind = $derived(behindOf(items ?? [], mode, (item) => paintOf(item)));
  const previews = tokenPreview({ show: onpreview, release: (name) => onpreview(name, null), settle: onsettle });

  $effect(() => {
    items;
    previews.caughtUp();
  });

  const groups = $derived(groupsOf(items ?? []));
  let selectedId = $state<string | null>(null);
  let openDrift = $state<string | null>(null);
  let importing = $state(false);

  const IMPORTS = [
    { tool: 'figma', label: 'Figma', icon: Frame, run: () => onfigma() },
    { tool: 'penpot', label: 'Penpot', icon: PenTool, run: () => onpenpot() }
  ];
  const IMPORT_MENU = '.import-menu';

  function imported(run: () => void) {
    importing = false;
    run();
  }

  const total = $derived(unlinkedTotal(drift));
  const listed = $derived(driftFor(drift, openDrift ?? undefined));
  const listedItem = $derived((items ?? []).find((item) => item.token === listed?.token));

  const selected = $derived((items ?? []).find((item) => item.id === selectedId) ?? null);
  const tokens = $derived(new Map((items ?? []).filter((item) => item.token).map((item) => [item.token!, valueIn(item, mode)])));
  const paintOf = (item: DesignItem) => {
    const value = valueIn(item, mode);

    return item.kind === Kind.Colour ? (resolveColour(value, tokens) ?? value) : value;
  };
  const labelOf = (item: DesignItem) => item.token ?? item.value;

  function select(id: string | null) {
    const before = (items ?? []).find((item) => item.id === selectedId);
    if (before?.token && before.id !== id) {
      previews.close(before.token);
    }
    selectedId = id;
  }

  function commitToken(item: DesignItem, change: TokenChange) {
    previews.show(item.token!, change.value);
    previews.save(item.token!);
    onedit(tokenEditOf(item, mode, change));
  }

  function replace(edit: DesignEdit) {
    onedit(edit);
    select(null);
  }

  function escape(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      importing = false;
    }
    if (event.key === 'Escape' && selected) {
      select(null);
    }
  }

  function outside(event: PointerEvent) {
    if (!(event.target as Element).closest(IMPORT_MENU)) {
      importing = false;
    }
    if (selected && !(event.target as Element).closest(KEEPS_OPEN)) {
      select(null);
    }
  }
</script>

<svelte:window onkeydown={escape} onpointerdown={outside} />

<div class="design" class:calm data-testid="design-panel" bind:this={root}>
  <div class="gallery">
    <div class="hero">
      <h1>design system</h1>
      {#if calm}
        <PanelMenu label="Bring in a design" text="bring in a design" rows={[{ id: 'figma-open', label: 'Figma', run: onfigma }, { id: 'penpot-open', label: 'Penpot', run: onpenpot }]} />
      {/if}
      <div class="imports">
        {#each IMPORTS as entry (entry.tool)}
          <button type="button" class="quiet" data-testid="{entry.tool}-open" onclick={entry.run}><entry.icon size={14} />Import from {entry.label}</button>
        {/each}
      </div>
      <div class="import-menu">
        <button type="button" class="quiet" data-testid="import-menu" aria-haspopup="menu" aria-expanded={importing} onclick={() => (importing = !importing)}>Import<ChevronDown size={14} /></button>
        {#if importing}
          <div class="menu" role="menu" data-testid="import-menu-items">
            {#each IMPORTS as entry (entry.tool)}
              <button type="button" role="menuitem" data-import={entry.tool} onclick={() => imported(entry.run)}><entry.icon size={14} />{entry.label}</button>
            {/each}
          </div>
        {/if}
      </div>
    </div>
    {#if total > 0 && calm}
      <p class="total hand" data-testid="drift-total">{handLabel(total)}<button type="button" class="fix" data-testid="drift-fix" onclick={() => onagent(HAND_PROMPT)}>ask your agent</button></p>
    {:else if total > 0}
      <p class="total" data-testid="drift-total">{totalLabel(total)}</p>
    {/if}
    {#if items === null}
      <p class="empty loading" data-testid="design-loading"><span class="spin"><LoaderCircle size={14} /></span>Reading the project's colours, fonts and spacing</p>
    {:else if !groups.length}
      <p class="empty">No colours, fonts, spacing or shadows found in the project yet.</p>
    {/if}
    {#each groups as group (group.title)}
      {@const layout = layoutOf(group.kind)}
      {#if calm && group.title === Section.Colours}
        {#each shadesOf(group.items, mode) as family (family.family)}
          <section data-kind={group.kind} data-testid="design-group">
            <h4>{family.family} <span class="count">{family.shades.length}</span></h4>
            <div class="grid" data-layout={layout}>
              {#each family.shades as shade (shade.item.id)}
                {@const style = driftFor(drift, shade.item.token)}
                <div class="cell">
                  <button type="button" class="card" data-testid="design-card" data-id={shade.item.id} data-layout={layout} aria-pressed={shade.item.id === selectedId} onclick={() => select(shade.item.id)}>
                    <span class="visual"><span class="chip" class:dashed={paintOf(shade.item).startsWith('var(')} style="background: {seeThrough(paintOf(shade.item)) ? `linear-gradient(${paintValue(paintOf(shade.item))},${paintValue(paintOf(shade.item))}), ${behind}` : paintValue(paintOf(shade.item))}"></span></span>
                    <span class="text">
                      <span class="name">{shade.name}{#if seeThrough(paintOf(shade.item))} <span class="through">see through</span>{/if}</span>
                      {#if style}<span class="hand">written by hand {style.occurrences.length} times</span>{/if}
                      <span class="value vars" title={shade.tokens.join(', ')}>{shade.tokens.join(' · ')}</span>
                    </span>
                  </button>
                  {#if style}
                    <button type="button" class="use" data-testid="drift-badge" data-token={shade.item.token} aria-expanded={openDrift === shade.item.token} onclick={() => (openDrift = openDrift === shade.item.token ? null : shade.item.token!)}>use this one</button>
                  {/if}
                </div>
              {/each}
            </div>
            {#if listed && listedItem && family.shades.some((shade) => shade.item === listedItem)}
              <DriftList style={listed} paint={paintOf(listedItem)} onlink={(at) => onlink(DriftScope.Colour, listed.token, at)} onexcept={(at) => onexcept(DriftScope.Colour, listed.token, at)} onrestore={(at) => onrestore(DriftScope.Colour, listed.token, at)} {onopen} onclose={() => (openDrift = null)} />
            {/if}
          </section>
        {/each}
      {:else}
      <section data-kind={group.kind} data-testid="design-group">
        <h4>{group.title} <span class="count">{group.items.length}</span></h4>
        <Paged items={group.items} section={group.title}>
          {#snippet children(visible)}
            <div class="grid" data-layout={layout} data-paged-grid>
              {#each visible as item (item.id)}
                {@const style = driftFor(drift, item.token)}
                <div class="cell">
                  <button type="button" class="card" data-testid="design-card" data-id={item.id} data-layout={layout} aria-pressed={item.id === selectedId} onclick={() => select(item.id)}>
                    <span class="visual"><DesignSample {item} value={paintOf(item)} height={CARD_SWATCH_PX} /></span>
                    <span class="text">
                      <span class="name" title={labelOf(item)}>{labelOf(item)}</span>
                      {#if valueIn(item, mode) !== labelOf(item)}<span class="value" title={valueIn(item, mode)}>{valueIn(item, mode)}</span>{/if}
                    </span>
                    <span class="uses">{placesLabel(item.count)}</span>
                  </button>
                  {#if style}
                    <button type="button" class="badge" data-testid="drift-badge" data-token={item.token} aria-expanded={openDrift === item.token} onclick={() => (openDrift = openDrift === item.token ? null : item.token!)}>{styleBadge(style)}</button>
                  {/if}
                </div>
              {/each}
            </div>
          {/snippet}
        </Paged>
        {#if listed && listedItem && group.items.includes(listedItem)}
          <DriftList style={listed} paint={paintOf(listedItem)} onlink={(at) => onlink(DriftScope.Colour, listed.token, at)} onexcept={(at) => onexcept(DriftScope.Colour, listed.token, at)} onrestore={(at) => onrestore(DriftScope.Colour, listed.token, at)} {onopen} onclose={() => (openDrift = null)} />
        {/if}
      </section>
      {/if}
    {/each}
    <TypographyPreview rows={typography} {palette} {onopen} drift={textDrift} onlink={(token, at) => onlink(DriftScope.Text, token, at)} onexcept={(token, at) => onexcept(DriftScope.Text, token, at)} onrestore={(token, at) => onrestore(DriftScope.Text, token, at)} {onagent} />
    <ScaleDrift drift={scaleDrift} {onopen} onlink={(token, at) => onlink(DriftScope.Scale, token, at)} onexcept={(token, at) => onexcept(DriftScope.Scale, token, at)} onrestore={(token, at) => onrestore(DriftScope.Scale, token, at)} />
    <ComponentsGallery rows={components} {onfocus} previews={componentShots} />
    <ComponentsSection report={buttons} {onopen} {onagent} onexcept={onbutton} />
  </div>
  {#if selected}
    {#key selected.id}
      <DesignEditor item={selected} {mode} {palette} onpreview={(value) => selected.token && previews.show(selected.token, value)} oncommit={(change) => commitToken(selected, change)} onreplace={replace} {onopen} onclose={() => select(null)} />
    {/key}
  {/if}
</div>

<style>
  .design {
    display: flex;
    height: 100%;
    min-height: 0;
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  .gallery {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 32px;
    min-width: 0;
    padding: 32px 40px 48px;
    overflow: auto;
  }

  .hero {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--ui-space-3);
  }

  .imports {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--ui-space-2);
  }

  .import-menu {
    display: none;
    position: relative;
  }

  .menu {
    position: absolute;
    top: calc(100% + 4px);
    right: 0;
    z-index: 10;
    display: flex;
    flex-direction: column;
    min-width: 140px;
    padding: 4px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-menu);
    box-shadow: 0 0 0 1px var(--ui-divider);
  }

  .menu button {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
    text-align: left;
    cursor: pointer;
  }

  .menu button:hover {
    background: var(--ui-input);
  }

  @media (max-width: 640px) {
    .imports {
      display: none;
    }

    .import-menu {
      display: block;
    }

    .gallery {
      gap: 24px;
      padding: 16px 16px calc(var(--phone-nav-room, 140px) + env(safe-area-inset-bottom));
    }

    .hero {
      flex-direction: column;
      align-items: flex-start;
    }

    .total {
      margin-top: 0;
    }

    .grid[data-layout='cards'] {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .card[data-layout='rows'] .visual {
      width: 96px;
    }
  }

  h1 {
    margin: 0;
    font-size: clamp(32px, 3.5vw, 48px);
    font-weight: 600;
    letter-spacing: -0.05em;
    line-height: 1.05;
  }

  h4 {
    margin: 0 0 12px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-weight: 600;
  }

  .count,
  .uses,
  .value {
    color: var(--ui-text-3);
    font-weight: 400;
  }

  .grid {
    display: grid;
    gap: 12px;
  }

  .grid[data-layout='cards'] {
    grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
  }

  .grid[data-layout='rows'] {
    grid-template-columns: 1fr;
    gap: 2px;
  }

  .cell {
    position: relative;
    display: flex;
    min-width: 0;
  }

  .cell > .card {
    flex: 1;
  }

  .badge {
    position: absolute;
    top: 14px;
    right: 14px;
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

  .badge[aria-expanded='true'] {
    outline: 2px solid var(--ui-text);
    outline-offset: 1px;
  }

  .total {
    margin: -20px 0 0;
    color: var(--ui-orange);
    font-size: var(--ui-text-sm);
    font-weight: 600;
  }

  .card {
    display: flex;
    align-items: stretch;
    min-width: 0;
    overflow: hidden;
    padding: 8px;
    border: 0;
    border-radius: var(--ui-radius-md);
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .card:hover {
    background: var(--ui-input);
  }

  .card[aria-pressed='true'] {
    background: var(--ui-input);
    outline: 2px solid var(--ui-accent);
    outline-offset: -2px;
  }

  .card[data-layout='cards'] {
    flex-direction: column;
    gap: 8px;
    height: 132px;
  }

  .card[data-layout='rows'] {
    align-items: center;
    gap: var(--ui-space-3);
    height: 44px;
  }

  .visual {
    display: flex;
    align-items: center;
    min-width: 0;
    overflow: hidden;
  }

  .card[data-layout='cards'] .visual {
    flex: none;
    justify-content: center;
    height: 72px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
  }

  .card[data-layout='cards'] :global(.sample[data-kind='colour']) {
    border-radius: var(--ui-radius-sm);
  }

  .card[data-layout='rows'] .visual {
    flex: none;
    width: 160px;
    font-size: 20px;
  }

  .text {
    display: flex;
    min-width: 0;
    overflow: hidden;
    flex-direction: column;
    gap: 2px;
  }

  .card[data-layout='rows'] .text {
    flex: 1;
    flex-direction: row;
    align-items: baseline;
    gap: var(--ui-space-3);
  }

  .name,
  .value {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .name {
    flex: none;
    max-width: 100%;
    font-family: var(--ui-mono);
    font-size: var(--ui-text-xs);
  }

  .value {
    flex: 1;
    font-size: var(--ui-text-xs);
  }

  .uses {
    flex: none;
    font-size: var(--ui-text-xs);
  }

  .card[data-layout='cards'] .uses {
    display: none;
  }

  .quiet {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    height: 28px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  .quiet:hover {
    background: var(--ui-input-hover);
  }

  .empty {
    margin: 0;
    color: var(--ui-text-2);
  }

  .loading {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .spin {
    display: grid;
    animation: turn 1s linear infinite;
  }

  .calm .imports {
    display: none;
  }

  .calm .gallery {
    gap: 32px;
    padding: 56px 24px 32px;
    overflow: visible;
  }

  .calm h1 {
    font-size: 28px;
    letter-spacing: -0.045em;
  }

  .calm h4 {
    margin: 0 0 14px;
    font-size: 15px;
    font-weight: 500;
    text-transform: lowercase;
  }

  .calm .grid[data-layout='cards'] {
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    gap: 12px;
  }

  .calm .card {
    padding: 12px;
    border-radius: 18px;
    background: #1c1c1c;
  }

  .calm .card:hover {
    background: #242424;
  }

  .calm .card[data-layout='cards'] {
    height: auto;
    min-height: 150px;
  }

  .calm .card[data-layout='cards'] .visual {
    height: 64px;
    border-radius: 12px;
    background: none;
  }

  .calm .text {
    overflow: visible;
  }

  .calm .name {
    font-family: inherit;
    font-size: 15px;
    white-space: normal;
  }

  .calm .vars {
    flex: none;
    font-family: var(--ui-mono);
    font-size: 11px;
    white-space: normal;
    overflow-wrap: anywhere;
  }

  .calm .hero {
    align-items: flex-start;
  }

  .calm .total {
    margin: -16px 0 0;
    color: var(--ui-text-2);
    font-size: 15px;
    font-weight: 400;
  }

  .calm .chip {
    display: block;
    width: 100%;
    height: 64px;
    border-radius: 12px;
  }

  .calm .chip.dashed {
    border: 1px dashed #808080;
  }

  .calm .through {
    margin-left: 6px;
  }

  .calm .through,
  .calm .hand {
    color: var(--ui-text-3);
    font-size: 12px;
    font-weight: 400;
  }

  .calm .use {
    position: absolute;
    right: 12px;
    bottom: 12px;
    display: none;
    padding: 4px 10px;
    border: 0;
    border-radius: 12px;
    background: #2a2a2a;
    color: var(--ui-text);
    font: inherit;
    font-size: 12px;
    cursor: pointer;
  }

  .calm .cell:hover .use,
  .calm .use:focus-visible {
    display: block;
  }

  .calm .fix {
    margin-left: 12px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-orange);
    font: inherit;
    cursor: pointer;
  }

  @keyframes turn {
    to {
      transform: rotate(360deg);
    }
  }
</style>
