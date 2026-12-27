<script lang="ts">
  import Cloud from '@lucide/svelte/icons/cloud';
  import Folder from '@lucide/svelte/icons/folder';
  import GitBranch from '@lucide/svelte/icons/git-branch';
  import LayoutTemplate from '@lucide/svelte/icons/layout-template';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import BringInRow from '../BringInRow.svelte';
  import type { HomeTalk } from './home.svelte';
  import type { HomeView } from './home-bridge';
  import { agoOf } from './ago';

  const FIRST_SHOWN = 6;
  const LEAVE_MS = 150;
  const ROWS_GONE = 0.6;
  const GLIDE_MS = 220;
  const CALM = '(prefers-reduced-motion: reduce)';

  let { view, talk, talked }: { view: HomeView | null; talk: HomeTalk; talked: boolean } = $props();
  let all = $state(false);
  let menu = $state<{ dir: string; x: number; y: number } | null>(null);

  const recents = $derived(view?.recents ?? []);
  const shown = $derived(all ? recents : recents.slice(0, FIRST_SHOWN));

  function leave(node: HTMLElement) {
    if (matchMedia(CALM).matches) {
      return { duration: 0 };
    }
    const height = node.offsetHeight;
    if (!talked) {
      const { offsetTop, offsetLeft, offsetWidth } = node;
      const room = (node.parentElement?.clientHeight ?? height) - offsetTop;
      Object.assign(node.style, { position: 'absolute', zIndex: '1', top: `${offsetTop}px`, left: `${offsetLeft}px`, width: `${offsetWidth}px`, minHeight: `${room}px`, boxSizing: 'border-box' });

      return { duration: LEAVE_MS, css: (_t: number, u: number) => `--gone:${Math.min(1, u / ROWS_GONE)};opacity:${1 - Math.max(0, (u - ROWS_GONE) / (1 - ROWS_GONE))}` };
    }
    const total = LEAVE_MS + GLIDE_MS;

    return {
      duration: total,
      css: (_t: number, u: number) => {
        const past = u * total;
        const glide = Math.max(0, past - LEAVE_MS) / GLIDE_MS;
        const eased = 1 - (1 - glide) ** 3;

        return `opacity:${Math.max(0, 1 - past / LEAVE_MS)};height:${height * (1 - eased)}px;margin-bottom:${-20 * eased}px;min-height:0;overflow:hidden`;
      }
    };
  }

  function forgetAt(event: MouseEvent, dir: string) {
    event.preventDefault();
    menu = { dir, x: event.clientX, y: event.clientY };
  }
</script>

<svelte:window onpointerdown={(event) => menu && !(event.target as HTMLElement).closest('[data-testid=home-forget]') && (menu = null)} />

<div class="home" role="group" aria-label="Projects" data-testid="home-list" onmousedown={(event) => event.preventDefault()} out:leave|global>
  {#if talk.can.product}<button type="button" class="act new" data-testid="home-new" onclick={() => talk.ports.newProduct()}><Sparkles size={18} /><span>new product</span><span class="hint">tell me the idea</span></button>{/if}
  {#if talk.can.folders}<button type="button" class="act" data-testid="home-open" onclick={talk.ports.pickFolder}><Folder size={18} /><span>open a folder</span><span class="hint">on this computer</span></button>{/if}
  {#if talk.can.product}<div class="bring"><span class="label">bring in a design</span><BringInRow onpick={(source) => talk.ports.importDesign(source, '')} /></div>
  <div class="rows">
    <button type="button" class="row" data-testid="home-clone" onclick={() => talk.ports.clone('')}><GitBranch size={18} /><span class="name">clone a repository</span></button>
    <button type="button" class="row" data-testid="home-template" onclick={talk.ports.template}><LayoutTemplate size={18} /><span class="name">start from a template</span></button>
  </div>{/if}
  {#if recents.length || view?.email}
    <span class="label recent">recent</span>
    <div class="rows">
      {#if view?.email}<button type="button" class="row" data-testid="home-cloud" onclick={talk.ports.cloud}><Cloud size={18} /><span class="name">cloud projects</span><span class="hint">on feega.app</span></button>{/if}
      {#each shown as recent (recent.dir)}
        <button type="button" class="row" class:gone={!recent.exists} data-testid="home-recent" disabled={!recent.exists} oncontextmenu={(event) => forgetAt(event, recent.dir)} onclick={() => talk.ports.open(recent.dir)}><Folder size={18} /><span class="name">{recent.name}</span><span class="hint">{recent.exists ? agoOf(recent.at, Date.now()) : 'not found'}</span></button>
      {/each}
      {#if recents.length > shown.length}<button type="button" class="more" data-testid="home-all" onclick={() => (all = true)}>all projects</button>{/if}
    </div>
  {/if}
  {#if view && !view.email}<p class="quiet">signing in is optional. it adds cloud projects and sync.</p>{/if}
</div>

{#if menu}
  <div class="forget fmenu" role="menu" data-testid="home-forget" style:left="{menu.x}px" style:top="{menu.y}px">
    <button type="button" class="fm-row" role="menuitem" onclick={() => (menu && talk.ports.forget(menu.dir), (menu = null))}><span class="fm-name">remove from the list</span></button>
  </div>
{/if}

<style>
  .home {
    background: var(--chat-surface);
    display: flex;
    flex: none;
    flex-direction: column;
    gap: var(--sh-gap);
    color: var(--ui-text);
    font-size: var(--sh-t15);
  }

  .home > :global(*) {
    opacity: calc(1 - var(--gone, 0));
  }

  button {
    display: flex;
    flex: none;
    align-items: center;
    gap: 12px;
    width: 100%;
    padding: 0 16px;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .act {
    height: var(--sh-h52);
    border-radius: var(--sh-r-card);
    background: var(--ui-input);
    font-weight: 500;
  }

  .act:hover {
    background: var(--ui-input-hover);
  }

  .act.new {
    background: var(--ui-orange);
    color: #fff;
  }

  .act.new:hover {
    background: var(--sh-warm-hover);
  }

  .act.new .hint {
    color: rgb(255 255 255 / 0.8);
  }

  .hint {
    margin-left: auto;
    color: var(--ui-text-3);
    font-size: var(--sh-t13);
    font-weight: 400;
    white-space: nowrap;
  }

  .label {
    color: var(--ui-text-3);
    font-size: var(--sh-t13);
  }

  .bring {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-left: 16px;
  }

  .recent {
    margin-top: 16px;
    padding-left: 16px;
  }

  .rows {
    display: flex;
    flex-direction: column;
  }

  .row {
    height: var(--sh-h44);
    border-radius: var(--sh-r-row-l);
  }

  .row:hover:not(.gone) {
    background: var(--sh-card);
  }

  .row.gone {
    color: var(--ui-text-3);
    cursor: default;
  }

  .name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .more {
    width: auto;
    height: var(--sh-h32);
    align-self: flex-start;
    color: var(--ui-text-3);
    font-size: var(--sh-t13);
  }

  .quiet {
    margin: 16px 0 0;
    padding-left: 16px;
    color: var(--ui-text-3);
    font-size: var(--sh-t13);
  }

  .forget {
    position: fixed;
    z-index: 90;
    width: 220px;
    margin: 0;
  }

  button:focus-visible {
    outline: 1.5px solid rgb(255 255 255 / 0.35);
    outline-offset: -1.5px;
  }
</style>
