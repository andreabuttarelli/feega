<script lang="ts">
  import { Popover } from 'bits-ui';
  import Check from '@lucide/svelte/icons/check';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import CreditCard from '@lucide/svelte/icons/credit-card';
  import Folder from '@lucide/svelte/icons/folder';
  import MessageCircle from '@lucide/svelte/icons/message-circle';
  import LogIn from '@lucide/svelte/icons/log-in';
  import Cloud from '@lucide/svelte/icons/cloud';
  import { isChosen, NO_PROJECT, placeLabel, projectCountOf, shownOf, PlaceRowKind, PlaceWhere, type PlaceChoice, type PlaceRow, type PlaceSection } from './chat-place';

  type Props = {
    project?: string;
    computer: string;
    icon?: string | null;
    sections: PlaceSection[];
    chosen: PlaceChoice;
    onpick: (row: PlaceRow) => void;
    onopen?: () => void;
  };

  const ICON_PX = 14;
  const ROW_ICON_PX = 16;

  let { project, computer, icon = null, sections, chosen, onpick, onopen }: Props = $props();

  let open = $state(false);
  let whole = $state<string[]>([]);

  const label = $derived(placeLabel(project, computer));

  const rowsOf = (section: PlaceSection): PlaceRow[] => (whole.includes(section.label) ? section.rows : shownOf(section.rows, section.computer === chosen.computer ? chosen.key : undefined));

  const nameOf = (row: PlaceRow): string => {
    if (row.kind === PlaceRowKind.Free) {
      return NO_PROJECT;
    }
    if (row.kind === PlaceRowKind.Folder) {
      return 'Open a folder';
    }
    if (row.kind === PlaceRowKind.SignIn) {
      return 'Sign in';
    }
    if (row.kind === PlaceRowKind.Plans) {
      return 'See plans';
    }

    return row.name;
  };

  const noteOf = (row: PlaceRow): string | null => (row.kind === PlaceRowKind.Free ? row.note : null);

  const cloudRow = (row: PlaceRow): boolean => row.kind === PlaceRowKind.Project && row.where === PlaceWhere.Cloud;

  const keyOf = (row: PlaceRow): string => {
    if (row.kind === PlaceRowKind.Project) {
      return `${row.where}:${row.computer}:${row.key}`;
    }

    return row.kind;
  };

  function pick(row: PlaceRow) {
    open = false;
    onpick(row);
  }
</script>

<Popover.Root bind:open onOpenChange={(now) => now && onopen?.()}>
  <Popover.Trigger class="place-chip" aria-label="Where this chat runs" data-testid="place-chip">
    {#if project && icon}<img class="place-mark" src={icon} alt="" />{:else if project}<Folder size={ICON_PX} />{:else}<MessageCircle size={ICON_PX} />{/if}
    <span class="place-name">{label}</span>
    <ChevronDown size={12} />
  </Popover.Trigger>
  <Popover.Portal>
    <Popover.Content class="place-menu fm-kit fmenu" side="top" align="start" sideOffset={6} collisionPadding={8} data-testid="place-menu">
      {#each sections as section (section.computer ?? section.label)}
        {@const rows = rowsOf(section)}
        <div class="place-group" class:off={section.off}>
          <p class="place-label">{section.label}{#if section.off}<span class="place-off">{section.off}</span>{/if}</p>
          {#each rows as row (keyOf(row))}
            <button type="button" class="fm-row" role="menuitemradio" aria-checked={isChosen(row, chosen)} data-testid="place-row" data-kind={row.kind} data-computer={section.computer} data-project={row.kind === PlaceRowKind.Project ? row.key : undefined} onclick={() => pick(row)}>
              {#if row.kind === PlaceRowKind.Project}
                {#if row.icon}<img class="row-mark" src={row.icon} alt="" />{:else if cloudRow(row)}<Cloud size={ROW_ICON_PX} />{:else}<Folder size={ROW_ICON_PX} />{/if}
              {:else if row.kind === PlaceRowKind.Folder}<Folder size={ROW_ICON_PX} />
              {:else if row.kind === PlaceRowKind.SignIn}<LogIn size={ROW_ICON_PX} />
              {:else if row.kind === PlaceRowKind.Plans}<CreditCard size={ROW_ICON_PX} />
              {:else}<MessageCircle size={ROW_ICON_PX} />{/if}
              <span class="fm-name">{nameOf(row)}</span>
              {#if noteOf(row) !== null}<small class="fm-value">{noteOf(row)}</small>{/if}
              {#if isChosen(row, chosen)}<span class="place-check"><Check size={13} /></span>{/if}
            </button>
          {/each}
          {#if rows.length < section.rows.length}
            <button type="button" class="fm-row place-more" data-testid="place-show-all" onclick={() => (whole = [...whole, section.label])}>
              <span class="row-gap"></span>
              <span class="fm-name">Show all {projectCountOf(section.rows)}</span>
            </button>
          {/if}
        </div>
      {/each}
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>

<style>
  :global(.place-chip) {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    height: 30px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--sh-card, #262626);
    color: var(--ui-text, #cfcac1);
    font: inherit;
    font-size: 13px;
    cursor: pointer;
  }

  :global(.place-chip:hover),
  :global(.place-chip[data-state='open']) {
    background: var(--sh-raised, #303030);
  }

  :global(.place-chip:focus-visible) {
    outline: 1.5px solid var(--ui-accent, #1f5eff);
    outline-offset: 1px;
  }

  :global(.place-chip svg) {
    flex: none;
    color: var(--ui-text-2, #a09b92);
  }

  .place-mark,
  .row-mark {
    flex: none;
    width: 14px;
    height: 14px;
    object-fit: contain;
  }

  .row-mark {
    width: 16px;
    height: 16px;
  }

  .place-name {
    max-width: 240px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  :global(.place-menu) {
    z-index: 90;
    display: flex;
    flex-direction: column;
    gap: 4px;
    box-sizing: border-box;
    width: 300px;
    max-width: calc(100vw - 24px);
    max-height: min(70vh, 520px);
    padding: 6px;
    overflow-y: auto;
    border-radius: var(--ui-radius-lg, 10px);
    background: var(--sh-card, #222);
    color: var(--ui-text, #f1efe9);
    box-shadow: var(--sh-shadow, 0 20px 60px rgb(0 0 0 / 0.5));
    font-size: 13px;
  }

  .place-group {
    display: flex;
    flex-direction: column;
  }

  .place-group + .place-group {
    padding-top: 4px;
    border-top: 1px solid var(--ui-divider, rgb(255 255 255 / 0.08));
  }

  .place-label {
    margin: 6px 10px 4px;
    color: var(--ui-text-3, #8f8a82);
    font-size: 12px;
  }

  .off .place-label {
    opacity: 0.55;
  }

  .place-off {
    margin-left: 8px;
  }

  .place-check {
    display: grid;
    flex: none;
    place-items: center;
    width: 14px;
    color: var(--ui-text-2, #a09b92);
  }

  .row-gap {
    width: 16px;
    flex: none;
  }

  :global(.place-menu .fm-row) {
    min-height: 36px;
    padding: 0 10px;
    border-radius: var(--ui-radius-md, 6px);
    font-size: 13px;
  }

  :global(.place-menu .fm-row:hover) {
    background: var(--ui-input-hover, #303030);
  }

  :global(.place-menu .fm-row svg) {
    flex: none;
    color: var(--ui-text-2, #a09b92);
  }

  :global(.place-menu .fm-value) {
    max-width: 50%;
    color: var(--ui-text-3, #8f8a82);
    font-size: 12px;
  }

  .place-more {
    color: var(--ui-text-2, #a09b92);
  }
</style>
