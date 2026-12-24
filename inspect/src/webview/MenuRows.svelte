<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import { RowKind, type MenuGroup, type MenuRow } from './menu-rows';

  type Many = Extract<MenuRow, { kind: RowKind.Many }>;
  type Page = Extract<MenuRow, { kind: RowKind.Page }>;

  type Props = { groups: MenuGroup[]; onclose: () => void; page?: string | null };

  let { groups, onclose, page = $bindable(null) }: Props = $props();

  const rows = $derived(groups.flat());
  const opened = $derived(rows.find((row): row is Many | Page => (row.kind === RowKind.Many || row.kind === RowKind.Page) && row.id === page) ?? null);

  function labelOf(row: Many): string {
    return row.options.find((one) => one.value === row.value)?.label ?? row.value;
  }

  function arrows(event: KeyboardEvent, row: Extract<MenuRow, { kind: RowKind.Few }>) {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) {
      return;
    }
    event.preventDefault();
    const at = row.options.findIndex((one) => one.value === row.value);
    const next = row.options[(at + step + row.options.length) % row.options.length];
    row.set(next.value);
    queueMicrotask(() => (event.currentTarget as HTMLElement).parentElement?.querySelector<HTMLElement>('[aria-checked=true]')?.focus());
  }
</script>

{#snippet list(set: MenuGroup[])}
  {#each set as group, g (g)}
    <div class="fm-group">
      {#each group as row (row.id)}
        {@const Icon = row.icon}
        {#if row.kind === RowKind.Action}
          <button type="button" class="fm-row" data-testid="menu-row-{row.id}" onclick={() => (onclose(), row.run())}>{#if Icon}<Icon size={20} />{/if}<span class="fm-name">{row.label}</span></button>
        {:else if row.kind === RowKind.Pick}
          <button type="button" class="fm-row" role="menuitemradio" aria-checked={row.on} data-testid="menu-row-{row.id}" onclick={row.run}><span class="fm-name">{row.label}</span>{#if row.on}<Check size={16} />{/if}</button>
        {:else if row.kind === RowKind.Head}
          <p class="fm-sub">{row.label}</p>
        {:else if row.kind === RowKind.Note}
          <p class="fm-note" data-testid="menu-note-{row.id}">{row.label}</p>
          {#if row.action}{@const action = row.action}<button type="button" class="fm-row" data-testid="menu-row-{row.id}" onclick={action.run}><span class="fm-name">{action.label}</span></button>{/if}
        {:else if row.kind === RowKind.Page}
          <button type="button" class="fm-row" aria-haspopup="menu" data-testid="menu-row-{row.id}" onclick={() => (page = row.id)}>
            {#if Icon}<Icon size={20} />{/if}<span class="fm-name">{row.label}</span>{#if row.value}<span class="fm-value">{row.value}</span>{/if}<ChevronRight size={16} />
          </button>
        {:else if row.kind === RowKind.Toggle}
          <button type="button" class="fm-row" role="switch" aria-checked={row.on} data-testid="menu-row-{row.id}" onclick={() => row.set(!row.on)}>
            {#if Icon}<Icon size={20} />{/if}<span class="fm-name">{row.label}</span>
            <span class="track" class:on={row.on} aria-hidden="true"><span class="thumb"></span></span>
          </button>
        {:else if row.kind === RowKind.Few}
          <div class="fm-row few" data-testid="menu-row-{row.id}">
            {#if Icon}<Icon size={20} />{/if}<span class="fm-name" id="label-{row.id}">{row.label}</span>
            <div class="seg" role="radiogroup" aria-labelledby="label-{row.id}">
              {#each row.options as option (option.value)}
                <button type="button" role="radio" class="seg-option" class:on={option.value === row.value} aria-checked={option.value === row.value} tabindex={option.value === row.value ? 0 : -1} data-testid="menu-option-{row.id}-{option.value}" onclick={() => row.set(option.value)} onkeydown={(event) => arrows(event, row)}>{option.label}</button>
              {/each}
            </div>
          </div>
        {:else}
          <button type="button" class="fm-row" aria-haspopup="menu" data-testid="menu-row-{row.id}" onclick={() => (page = row.id)}>
            {#if Icon}<Icon size={20} />{/if}<span class="fm-name">{row.label}</span>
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
    {#if opened.kind === RowKind.Page}
      {@render list(opened.groups)}
    {:else}
      {#each opened.options as option (option.value)}
        <button type="button" class="fm-row" role="menuitemradio" aria-checked={option.value === opened.value} data-testid="menu-choice-{option.value}" onclick={() => (opened.set(option.value), (page = null))}>
          <span class="fm-name">{option.label}</span>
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
  .fm-sub,
  .fm-note {
    margin: 8px 14px 4px;
    color: var(--ui-text-3);
    font-size: 15px;
  }

  .fm-group {
    display: flex;
    flex-direction: column;
  }

  .fm-group + .fm-group {
    margin-top: 8px;
    padding-top: 8px;
  }

  .fm-row {
    width: 100%;
  }

  .back {
    color: var(--ui-text-2);
  }

  .track {
    position: relative;
    flex: none;
    width: 36px;
    height: 22px;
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
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: #fff;
    transition: transform 120ms;
  }

  .track.on .thumb {
    transform: translateX(14px);
  }

  .fm-row:has(:focus-visible) {
    background: #262626;
  }

  .seg {
    display: flex;
    flex: none;
    gap: 2px;
    padding: 2px;
    border-radius: 16px;
    background: #2a2a2a;
  }

  .seg-option {
    height: 28px;
    padding: 0 12px;
    border: 0;
    border-radius: 14px;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: 14px;
    cursor: pointer;
  }

  .seg-option.on {
    background: #fff;
    color: #111;
  }
</style>
