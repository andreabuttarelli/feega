<script lang="ts">
  import LayoutDashboard from '@lucide/svelte/icons/layout-dashboard';
  import Plus from '@lucide/svelte/icons/plus';
  import Search from '@lucide/svelte/icons/search';
  import Workflow from '@lucide/svelte/icons/workflow';
  import { NavTab } from './phone';
  import { searchItems, searchShown, type ProjectItem } from './phone-project';

  type Props = { tone: { bg: string | null; ink: string }; tab: NavTab; pages: ProjectItem[]; boards: ProjectItem[]; flows: ProjectItem[]; ontab: (tab: NavTab) => void; onopen: (tab: NavTab, id: string) => void; onnew: (tab: NavTab, name: string) => void };

  let { tone, tab, pages, boards, flows, ontab, onopen, onnew }: Props = $props();

  const TABS = [NavTab.Pages, NavTab.Boards, NavTab.Flows] as const;
  const NEW_LABEL: Partial<Record<NavTab, string>> = { [NavTab.Pages]: 'new page', [NavTab.Boards]: 'new board' };

  let query = $state('');
  let naming = $state(false);
  let name = $state('');

  const items = $derived({ [NavTab.Pages]: pages, [NavTab.Boards]: boards, [NavTab.Flows]: flows } as Record<string, ProjectItem[]>);
  const all = $derived(items[tab] ?? []);
  const shown = $derived(searchItems(all, query));

  function pick(one: NavTab) {
    query = '';
    naming = false;
    ontab(one);
  }

  function startNew() {
    if (tab === NavTab.Pages) {
      naming = true;
      return;
    }
    onnew(tab, '');
  }

  function create(event: Event) {
    event.preventDefault();
    if (name.trim() === '') {
      return;
    }
    onnew(tab, name);
    name = '';
    naming = false;
  }
</script>

<div class="tabs" role="tablist">
  {#each TABS as one (one)}
    <button type="button" role="tab" aria-selected={tab === one} class:on={tab === one} data-testid={`project-tab-${one}`} onclick={() => pick(one)}>{one}</button>
  {/each}
</div>

{#if naming}
  <form class="field" onsubmit={create}>
    <!-- svelte-ignore a11y_autofocus -->
    <input bind:value={name} placeholder="page name, like about" aria-label="page name" spellcheck="false" autocapitalize="off" autocomplete="off" enterkeyhint="done" autofocus data-testid="project-new-name" />
    <button type="submit" class="make" data-testid="project-new-make">create</button>
  </form>
{/if}

{#if searchShown(all.length)}
  <label class="field search">
    <Search size={18} />
    <input bind:value={query} type="search" placeholder="search {tab}" aria-label="search" spellcheck="false" autocapitalize="off" autocomplete="off" enterkeyhint="search" data-testid="project-search" />
  </label>
{/if}

<ul class="grid" data-testid="project-list">
  {#if NEW_LABEL[tab] && !naming}
    <li>
      <button type="button" class="item add" data-testid="project-new" onclick={startNew}>
        <span class="thumb"><Plus size={28} /></span>
        <b>{NEW_LABEL[tab]}</b>
      </button>
    </li>
  {/if}
  {#each shown as item (item.id)}
    <li>
      <button type="button" class="item" class:on={item.current} data-testid="project-item" onclick={() => onopen(tab, item.id)}>
        <span class="thumb" style:--tile-bg={tone.bg} style:--tile-ink={tone.ink}>
          {#if item.image}<img src={item.image} alt="" loading="lazy" decoding="async" draggable="false" />{:else if tab === NavTab.Flows}<Workflow size={28} />{:else if tab === NavTab.Boards && item.sketch?.length}<span class="sketch" aria-hidden="true">{#each item.sketch as box}<span class="piece {box.kind}" style:left="{box.left}%" style:top="{box.top}%" style:width="{box.width}%" style:height="{box.height}%">{box.words}</span>{/each}</span>{:else if tab === NavTab.Boards}<LayoutDashboard size={28} />{:else if tab === NavTab.Pages}<span class="title">{item.name}</span>{/if}
        </span>
        <b>{item.name}</b>
        {#if item.note}<small>{item.note}</small>{/if}
      </button>
    </li>
  {:else}
    <li class="empty">{query.trim() === '' ? 'nothing here yet' : 'nothing matches'}</li>
  {/each}
</ul>

<style>
  .tabs {
    display: flex;
    gap: 6px;
    margin-bottom: 14px;
  }

  button {
    font: inherit;
  }

  .tabs button {
    height: 44px;
    padding: 0 15px;
    border: 0;
    border-radius: 22px;
    background: none;
    color: var(--ui-text-2);
    font-size: 15px;
  }

  .tabs .on {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .field {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 14px;
    padding: 0 6px 0 14px;
    border-radius: 16px;
    background: var(--ui-input);
    color: var(--ui-text-2);
  }

  .field input {
    flex: 1;
    min-width: 0;
    height: 48px;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: 16px;
    outline: none;
  }

  .make {
    height: 36px;
    padding: 0 14px;
    border: 0;
    border-radius: 18px;
    background: var(--phone-pick);
    color: #fff;
    font-size: 15px;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px 12px;
    margin: 0;
    padding: 0 0 24px;
    list-style: none;
  }

  .item {
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 100%;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text);
    text-align: left;
  }

  .thumb {
    display: grid;
    place-items: center;
    box-sizing: border-box;
    width: 100%;
    height: 190px;
    margin-bottom: 6px;
    overflow: hidden;
    border-radius: 16px;
    background: var(--ui-input);
    color: var(--ui-text-2);
  }

  .thumb {
    position: relative;
  }

  .add .thumb {
    border: 1.5px dashed var(--ui-line-strong);
    background: none;
  }

  .item.on .thumb::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    box-shadow: inset 0 0 0 2.5px var(--phone-pick);
  }

  .sketch {
    position: relative;
    width: 100%;
    aspect-ratio: 1;
  }

  .piece {
    position: absolute;
    display: block;
    overflow: hidden;
    border-radius: 4px;
    background: var(--ui-line-strong);
    color: var(--ui-text);
    font-size: 9px;
    line-height: 1.15;
    padding: 2px 3px;
    box-sizing: border-box;
  }

  .piece.text,
  .piece.doc {
    background: var(--ui-input-hover, var(--ui-line-strong));
  }

  .piece.frame {
    background: var(--phone-pick);
    opacity: 0.55;
  }

  .title {
    align-self: start;
    padding: 18px 16px;
    overflow-wrap: anywhere;
    font-size: 26px;
    font-weight: 500;
    letter-spacing: -0.03em;
    line-height: 1.05;
    text-align: left;
  }

  .thumb:has(.title) {
    place-items: start stretch;
    background: var(--tile-bg, var(--ui-input));
    color: var(--tile-ink, var(--ui-text));
  }

  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top;
  }

  b {
    overflow: hidden;
    font-size: 15px;
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  small,
  .empty {
    overflow: hidden;
    color: var(--ui-text-2);
    font-size: 13px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .empty {
    grid-column: 1 / -1;
  }
</style>
