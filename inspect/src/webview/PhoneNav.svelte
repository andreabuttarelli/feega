<script lang="ts">
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import FileText from '@lucide/svelte/icons/file-text';
  import LayoutDashboard from '@lucide/svelte/icons/layout-dashboard';
  import Workflow from '@lucide/svelte/icons/workflow';
  import type { Component } from 'svelte';
  import type { AgentDef } from '../agents/agent-def';
  import { shownDefName } from './chat-face';
  import FeegoMark from './FeegoMark.svelte';
  import { Life } from './glance';
  import { NavTab } from './phone';

  type Props = { on: NavTab | null; life?: Life; def?: AgentDef | null; onpick: (tab: NavTab) => void };

  let { on, life = Life.Still, def = null, onpick }: Props = $props();

  const ICON: Record<Exclude<NavTab, NavTab.Feego>, Component> = { [NavTab.Pages]: FileText, [NavTab.Boards]: LayoutDashboard, [NavTab.Flows]: Workflow, [NavTab.More]: Ellipsis };
  const ORDER = [NavTab.Pages, NavTab.Boards, NavTab.Feego, NavTab.Flows, NavTab.More] as const;
</script>

<nav class="nav" aria-label="Views" data-testid="phone-nav">
  {#each ORDER as tab (tab)}
    {#if tab === NavTab.Feego}
      <button type="button" class="feego" aria-label={shownDefName(def)} data-testid="phone-feego" onclick={() => onpick(tab)}><FeegoMark size={60} {life} seed={def?.slug} /></button>
    {:else}
      {@const Icon = ICON[tab]}
      <button type="button" class="tab" class:on={on === tab} aria-label={tab} data-testid={`phone-tab-${tab}`} onclick={() => onpick(tab)}><Icon size={22} /><span>{tab}</span></button>
    {/if}
  {/each}
</nav>

<style>
  .nav {
    position: fixed;
    right: calc(14px + env(safe-area-inset-right));
    bottom: 24px;
    left: calc(14px + env(safe-area-inset-left));
    z-index: 30;
    display: grid;
    grid-template-columns: 1fr 1fr 76px 1fr 1fr;
    align-items: center;
    height: 68px;
    border: 1px solid var(--ui-divider);
    border-radius: 34px;
    background: var(--phone-nav);
    box-shadow: 0 18px 50px rgb(0 0 0 / 0.35);
    backdrop-filter: blur(24px);
  }

  .tab {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    height: 100%;
    min-height: 44px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: 11.5px;
  }

  .tab.on {
    color: var(--ui-text);
  }

  @media (max-width: 280px) {
    .nav {
      grid-template-columns: 1fr 1fr 64px 1fr 1fr;
    }

    .tab {
      min-width: 0;
    }

    .tab span {
      display: none;
    }
  }

  .feego {
    display: grid;
    place-items: center;
    width: 60px;
    height: 60px;
    margin: auto;
    padding: 0;
    border: 0;
    background: none;
  }
</style>
