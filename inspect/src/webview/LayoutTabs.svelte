<script lang="ts">
  import Maximize2 from '@lucide/svelte/icons/maximize-2';
  import Minimize2 from '@lucide/svelte/icons/minimize-2';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import type { Folder } from './who-working';
  import { TABS } from './chat-registry.svelte';
  import { DEVICE_CHOICES, EXTRAS, SIDE_TABS, SideTab, type Extra } from './chat-layout';

  type Props = { tab: SideTab; route: string; pageName: string; pages: Folder[]; onpage: (route: string) => void; device: string; wide: boolean; onpick: (tab: SideTab) => void; ondevice: (size: string) => void; onwide: () => void; onextra: (extra: Extra) => void };

  let { tab, route, pageName, pages, onpage, device, wide, onpick, ondevice, onwide, onextra }: Props = $props();
  let menu = $state<HTMLDetailsElement>();
  let pagesMenu = $state<HTMLDetailsElement>();
</script>

<div class="side-tabs" data-testid="side-tabs">
  <div class="tabs" role="tablist" aria-label="Right side">
    {#each SIDE_TABS as one (one)}
      {#if one === SideTab.Page}
        <details class="pages" bind:this={pagesMenu}>
          <summary role="tab" aria-selected={tab === one} class:on={tab === one} data-testid="side-tab" onclick={() => onpick(one)}>{pageName}<ChevronDown size={14} /></summary>
          <div class="menu start" data-testid="page-menu">
            {#each pages.filter((one) => one.route !== null) as entry (entry.key)}
              <button type="button" class:on={entry.route === route} data-testid="page-menu-row" onclick={() => (onpage(entry.route!), pagesMenu?.removeAttribute('open'))}>{entry.title ?? entry.label}<small>{entry.route}</small></button>
            {/each}
          </div>
        </details>
      {:else}
        <button type="button" role="tab" aria-selected={tab === one} class:on={tab === one} data-testid="side-tab" onclick={() => onpick(one)}>{TABS[one].label}</button>
      {/if}
    {/each}
  </div>
  <span class="grow"></span>
  {#if tab === SideTab.Page}
    <div class="devices" role="group" aria-label="Device" data-testid="side-devices">
      {#each DEVICE_CHOICES as choice (choice.size)}
        <button type="button" class:on={device === choice.size} aria-pressed={device === choice.size} data-testid="side-device" onclick={() => ondevice(choice.size)}>{choice.label}</button>
      {/each}
    </div>
  {/if}
  <details class="more" bind:this={menu}>
    <summary aria-label="More views" data-testid="side-more">more</summary>
    <div class="menu">
      {#each EXTRAS as extra (extra)}
        <button type="button" data-testid="side-extra" onclick={() => (onextra(extra), menu?.removeAttribute('open'))}>{extra}</button>
      {/each}
    </div>
  </details>
  <button type="button" class="icon" aria-label={wide ? 'Narrow the canvas' : 'Widen the canvas'} title={wide ? 'Back to chat and canvas' : 'Wide canvas'} data-testid="side-wide" onclick={onwide}>
    {#if wide}<Minimize2 size={16} />{:else}<Maximize2 size={16} />{/if}
  </button>
</div>

<style>
  .side-tabs {
    container-type: inline-size;
    display: flex;
    align-items: center;
    grid-column: 3;
    grid-row: 1;
    gap: 10px;
    min-width: 0;
    padding: 12px 20px 4px 12px;
  }

  .tabs,
  .devices {
    display: flex;
    gap: 4px;
    padding: 4px;
    border-radius: 26px;
    background: #181818;
  }

  button {
    padding: 7px 14px;
    border: 0;
    border-radius: 19px;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: 15px;
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
  }

  button:hover {
    color: var(--ui-text);
  }

  button.on {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .devices button {
    padding: 5px 10px;
    font-size: 13px;
  }

  .grow {
    flex: 1;
  }

  .pages {
    position: relative;
  }

  .pages summary {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 7px 14px;
    font-size: 15px;
    font-weight: 500;
    color: var(--ui-text-2);
  }

  .pages summary.on {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .menu.start {
    right: auto;
    left: 0;
    min-width: 220px;
    max-height: 60vh;
    overflow: auto;
  }

  .menu small {
    display: block;
    font-size: 12px;
    color: var(--ui-text-3);
  }

  .more {
    position: relative;
  }

  summary {
    padding: 5px 8px;
    border-radius: 19px;
    font-size: 13px;
    color: var(--ui-text-3);
    cursor: pointer;
    list-style: none;
  }

  summary:hover {
    color: var(--ui-text);
  }

  .menu {
    position: absolute;
    z-index: 50;
    top: 100%;
    right: 0;
    display: flex;
    flex-direction: column;
    min-width: 150px;
    padding: 6px;
    border-radius: 16px;
    background: var(--ui-menu);
    box-shadow: 0 12px 40px rgb(0 0 0 / 0.5);
  }

  .menu button {
    text-align: left;
  }

  .icon {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border-radius: 50%;
  }
</style>
