<script lang="ts">
  import type { Snippet } from 'svelte';
  import Plus from '@lucide/svelte/icons/plus';
  import { Tooltip } from 'bits-ui';
  import PersonFace from './PersonFace.svelte';
  import { LogoPlace } from './logo-menu';
  import RailTip from './RailTip.svelte';
  import { DeskAct, ProjectKind, TileDot, dotOf, stateWords, tileColour, type MenuProject } from './project-menu';

  type Props = {
    projects: MenuProject[];
    account: string | null;
    onact: (act: DeskAct, key?: string) => void;
    onaccount: () => void;
    logo: Snippet<[LogoPlace]>;
    lights: boolean;
  };

  const MENU_ACTS: Array<{ act: DeskAct; label: string }> = [
    { act: DeskAct.CloseProject, label: 'close' },
    { act: DeskAct.OpenBrowser, label: 'open in browser' },
    { act: DeskAct.ShowFolder, label: 'show the folder' }
  ];

  let { projects, account, onact, onaccount, logo, lights }: Props = $props();

  let menu = $state<{ key: string; x: number; y: number } | null>(null);

  const open = $derived(projects.filter((project) => project.kind === ProjectKind.Open));

  function context(event: MouseEvent, key: string) {
    event.preventDefault();
    menu = { key, x: event.clientX, y: event.clientY };
  }

  function choose(act: DeskAct) {
    const key = menu?.key;
    menu = null;
    onact(act, key);
  }
</script>

<svelte:window onpointerdown={(event) => menu && !(event.target as HTMLElement).closest('[data-testid=tile-menu]') && (menu = null)} onkeydown={(event) => event.key === 'Escape' && (menu = null)} />

<Tooltip.Provider delayDuration={400}>
  <nav class="rail" class:lights aria-label="Projects" data-testid="side-rail">
    <div class="inner">
      <div class="logo" data-testid="rail-logo"><RailTip label="Feega menu">{@render logo(LogoPlace.Rail)}</RailTip></div>
      <div class="tiles" data-testid="rail-projects">
        {#each open as project (project.key)}
          {@const dot = dotOf(project)}
          <RailTip label={`${project.name}, ${stateWords(project)}`}>
            <button type="button" class="tile" class:on={project.current} aria-label={project.name} aria-pressed={project.current} data-testid="rail-project" oncontextmenu={(event) => context(event, project.key)} onclick={() => onact(DeskAct.Switch, project.key)}>
              <span class="art" style:background={project.icon ? 'none' : tileColour(project.name)}>{#if project.icon}<img src={project.icon} alt="" />{:else}{project.name.trim()[0]?.toUpperCase() ?? '?'}{/if}</span>
              {#if dot !== TileDot.None}<span class="dot {dot}" data-testid="tile-dot" data-dot={dot}></span>{/if}
            </button>
          </RailTip>
        {/each}
        <RailTip label="Open a folder"><button type="button" class="add" aria-label="Open a folder" data-testid="rail-add" onclick={() => onact(DeskAct.PickFolder)}><Plus size={18} /></button></RailTip>
      </div>
      <div class="bottom">
        {#if account}<RailTip label={account}><button type="button" class="me" aria-label="Account" data-testid="rail-account" onclick={onaccount}><PersonFace name={account} /></button></RailTip>{/if}
      </div>
    </div>
  </nav>
</Tooltip.Provider>

{#if menu}
  <div class="tile-menu fmenu" role="menu" data-testid="tile-menu" style:left="{menu.x}px" style:top="{menu.y}px" style:width="220px">
    <div class="fm-group">
      {#each MENU_ACTS as row (row.act)}
        <button type="button" class="fm-row" role="menuitem" onclick={() => choose(row.act)}><span class="fm-name">{row.label}</span></button>
      {/each}
    </div>
  </div>
{/if}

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
    width: 60px;
    height: 100%;
    box-sizing: border-box;
    padding: 18px 0 12px;
    --logo-top: 18px;
  }

  .rail.lights .inner {
    padding-top: 28px;
    --logo-top: 28px;
  }

  .logo {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
  }

  .tiles {
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    width: 100%;
    min-height: 0;
    margin-top: 4px;
    padding: 4px 0;
    overflow-y: auto;
    scrollbar-width: none;
  }

  .tile,
  .add,
  .me {
    position: relative;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: 12px;
    background: none;
    outline: none;
    cursor: pointer;
  }

  .tile:hover,
  .add:hover {
    box-shadow: 0 0 0 4px #1c1c1c;
    background: #1c1c1c;
  }

  .tile.on,
  .tile.on:hover {
    box-shadow: 0 0 0 4px #262626;
    background: #262626;
  }

  .tile:focus-visible,
  .add:focus-visible,
  .me:focus-visible {
    box-shadow: 0 0 0 4px #262626;
  }

  .art {
    display: grid;
    place-items: center;
    overflow: hidden;
    width: 32px;
    height: 32px;
    border-radius: 10px;
    color: #fff;
    font-size: 15px;
    font-weight: 600;
  }

  .art img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .add {
    color: var(--ui-text-3);
  }

  .add:hover {
    color: var(--ui-text);
  }

  .dot {
    position: absolute;
    top: -3px;
    right: -3px;
    width: 10px;
    height: 10px;
    box-sizing: border-box;
    border: 2px solid #0e0e0e;
    border-radius: 50%;
  }

  .tile.on .dot {
    border-color: #262626;
  }

  .dot.working {
    background: #2f6bff;
  }

  .dot.decide {
    background: #ff5100;
  }

  .dot.failed {
    background: #ff3b30;
  }

  .bottom {
    display: grid;
    place-items: center;
    min-height: 40px;
  }

  .me {
    border-radius: 50%;
    width: 28px;
    height: 28px;
  }

  .me :global(.face) {
    width: 28px;
    height: 28px;
    font-size: 13px;
  }

  .tile-menu {
    position: fixed;
    z-index: 90;
    width: 240px;
    margin: 0;
  }
</style>
