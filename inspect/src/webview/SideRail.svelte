<script lang="ts">
  import type { Component, Snippet } from 'svelte';
  import Plus from '@lucide/svelte/icons/plus';
  import Store from '@lucide/svelte/icons/store';
  import { Tooltip } from 'bits-ui';
  import { NavIcon, type NavPin, type NavTarget } from '../host/nav/nav-spec';
  import RailTip from './RailTip.svelte';
  import { SideTab } from './chat-layout';
  import { TABS } from './chat-registry.svelte';
  import { PIN_ICONS } from './pin-icons';
  import { MODES, type SwitchMode } from './editor-mode';

  type Props = {
    kinds: SideTab[];
    active: SideTab;
    news: SwitchMode[];
    pins: NavPin[];
    activePin: NavTarget | null;
    changes: number;
    onkind: (kind: SideTab) => void;
    onpin: (target: NavTarget) => void;
    onstore?: () => void;
    logo: Snippet;
    lights: boolean;
  };

  const MAX_SHOWN = 7;

  let { kinds, active, news, pins, activePin, changes, onkind, onpin, onstore, logo, lights }: Props = $props();

  let more = $state(false);

  type Item = { key: string; label: string; shortcut?: string; icon: Component<{ size?: number }>; on: boolean; fresh: boolean; run: () => void };

  const kindItems = $derived<Item[]>(
    kinds.map((kind) => {
      const spec = TABS[kind];
      const mode = spec.mode;

      return { key: kind, label: spec.label, shortcut: mode ? MODES[mode].shortcut : undefined, icon: spec.icon, on: kind === active && activePin === null, fresh: mode !== null && news.includes(mode), run: () => onkind(kind) };
    })
  );
  const pinItems = $derived<Item[]>(pins.map((pin) => ({ key: `${pin.target.kind}:${pin.target.id}`, label: pin.label, icon: PIN_ICONS[pin.icon as NavIcon], on: activePin?.kind === pin.target.kind && activePin.id === pin.target.id, fresh: false, run: () => onpin(pin.target) })));
  const all = $derived([...kindItems, ...pinItems]);
  const shown = $derived(all.slice(0, MAX_SHOWN));
  const rest = $derived(all.slice(MAX_SHOWN));
  const ChangesIcon = TABS[SideTab.Changes].icon;
</script>

<svelte:window onpointerdown={(event) => more && !(event.target as HTMLElement).closest('[data-testid=rail-more], [data-testid=rail-plus]') && (more = false)} />

<Tooltip.Provider delayDuration={400}>
  <nav class="rail" class:lights aria-label="Views" data-testid="side-rail">
    <div class="inner">
      <div class="logo" data-testid="rail-logo"><RailTip label="Feega menu">{@render logo()}</RailTip></div>
      <div class="views" data-testid="rail-views">
        {#each shown as item (item.key)}
          {@const Icon = item.icon}
          <RailTip label={item.label} shortcut={item.shortcut}>
            <button type="button" class="target" class:on={item.on} aria-label={item.label} aria-pressed={item.on} data-testid="rail-item" data-kind={item.key} onclick={item.run}><Icon size={20} />{#if item.fresh}<span class="dot" aria-label="New work here"></span>{/if}</button>
          </RailTip>
        {/each}
        {#if rest.length || onstore}
          <div class="plus">
            <RailTip label="More"><button type="button" class="target" class:on={more} aria-label="More views" aria-expanded={more} data-testid="rail-plus" onclick={() => (more = !more)}><Plus size={20} /></button></RailTip>
            {#if more}
              <div class="more" role="menu" data-testid="rail-more">
                {#each rest as item (item.key)}
                  {@const Icon = item.icon}
                  <button type="button" class="row" role="menuitem" onclick={() => (more = false, item.run())}><Icon size={20} /><span>{item.label}</span></button>
                {/each}
                {#if onstore}<button type="button" class="row" role="menuitem" data-testid="rail-store" onclick={() => ((more = false), onstore())}><Store size={20} /><span>templates and store</span></button>{/if}
              </div>
            {/if}
          </div>
        {/if}
      </div>
      <div class="bottom">
        <RailTip label={changes > 0 ? `Changes, ${changes}` : 'Changes'}>
          <button type="button" class="target" class:on={active === SideTab.Changes && activePin === null} aria-label="Changes" data-testid="rail-changes" onclick={() => onkind(SideTab.Changes)}><ChangesIcon size={20} />{#if changes > 0}<span class="dot" aria-label="{changes} changes"></span>{/if}</button>
        </RailTip>
      </div>
    </div>
  </nav>
</Tooltip.Provider>

<style>
  .rail {
    flex: none;
    width: var(--rail-now, 0px);
    overflow: hidden;
    background: var(--ui-bg, #0e0e0e);
  }

  .inner {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    width: 52px;
    height: 100%;
    box-sizing: border-box;
    padding: 12px 0;
  }

  .rail.lights .inner {
    padding-top: 60px;
  }

  .logo {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
  }

  .views {
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    min-height: 0;
    margin-top: 10px;
  }

  .target {
    position: relative;
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .target:hover {
    background: #262626;
    color: var(--ui-text);
  }

  .target.on {
    background: var(--ui-text, #f1efe9);
    color: #0e0e0e;
  }

  .dot {
    position: absolute;
    top: 7px;
    right: 7px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--ui-orange, #ff5100);
  }

  .plus {
    position: relative;
  }

  .more {
    position: fixed;
    z-index: 70;
    left: 60px;
    width: 260px;
    margin-top: -40px;
    padding: 8px;
    border-radius: 28px;
    background: #1c1c1c;
    box-shadow: 0 20px 60px rgb(0 0 0 / 0.5);
  }

  .row {
    display: flex;
    align-items: center;
    gap: 14px;
    width: 100%;
    min-height: 48px;
    box-sizing: border-box;
    padding: 0 14px;
    border: 0;
    border-radius: 16px;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: 16px;
    text-align: left;
    cursor: pointer;
  }

  .row:hover {
    background: #262626;
  }

  .row :global(svg) {
    color: var(--ui-text-2);
  }
</style>
