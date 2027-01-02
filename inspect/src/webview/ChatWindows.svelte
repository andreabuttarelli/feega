<script lang="ts">
  import { onMount, untrack, type ComponentProps } from 'svelte';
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
  import { openChats } from './open-chats.svelte';
  import { ChatZ } from './chat-stack';
  import { Side, dockedRect, type Rect } from './window-geometry';

  type Shared = Pick<ComponentProps<typeof ChatWindow>, 'context' | 'focusTick' | 'onclearcontext' | 'tohost' | 'capture' | 'onconnect' | 'opening' | 'greeting' | 'offer'>;
  type Props = Shared & { settingsSlug: string | null; onsave: (def: AgentDef) => void; onremove: (def: AgentDef) => void; cloud?: ComponentProps<typeof ChatWindow>['cloud']; onundo?: (id: string) => void; windows: ReturnType<typeof chatWindows>; defs: AgentDef[]; chats: ChatRow[]; unread: Unread; preview: string; area: Rect; phone?: boolean };

  const FALLBACK_RAIL_PX = 44;

  let { windows, defs, chats, unread, preview, area = $bindable(), phone = false, settingsSlug = $bindable(), onsave, onremove, cloud = null, onundo, ...shared }: Props = $props();

  let layer = $state<HTMLElement>();
  let width = $state(0);
  let height = $state(0);
  let snap = $state(Side.None);

  const railWidth = () => (layer ? parseFloat(getComputedStyle(layer).getPropertyValue('--rail-w')) || FALLBACK_RAIL_PX : FALLBACK_RAIL_PX);

  $effect(() => {
    area = { x: railWidth(), y: 0, w: Math.max(0, width - railWidth()), h: height };
  });

  const defOf = (slug: string) => defs.find((def) => def.slug === slug) ?? null;
  onMount(() =>
    phone
      ? undefined
      : openChats.hold(() =>
          windows.list.flatMap((one) => {
            const def = defOf(one.slug);

            return def ? [{ chat: one.chat ?? windows.store(one.slug)?.chat, front: () => windows.open(def), drop: () => windows.close(one.slug) }] : [];
          })
        )
  );

  const floating = $derived(phone ? [] : windows.list.filter((one) => WINDOW_STATES[one.state].frame === Frame.Free || WINDOW_STATES[one.state].frame === Frame.Dock));
  const branches = $derived(Object.fromEntries((trees.view?.trees ?? []).flatMap((row) => (row.path === null ? [] : [[row.path, row.branch]]))));
  const rows = $derived(projectRows(chats, unread, branches));
  const expandedStore = $derived(windows.expanded ? windows.store(windows.expanded) : null);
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

<div class="layer" class:phone bind:this={layer} bind:clientWidth={width} bind:clientHeight={height} data-testid="chat-windows">
  {#each floating as one (one.slug)}
    {@const store = windows.store(one.slug)}
    {@const rect = windows.frame(one)}
    {#if store && rect}
      <ChatWindow
        win={one}
        def={defOf(one.slug)}
        {store}
        {rect}
        {area}
        z={windows.stack(one.slug)}
        front={windows.front === one.slug}
        onfocus={() => windows.front !== one.slug && windows.focus(one.slug)}
        onminimise={() => windows.minimise(one.slug)}
        onexpand={() => windows.expand(one.slug)}
        onclose={() => windows.close(one.slug)}
        onmove={(dx, dy) => windows.move(one.slug, dx, dy)}
        onresize={(edge, dx, dy) => windows.resize(one.slug, edge, dx, dy)}
        onwidth={(px) => windows.width(one.slug, px)}
        ondock={(side) => windows.dock(one.slug, side)}
        onfloat={(at) => windows.float(one.slug, at)}
        onsnap={(side) => (snap = side)}
        settings={settingsSlug === one.slug}
        onsettings={(open) => (settingsSlug = open ? one.slug : settingsSlug === one.slug ? null : settingsSlug)}
        {onsave}
        {onremove}
        cloud={windows.front === one.slug ? cloud : null}
        {onundo}
        {...shared}
        greeting={one.slug === QUICK_ASK_SLUG && shared.greeting}
        context={windows.front === one.slug ? shared.context : null}
      />
    {/if}
  {/each}
  {#if ghost}<div class="ghost dock-hint" style:left="{ghost.x}px" style:top="{ghost.y}px" style:width="{ghost.w}px" style:height="{ghost.h}px" style:z-index={ChatZ.Over} data-testid="snap-ghost"></div>{/if}
  {#if !phone && windows.expanded && expandedStore}
    <ExpandedChats {rows} {defs} selected={windows.expanded} store={expandedStore} preview={appUrl} previewOpen={windows.preview} onpreview={(on) => windows.showPreview(on)} {area} onselect={(row) => defOf(row.slug) && windows.openChat(defOf(row.slug)!, row.id)} oncollapse={() => windows.collapse(windows.expanded!)} onclose={() => windows.close(windows.expanded!)} {...shared} />
  {/if}
</div>

<style>
  .layer {
    position: absolute;
    top: 0;
    left: 0;
    width: 100vw;
    height: calc(100vh - var(--row, 0px));
    pointer-events: none;
  }

  .ghost {
    position: absolute;
    box-sizing: border-box;
    pointer-events: none;
  }
</style>
