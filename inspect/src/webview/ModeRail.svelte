<script lang="ts">
  import type { Component, Snippet } from 'svelte';
  import PenTool from '@lucide/svelte/icons/pen-tool';
  import Workflow from '@lucide/svelte/icons/workflow';
  import Database from '@lucide/svelte/icons/database';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import Users from '@lucide/svelte/icons/users';
  import { MODES, RailIcon, SWITCH_SHOWN, SwitchMode } from './editor-mode';

  type Props = { mode: SwitchMode; onmode: (mode: SwitchMode) => void; modes?: boolean; children?: Snippet };

  let { mode, onmode, modes = true, children }: Props = $props();

  const ICONS: Record<RailIcon, Component> = {
    [RailIcon.Design]: PenTool,
    [RailIcon.Flows]: Workflow,
    [RailIcon.Cms]: Database,
    [RailIcon.Agents]: Sparkles,
    [RailIcon.Personas]: Users
  };

  const titleOf = (each: SwitchMode) => (each === SwitchMode.Flows ? `${MODES[each].label} (G)` : MODES[each].label);
</script>

<nav class="rail" aria-label="Modes" data-testid="mode-rail">
  {#if modes}
    <div class="modes" role="radiogroup" aria-label="Editor mode" data-testid="editor-modes">
      {#each SWITCH_SHOWN as each (each)}
        {@const Icon = ICONS[MODES[each].icon]}
        <button type="button" role="radio" aria-label={MODES[each].label} aria-checked={mode === each} class:on={mode === each} title={titleOf(each)} data-mode={each} data-testid={`${each}-mode`} onclick={() => onmode(each)}><Icon size={16} /></button>
      {/each}
    </div>
  {/if}
  <div class="bottom" data-testid="rail-bottom">{@render children?.()}</div>
</nav>

<style>
  .rail {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    flex: none;
    width: var(--rail-w, 44px);
    box-sizing: border-box;
    padding: var(--ui-space-2) 0;
    border-right: 1px solid var(--ui-divider);
    background: var(--ui-panel);
  }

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
    color: var(--ui-text-3);
    cursor: pointer;
  }

  .modes button:hover {
    color: var(--ui-text);
    background: var(--ui-hover);
  }

  .modes button.on {
    background: var(--ui-thumb);
    color: var(--ui-thumb-ink);
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.18), 0 0 0 0.5px rgb(0 0 0 / 0.06);
  }
</style>
