<script lang="ts">
  import type { Component, Snippet } from 'svelte';
  import PenTool from '@lucide/svelte/icons/pen-tool';
  import Workflow from '@lucide/svelte/icons/workflow';
  import Database from '@lucide/svelte/icons/database';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import Users from '@lucide/svelte/icons/users';
  import Palette from '@lucide/svelte/icons/palette';
  import History from '@lucide/svelte/icons/history';
  import { Tooltip } from 'bits-ui';
  import RailTip from './RailTip.svelte';
  import { MODES, RailIcon, SWITCH_SHOWN, SwitchMode } from './editor-mode';

  type Props = { mode: SwitchMode; onmode: (mode: SwitchMode) => void; modes?: boolean; agents?: Snippet; badges?: Partial<Record<SwitchMode, string>>; top?: Snippet; children?: Snippet };

  let { mode, onmode, modes = true, agents, badges = {}, top, children }: Props = $props();

  const ICONS: Record<RailIcon, Component> = {
    [RailIcon.Design]: PenTool,
    [RailIcon.Flows]: Workflow,
    [RailIcon.Cms]: Database,
    [RailIcon.Agents]: Sparkles,
    [RailIcon.Personas]: Users,
    [RailIcon.DesignSystem]: Palette,
    [RailIcon.Changes]: History
  };
</script>

<Tooltip.Provider delayDuration={250}>
<nav class="rail" aria-label="Modes" data-testid="mode-rail">
  <div class="top" data-testid="rail-top">
    <div class="logo" data-testid="rail-logo">{@render top?.()}</div>
    {#if modes}
    <div class="modes" role="radiogroup" aria-label="Editor mode" data-testid="editor-modes">
      {#each SWITCH_SHOWN as each (each)}
        {@const Icon = ICONS[MODES[each].icon]}
        <RailTip label={MODES[each].label} shortcut={MODES[each].shortcut}><button type="button" role="radio" aria-label={MODES[each].label} aria-checked={mode === each} class:on={mode === each} data-mode={each} data-testid={`${each}-mode`} onclick={() => onmode(each)}><Icon size={16} />{#if badges[each]}<span class="badge" data-testid={`${each}-badge`}>{badges[each]}</span>{/if}</button></RailTip>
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
  .bottom {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }

  .modes button {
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

  .modes button {
    position: relative;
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

  .modes button:hover {
    color: var(--ui-text);
    background: var(--ui-hover);
  }

  .modes button.on {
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
