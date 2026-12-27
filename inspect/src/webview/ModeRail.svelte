<script lang="ts">
  import type { Component, Snippet } from 'svelte';
  import PenTool from '@lucide/svelte/icons/pen-tool';
  import Workflow from '@lucide/svelte/icons/workflow';
  import Shapes from '@lucide/svelte/icons/shapes';
  import Database from '@lucide/svelte/icons/database';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import Palette from '@lucide/svelte/icons/palette';
  import FileDiff from '@lucide/svelte/icons/file-diff';
  import Frame from '@lucide/svelte/icons/frame';
  import BarChart3 from '@lucide/svelte/icons/chart-column';
  import Table2 from '@lucide/svelte/icons/table-2';
  import LayoutDashboard from '@lucide/svelte/icons/layout-dashboard';
  import FileText from '@lucide/svelte/icons/file-text';
  import Users from '@lucide/svelte/icons/users';
  import CircleDollarSign from '@lucide/svelte/icons/circle-dollar-sign';
  import Mail from '@lucide/svelte/icons/mail';
  import Star from '@lucide/svelte/icons/star';
  import Bug from '@lucide/svelte/icons/bug';
  import Globe from '@lucide/svelte/icons/globe';
  import { Tooltip } from 'bits-ui';
  import { NavIcon, type NavPin, type NavTarget } from '../host/nav/nav-spec';
  import RailTip from './RailTip.svelte';
  import { modeShown } from './app-state.svelte';
  import { MODES, RailIcon, SWITCH_SHOWN, SwitchMode, tipOf } from './editor-mode';

  type Props = { mode: SwitchMode; onmode: (mode: SwitchMode) => void; modes?: boolean; agents?: Snippet; badges?: Partial<Record<SwitchMode, string>>; news?: SwitchMode[]; top?: Snippet; children?: Snippet; pins?: NavPin[]; active?: NavTarget | null; onpin?: (target: NavTarget) => void; onunpin?: (target: NavTarget) => void; onpinmove?: (dragged: NavTarget, onto: NavTarget) => void };

  let { mode, onmode, modes = true, agents, badges = {}, news = [], top, children, pins = [], active = null, onpin = () => undefined, onunpin = () => undefined, onpinmove = () => undefined }: Props = $props();

  let dragged: NavTarget | null = null;

  const PIN_ICONS: Record<NavIcon, Component> = {
    [NavIcon.Chart]: BarChart3,
    [NavIcon.Table]: Table2,
    [NavIcon.Dashboard]: LayoutDashboard,
    [NavIcon.Page]: FileText,
    [NavIcon.Users]: Users,
    [NavIcon.Money]: CircleDollarSign,
    [NavIcon.Mail]: Mail,
    [NavIcon.Star]: Star,
    [NavIcon.Bug]: Bug,
    [NavIcon.Globe]: Globe
  };

  const ICONS: Record<RailIcon, Component> = {
    [RailIcon.Design]: PenTool,
    [RailIcon.Flows]: Workflow,
    [RailIcon.Boards]: Shapes,
    [RailIcon.Data]: Database,
    [RailIcon.Cms]: Database,
    [RailIcon.DesignSystem]: Palette,
    [RailIcon.Changes]: FileDiff,
    [RailIcon.Designs]: Frame
  };
</script>

<Tooltip.Provider delayDuration={250}>
<nav class="rail" aria-label="Modes" data-testid="mode-rail">
  <div class="top" data-testid="rail-top">
    <div class="logo" data-testid="rail-logo">{@render top?.()}</div>
    {#if modes}
    <div class="modes" role="radiogroup" aria-label="Editor mode" data-testid="editor-modes">
      {#each SWITCH_SHOWN.filter(modeShown) as each (each)}
        {@const Icon = ICONS[MODES[each].icon]}
        <RailTip label={tipOf(each)} shortcut={MODES[each].shortcut}><button type="button" role="radio" aria-label={MODES[each].label} aria-checked={mode === each} class:on={mode === each} data-mode={each} data-testid={`${each}-mode`} onclick={() => onmode(each)}><Icon size={16} />{#if badges[each]}<span class="badge" data-testid={`${each}-badge`}>{badges[each]}</span>{:else if news.includes(each)}<span class="news" data-testid={`${each}-news`} aria-label="New work here"></span>{/if}</button></RailTip>
      {/each}
    </div>
    {/if}
    {#if pins.length > 0}
    <div class="pins" data-testid="rail-pins">
      {#each pins as each (`${each.target.kind}:${each.target.id}`)}
        {@const Icon = PIN_ICONS[each.icon]}
        <RailTip label={each.label}><button type="button" aria-label={each.label} class:on={active?.kind === each.target.kind && active.id === each.target.id} draggable="true" data-testid={`pin-${each.target.kind}-${each.target.id}`} onclick={() => onpin(each.target)} oncontextmenu={(event) => (event.preventDefault(), onunpin(each.target))} ondragstart={() => (dragged = each.target)} ondragover={(event) => event.preventDefault()} ondrop={(event) => (event.preventDefault(), dragged && onpinmove(dragged, each.target), (dragged = null))}><Icon size={16} /></button></RailTip>
      {/each}
    </div>
    {/if}
    {@render agents?.()}
  </div>
  <div class="bottom" data-testid="rail-bottom">{@render children?.()}</div>
</nav>
</Tooltip.Provider>

<style>
  .rail {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    flex: none;
    width: var(--rail-w, 44px);
    box-sizing: border-box;
    padding: 0 0 var(--ui-space-2);
    border-right: 1px solid var(--ui-divider);
    background: var(--ui-panel);
  }

  .top,
  .modes,
  .pins,
  .bottom {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }

  .modes button,
  .pins button {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-md, 8px);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .modes button,
  .pins button {
    position: relative;
  }

  .news {
    position: absolute;
    top: 4px;
    right: 4px;
    width: 7px;
    height: 7px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-orange);
  }

  .badge {
    position: absolute;
    top: 1px;
    right: 1px;
    min-width: 13px;
    height: 13px;
    padding: 0 3px;
    box-sizing: border-box;
    border-radius: var(--ui-radius-full);
    background: var(--ui-orange, var(--ui-accent));
    color: #fff;
    font-size: 9px;
    font-weight: 600;
    line-height: 13px;
  }

  .modes button:hover,
  .pins button:hover {
    color: var(--ui-text);
    background: var(--ui-hover);
  }

  .modes button.on,
  .pins button.on {
    background: var(--ui-accent);
    color: var(--ui-accent-ink, #fff);
  }

  .top {
    gap: 8px;
  }

  .logo {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: calc(var(--rail-top, 40px) - 1px);
    flex: none;
  }
</style>
