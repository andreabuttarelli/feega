<script lang="ts">
  import { untrack, type ComponentProps } from 'svelte';
  import { QUICK_ASK_SLUG, type AgentDef } from '../agents/agent-def';
  import type { ChatRow } from '../messages';
  import type { Unread } from './agent-status';
  import { PreviewState, ToHost } from '../messages';
  import { projectRows } from './chat-list';
  import { previewOf, trees } from './worktree-panel.svelte';
  import { Frame, WINDOW_STATES } from './chat-window-states';
  import type { chatWindows } from './chat-windows.svelte';
  import ChatWindow from './ChatWindow.svelte';
  import ExpandedChats from './ExpandedChats.svelte';
  import { Side, dockedRect, type Rect } from './window-geometry';

  type Shared = Pick<ComponentProps<typeof ChatWindow>, 'context' | 'focusTick' | 'onclearcontext' | 'tohost' | 'capture' | 'onconnect' | 'opening' | 'greeting' | 'offer'>;
  type Props = Shared & { settingsSlug: string | null; onsave: (def: AgentDef) => void; onremove: (def: AgentDef) => void; cloud?: ComponentProps<typeof ChatWindow>['cloud']; onundo?: (id: string) => void; windows: ReturnType<typeof chatWindows>; defs: AgentDef[]; chats: ChatRow[]; unread: Unread; preview: string; area: Rect };

  const FALLBACK_RAIL_PX = 44;

  let { windows, defs, chats, unread, preview, area = $bindable(), settingsSlug = $bindable(), onsave, onremove, cloud = null, onundo, ...shared }: Props = $props();

  let layer = $state<HTMLElement>();
  let width = $state(0);
  let height = $state(0);
  let snap = $state(Side.None);

  const railWidth = () => (layer ? parseFloat(getComputedStyle(layer).getPropertyValue('--rail-w')) || FALLBACK_RAIL_PX : FALLBACK_RAIL_PX);

  $effect(() => {
    area = { x: railWidth(), y: 0, w: Math.max(0, width - railWidth()), h: height };
  });

  const defOf = (slug: string) => defs.find((def) => def.slug === slug) ?? null;
  const floating = $derived(windows.list.filter((one) => WINDOW_STATES[one.state].frame === Frame.Free || WINDOW_STATES[one.state].frame === Frame.Dock));
  const branches = $derived(Object.fromEntries((trees.view?.trees ?? []).flatMap((row) => (row.path === null ? [] : [[row.path, row.branch]]))));
  const rows = $derived(projectRows(chats, unread, branches));
  const expandedStore = $derived(windows.expanded ? windows.store(windows.expanded) : null);
  const expandedSlug = $derived(windows.list.find((one) => one.id === windows.expanded)?.slug ?? null);
  const ghost = $derived(snap === Side.None ? null : dockedRect(snap, area, windows.dockWidth));

  const openCwd = $derived(chats.find((chat) => chat.id === expandedStore?.chat)?.cwd ?? null);
  const primary = $derived(trees.view?.trees.find((row) => row.primary)?.path ?? null);
  const elsewhere = $derived(openCwd !== null && primary !== null && openCwd !== primary ? openCwd : null);
  const appUrl = $derived(elsewhere === null ? preview : (previewOf(elsewhere)?.state === PreviewState.Ready ? previewOf(elsewhere)!.url : null));

  $effect(() => {
    if (elsewhere !== null && windows.preview) {
      untrack(() => shared.tohost({ kind: ToHost.TreeWarm, paths: [elsewhere] }));
    }
  });

  $effect(() => {
    area;
    untrack(() => windows.fit());
  });
</script>

<div class="layer" bind:this={layer} bind:clientWidth={width} bind:clientHeight={height} data-testid="chat-windows">
  {#each floating as one (one.id)}
    {@const store = windows.store(one.id)}
    {@const rect = windows.frame(one)}
    {#if store && rect}
      <ChatWindow
        win={one}
        def={defOf(one.slug)}
        {store}
        {rect}
        {area}
        z={windows.order.indexOf(one.id)}
        front={windows.frontId === one.id}
        onfocus={() => windows.frontId !== one.id && windows.focus(one.id)}
        onnewchat={(agent) => defOf(one.slug) && windows.fresh(defOf(one.slug)!, agent)}
        onreveal={windows.reveal}
        onminimise={() => windows.minimise(one.id)}
        onexpand={() => windows.expand(one.id)}
        onclose={() => windows.close(one.id)}
        onmove={(dx, dy) => windows.move(one.id, dx, dy)}
        onresize={(edge, dx, dy) => windows.resize(one.id, edge, dx, dy)}
        onwidth={(px) => windows.width(one.id, px)}
        ondock={(side) => windows.dock(one.id, side)}
        onfloat={(at) => windows.float(one.id, at)}
        onsnap={(side) => (snap = side)}
        settings={settingsSlug === one.id}
        onsettings={(open) => (settingsSlug = open ? one.id : settingsSlug === one.id ? null : settingsSlug)}
        {onsave}
        {onremove}
        cloud={windows.frontId === one.id ? cloud : null}
        {onundo}
        {...shared}
        greeting={one.id === QUICK_ASK_SLUG && shared.greeting}
        context={windows.frontId === one.id ? shared.context : null}
      />
    {/if}
  {/each}
  {#if ghost}<div class="ghost" style:left="{ghost.x}px" style:top="{ghost.y}px" style:width="{ghost.w}px" style:height="{ghost.h}px" data-testid="snap-ghost"></div>{/if}
  {#if expandedSlug && expandedStore}
    <ExpandedChats {rows} {defs} selected={expandedSlug} onnewchat={(agent) => defOf(expandedSlug) && windows.fresh(defOf(expandedSlug)!, agent)} onreveal={windows.reveal} store={expandedStore} preview={appUrl} previewOpen={windows.preview} onpreview={(on) => windows.showPreview(on)} {area} onselect={(row) => defOf(row.slug) && windows.openChat(defOf(row.slug)!, row.id)} oncollapse={() => windows.collapse(windows.expanded!)} onclose={() => windows.close(windows.expanded!)} {...shared} />
  {/if}
</div>

<style>
  .layer {
    position: fixed;
    top: 0;
    left: 0;
    width: 100vw;
    height: calc(100vh - var(--row, 0px));
    z-index: 44;
    pointer-events: none;
  }

  .ghost {
    position: absolute;
    box-sizing: border-box;
    border: 1.5px solid var(--ui-accent);
    background: color-mix(in srgb, var(--ui-accent) 12%, transparent);
    pointer-events: none;
  }
</style>
