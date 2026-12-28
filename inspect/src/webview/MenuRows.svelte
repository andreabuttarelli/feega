<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Segmented from './Segmented.svelte';
  import { PAGE_SIZE, RowKind, pageGroups, type MenuGroup, type MenuRow } from './menu-rows';

  type Many = Extract<MenuRow, { kind: RowKind.Many }>;
  type Page = Extract<MenuRow, { kind: RowKind.Page }>;

  type Props = { groups: MenuGroup[]; onclose: () => void; onchosen?: () => void; page?: string | null };

  const SCROLL_MORE_PX = 48;

  let { groups, onclose, onchosen = () => undefined, page = $bindable(null) }: Props = $props();

  let query = $state('');
  let shown = $state(PAGE_SIZE);
  let searchEl = $state<HTMLInputElement | null>(null);

  const rows = $derived(groups.flat());
  const opened = $derived(rows.find((row): row is Many | Page => (row.kind === RowKind.Many || row.kind === RowKind.Page) && row.id === page) ?? null);
  const paged = $derived(opened?.kind === RowKind.Page ? pageGroups(opened.groups, opened.search ? query : '', shown) : null);

  $effect(() => {
    void page;
    query = '';
    shown = PAGE_SIZE;
  });

  $effect(() => {
    void query;
    shown = PAGE_SIZE;
  });

  $effect(() => {
    if (opened?.kind === RowKind.Page && opened.search) {
      searchEl?.focus();
    }
  });

  function showMore() {
    shown += PAGE_SIZE;
  }

  function onScroll(event: Event) {
    if (!paged?.remaining) {
      return;
    }
    const el = event.currentTarget as HTMLElement;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - SCROLL_MORE_PX) {
      showMore();
    }
  }

  function labelOf(row: Many): string {
    return row.options.find((one) => one.value === row.value)?.label ?? row.value;
  }
</script>

{#snippet leading(row: MenuRow)}
  {@const Icon = row.icon}
  {#if row.mark?.logo}
    <svg class="fm-logo" data-testid="menu-mark" width="20" height="20" viewBox={row.mark.logo.viewBox} fill="currentColor" aria-hidden="true"><path d={row.mark.logo.path} /></svg>
  {:else if row.mark}
    <span class="fm-initial" data-testid="menu-mark-initial" aria-hidden="true">{row.mark.initial}</span>
  {:else if Icon}
    <Icon size={20} />
  {/if}
{/snippet}

{#snippet list(set: MenuGroup[])}
  {#each set as group, g (g)}
    <div class="fm-group">
      {#each group as row (row.id)}
        {#if row.kind === RowKind.Action}
          <button type="button" class="fm-row" data-testid="menu-row-{row.id}" onclick={() => (onclose(), row.run())}>{@render leading(row)}<span class="fm-name">{row.label}</span>{#if row.more}<ChevronRight size={16} />{/if}</button>
        {:else if row.kind === RowKind.Pick}
          <button type="button" class="fm-row" role="menuitemradio" aria-checked={row.on} data-testid="menu-row-{row.id}" onclick={row.run}>{@render leading(row)}<span class="fm-name">{row.label}</span>{#if row.on}<Check size={16} />{/if}</button>
        {:else if row.kind === RowKind.Head}
          <p class="fm-sub">{row.label}</p>
        {:else if row.kind === RowKind.Note}
          <p class="fm-note" data-testid="menu-note-{row.id}">{row.label}</p>
          {#if row.action}{@const action = row.action}<button type="button" class="fm-row" data-testid="menu-row-{row.id}" onclick={action.run}><span class="fm-name">{action.label}</span></button>{/if}
        {:else if row.kind === RowKind.Page}
          <button type="button" class="fm-row" aria-haspopup="menu" data-testid="menu-row-{row.id}" onclick={() => (page = row.id)}>
            {@render leading(row)}<span class="fm-name">{row.label}</span>{#if row.value}<span class="fm-value">{row.value}</span>{/if}<ChevronRight size={16} />
          </button>
        {:else if row.kind === RowKind.Toggle}
          <button type="button" class="fm-row" role="switch" aria-checked={row.on} data-testid="menu-row-{row.id}" onclick={() => row.set(!row.on)}>
            {@render leading(row)}<span class="fm-name">{row.label}</span>
            <span class="track" class:on={row.on} aria-hidden="true"><span class="thumb"></span></span>
          </button>
        {:else if row.kind === RowKind.Few}
          <div class="fm-row few" data-testid="menu-row-{row.id}">
            {@render leading(row)}<span class="fm-name">{row.label}</span>
            <Segmented options={row.options} value={row.value} label={row.label} testid="menu-option-{row.id}" onpick={row.set} />
          </div>
        {:else}
          <button type="button" class="fm-row" aria-haspopup="menu" data-testid="menu-row-{row.id}" onclick={() => (page = row.id)}>
            {@render leading(row)}<span class="fm-name">{row.label}</span>
            <span class="fm-value">{labelOf(row)}</span>
            <ChevronRight size={16} />
          </button>
        {/if}
      {/each}
    </div>
  {/each}
{/snippet}

{#if opened}
  <div class="fm-group" data-testid="menu-page">
    <button type="button" class="fm-row back" data-testid="menu-back" onclick={() => (page = null)}><ChevronLeft size={18} /><span class="fm-name">{opened.label}</span></button>
    {#if opened.kind === RowKind.Page && paged}
      {#if opened.search}<input bind:this={searchEl} class="fm-search" type="search" placeholder="search" aria-label="search" data-testid="menu-search" bind:value={query} />{/if}
      <div class="fm-scroll" onscroll={onScroll}>
        {@render list(paged.groups)}
        {#if opened.search && query.trim() !== '' && paged.matched === 0}<p class="fm-note" data-testid="menu-empty">no matches</p>{/if}
        {#if paged.remaining > 0}<button type="button" class="fm-row fm-more" data-testid="menu-show-more" onclick={showMore}><span class="fm-name">show more ({paged.remaining})</span></button>{/if}
      </div>
    {:else if opened.kind === RowKind.Many}
      {#each opened.options as option (option.value)}
        <button type="button" class="fm-row" role="menuitemradio" aria-checked={option.value === opened.value} data-testid="menu-choice-{option.value}" onclick={() => (opened.set(option.value), (page = null), onchosen())}>
          <span class="fm-name">{option.label}</span>
          {#if option.tag}<span class="fm-tag" data-testid="menu-tag-{option.value}">{option.tag}</span>{/if}
          {#if option.value === opened.value}<Check size={16} />{/if}
        </button>
        {#if option.hint}<p class="fm-note" data-testid="menu-hint-{option.value}">{option.hint}</p>{/if}
      {/each}
    {/if}
  </div>
{:else}
  {@render list(groups)}
{/if}

<style>
  .fm-scroll {
    max-height: 240px;
    overflow-y: auto;
  }

  .fm-search {
    margin: 4px 8px;
    padding: 6px 8px;
    font: inherit;
    border: 1px solid var(--ui-border);
    border-radius: 8px;
    background: transparent;
    color: inherit;
  }

  .fm-sub,
  .fm-note {
    margin: 6px var(--sh-row-pad) 4px;
    color: var(--ui-text-3);
    font-size: var(--sh-t15);
  }

  .fm-tag {
    margin-left: auto;
    color: var(--ui-text-3);
    font-size: var(--sh-t15);
  }

  .fm-group {
    display: flex;
    flex-direction: column;
  }

  .fm-group + .fm-group {
    margin-top: var(--sh-menu-pad);
    padding-top: var(--sh-menu-pad);
  }

  .fm-row {
    width: 100%;
  }

  .fm-initial {
    flex: none;
    width: var(--sh-icon, 20px);
    text-align: center;
    font-weight: 600;
    color: var(--ui-text-2);
  }

  .back,
  .fm-more {
    color: var(--ui-text-2);
  }

  .track {
    position: relative;
    flex: none;
    width: calc(var(--sh-switch) * 1.64);
    height: var(--sh-switch);
    border-radius: 11px;
    background: #3a3a3a;
    transition: background 120ms;
  }

  .track.on {
    background: var(--ui-accent);
  }

  .thumb {
    position: absolute;
    top: 3px;
    left: 3px;
    width: calc(var(--sh-switch) - 6px);
    height: calc(var(--sh-switch) - 6px);
    border-radius: 50%;
    background: #fff;
    transition: transform 120ms;
  }

  .track.on .thumb {
    transform: translateX(calc(var(--sh-switch) * 0.64));
  }

  .fm-row:has(:focus-visible) {
    background: var(--sh-hover);
  }
</style>
