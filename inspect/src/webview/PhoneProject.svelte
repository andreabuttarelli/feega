<script lang="ts">
  import { NavTab } from './phone';
  import type { ProjectItem } from './phone-project';

  type Props = { tab: NavTab; pages: ProjectItem[]; boards: ProjectItem[]; flows: ProjectItem[]; ontab: (tab: NavTab) => void; onopen: (tab: NavTab, id: string) => void };

  let { tab, pages, boards, flows, ontab, onopen }: Props = $props();

  const TABS = [NavTab.Pages, NavTab.Boards, NavTab.Flows] as const;
  const items = $derived({ [NavTab.Pages]: pages, [NavTab.Boards]: boards, [NavTab.Flows]: flows } as Record<string, ProjectItem[]>);
  const shown = $derived(items[tab] ?? []);
</script>

<div class="tabs" role="tablist">
  {#each TABS as one (one)}
    <button type="button" role="tab" aria-selected={tab === one} class:on={tab === one} data-testid={`project-tab-${one}`} onclick={() => ontab(one)}>{one}</button>
  {/each}
</div>

<ul class="list" data-testid="project-list">
  {#each shown as item (item.id)}
    <li><button type="button" class="item" class:on={item.current} data-testid="project-item" onclick={() => onopen(tab, item.id)}><b>{item.name}</b><small>{item.note}</small></button></li>
  {:else}
    <li class="empty">nothing here yet</li>
  {/each}
</ul>

<style>
  .tabs {
    display: flex;
    gap: 6px;
    margin-bottom: 14px;
  }

  .tabs button {
    height: 44px;
    padding: 0 17px;
    border: 0;
    border-radius: 22px;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: 15px;
  }

  .tabs .on {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    min-height: 52px;
    padding: 0 16px;
    border: 0;
    border-radius: 16px;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    text-align: left;
  }

  .item.on {
    box-shadow: inset 0 0 0 2.5px var(--phone-pick);
  }

  b {
    font-weight: 500;
  }

  small,
  .empty {
    color: var(--ui-text-2);
    font-size: 13px;
  }
</style>
