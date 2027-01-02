<script lang="ts">
  import { lockSelect } from './no-select';
  import Maximize2 from '@lucide/svelte/icons/maximize-2';
  import Minimize2 from '@lucide/svelte/icons/minimize-2';
  import Brain from '@lucide/svelte/icons/brain';
  import Minus from '@lucide/svelte/icons/minus';
  import Settings from '@lucide/svelte/icons/settings';
  import X from '@lucide/svelte/icons/x';
  import { Tooltip } from 'bits-ui';
  import { tick, type ComponentProps } from 'svelte';
  import type { AgentDef } from '../agents/agent-def';
  import { AgentSettings } from './lazy-screens';
  import AiPanel from './AiPanel.svelte';
  import CloudSteps from './CloudSteps.svelte';
  import type { CloudAgent } from './cloud-agent';
  import { ai, type ChatState } from './ai-state.svelte';
  import { nameOf, shownDefName } from './chat-face';
  import { Frame, WINDOW_STATES, WindowState } from './chat-window-states';
  import type { ChatWindow } from './chat-windows';
  import RailTip from './RailTip.svelte';
  import { Edge, Side, moveBy, resizeRect, shiftOf, snapAt, type Rect } from './window-geometry';

  type Shared = Pick<ComponentProps<typeof AiPanel>, 'context' | 'focusTick' | 'onclearcontext' | 'tohost' | 'capture' | 'onconnect' | 'opening' | 'greeting' | 'offer'>;
  type Props = Shared & { win: ChatWindow; def: AgentDef | null; store: ChatState; rect: Rect; area: Rect; z: number; front: boolean; onfocus: () => void; onminimise: () => void; onexpand: () => void; onclose: () => void; onmove: (dx: number, dy: number) => void; onresize: (edge: Edge, dx: number, dy: number) => void; onwidth: (px: number) => void; ondock: (side: Side.Left | Side.Right) => void; onfloat: (at: { x: number; y: number }) => void; onsnap: (side: Side) => void; settings: boolean; onsettings: (open: boolean) => void; onsave: (def: AgentDef) => void; onremove: (def: AgentDef) => void; cloud?: CloudAgent | null; onundo?: (id: string) => void };

  const DETACH_PX = 6;
  const FLOATING_EDGES = Object.values(Edge);

  let { win, def, store, rect, area, z, front, onfocus, onminimise, onexpand, onclose, onmove, onresize, onwidth, ondock, onfloat, onsnap, settings, onsettings, onsave, onremove, cloud = null, onundo = () => undefined, focusTick = 0, ...shared }: Props = $props();

  let history = $state(false);

  $effect(() => {
    history && onsettings(false);
  });

  let live = $state<Rect | null>(null);

  const row = $derived(WINDOW_STATES[win.state]);
  const chatName = $derived((store.chat && nameOf(ai.chats, store.chat)) || shownDefName(def));
  const docked = $derived(row.frame === Frame.Dock);
  const shown = $derived(live ?? rect);
  const edges = $derived(docked ? [row.side === Side.Left ? Edge.E : Edge.W] : FLOATING_EDGES);

  function grab(event: PointerEvent) {
    if (event.button !== 0 || (event.target as HTMLElement).closest('button')) {
      return;
    }
    event.preventDefault();
    const target = event.currentTarget as HTMLElement;
    target.setPointerCapture(event.pointerId);
    const unlock = lockSelect();
    let origin = { x: event.clientX, y: event.clientY, rect: shown };
    let detaching = false;
    let snap = Side.None;
    let pending: { dx: number; dy: number; x: number } | null = null;
    let frame: number | null = null;

    const flush = () => {
      frame = null;
      if (!pending) {
        return;
      }
      live = moveBy(origin.rect, pending.dx, pending.dy, area);
      snap = snapAt(pending.x, area);
      onsnap(snap);
      pending = null;
    };

    const move = async (next: PointerEvent) => {
      if (detaching) {
        return;
      }
      const dx = next.clientX - origin.x;
      const dy = next.clientY - origin.y;
      if (docked && Math.hypot(dx, dy) < DETACH_PX) {
        return;
      }
      if (docked) {
        detaching = true;
        onfloat({ x: next.clientX - origin.rect.w / 2, y: next.clientY - 16 });
        await tick();
        origin = { x: next.clientX, y: next.clientY, rect };
        detaching = false;
        return;
      }
      pending = { dx, dy, x: next.clientX };
      frame ??= requestAnimationFrame(flush);
    };

    const drop = (next: PointerEvent) => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', drop);
      target.removeEventListener('pointercancel', drop);
      target.releasePointerCapture(event.pointerId);
      unlock();
      frame !== null && cancelAnimationFrame(frame);
      pending && flush();
      onsnap(Side.None);
      if (live && snap !== Side.None) {
        ondock(snap);
      } else if (live) {
        onmove(next.clientX - origin.x, next.clientY - origin.y);
      }
      live = null;
    };

    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', drop);
    target.addEventListener('pointercancel', drop);
  }

  function stretch(edge: Edge, event: PointerEvent) {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const target = event.currentTarget as HTMLElement;
    target.setPointerCapture(event.pointerId);
    const unlock = lockSelect();
    const origin = { x: event.clientX, y: event.clientY, rect: shown, width: win.dockWidth };

    const move = (next: PointerEvent) => {
      const dx = next.clientX - origin.x;
      const dy = next.clientY - origin.y;
      if (docked) {
        onwidth(origin.width + (row.side === Side.Left ? dx : -dx));
        return;
      }
      live = resizeRect(origin.rect, edge, dx, dy, area);
    };

    const drop = (next: PointerEvent) => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', drop);
      target.removeEventListener('pointercancel', drop);
      target.releasePointerCapture(event.pointerId);
      unlock();
      if (live) {
        onresize(edge, next.clientX - origin.x, next.clientY - origin.y);
      }
      live = null;
    };

    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', drop);
    target.addEventListener('pointercancel', drop);
  }
</script>

<Tooltip.Provider delayDuration={250}>
  <section class="window" class:docked class:front data-state={win.state} data-slug={win.slug} data-testid="chat-window" aria-label="{chatName} chat" style:left="{rect.x}px" style:top="{rect.y}px" style:transform={live ? shiftOf(rect, live) : undefined} style:width="{shown.w}px" style:height="{shown.h}px" style:z-index={z} data-side={docked ? row.side : undefined} onpointerdowncapture={onfocus}>
    <div class="drag" class:moving={live !== null && !docked} role="presentation" data-testid="window-drag" onpointerdown={grab} ondblclick={onexpand}></div>
    <AiPanel {store} title={chatName} role={def?.role} seed={def?.slug} slug={def?.slug ?? null} panelOpen={settings && def !== null} bind:historyOpen={history} onpanelclose={() => onsettings(false)} onprovider={(provider) => def && onsave({ ...def, provider })} taking={front} focusTick={front ? focusTick : 0} {...shared}>
      {#snippet extra()}
        {#if cloud}<CloudSteps agent={cloud} {onundo} />{/if}
      {/snippet}
      {#snippet panel()}
        {#if def}<AgentSettings {def} {onsave} {onremove} tohost={shared.tohost} />{/if}
      {/snippet}
      {#snippet agentMenu(close: () => void)}
        {#if def}
          <button type="button" class="menu-row" data-testid="window-settings" onclick={() => (onsettings(!settings), close())}><Settings size={14} /><span>Agent settings</span></button>
          <button type="button" class="menu-row" data-testid="window-memory" onclick={() => (onsettings(true), close())}><Brain size={14} /><span>Memory</span></button>
        {/if}
      {/snippet}
      {#snippet actions()}
        <RailTip label="Minimise" side="bottom"><button type="button" class="icon float" aria-label="Minimise" data-testid="window-minimise" onclick={onminimise}><Minus size={14} /></button></RailTip>
        <RailTip label="Full screen" side="bottom"><button type="button" class="icon float" aria-label="Full screen" data-testid="window-expand" onclick={onexpand}>{#if win.state === WindowState.Expanded}<Minimize2 size={14} />{:else}<Maximize2 size={14} />{/if}</button></RailTip>
        <RailTip label="Close" side="bottom"><button type="button" class="icon float" aria-label="Close" data-testid="window-close" onclick={onclose}><X size={14} /></button></RailTip>
      {/snippet}
    </AiPanel>
    {#each edges as edge (edge)}
      <span class="edge {edge}" role="separator" aria-label="Resize {edge}" data-testid="window-edge-{edge}" onpointerdown={(event) => stretch(edge, event)}></span>
    {/each}
  </section>
</Tooltip.Provider>

<style>
  .window {
    position: absolute;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-lg);
    background: var(--ui-panel);
    box-shadow: var(--ui-shadow-raised);
    color: var(--ui-text);
    pointer-events: auto;
    contain: layout style;
    animation: appear 160ms cubic-bezier(0.16, 1, 0.3, 1) both;
  }

  :global(.menu-row) {
    display: flex;
    align-items: center;
    gap: 8px;
    height: var(--ui-hit);
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  :global(.menu-row:hover) {
    background: var(--ui-input-hover);
  }

  .window.front {
    box-shadow: var(--ui-shadow-float);
  }

  .window.docked {
    border-radius: 0;
    border-top: 0;
    border-bottom: 0;
    box-shadow: none;
  }

  .window[data-side='left'] {
    border-left: 0;
  }

  .window[data-side='right'] {
    border-right: 0;
  }

  @keyframes appear {
    from {
      opacity: 0;
      transform: scale(0.98);
    }
  }

  .drag {
    position: absolute;
    z-index: 1;
    top: 0;
    left: 0;
    right: 0;
    height: var(--rail-top, 40px);
    cursor: grab;
    touch-action: none;
  }

  .drag.moving {
    cursor: grabbing;
  }

  .window > :global(.ai) {
    flex: 1;
    min-height: 0;
  }

  .icon {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .icon:hover {
    color: var(--ui-text);
  }

  .edge {
    position: absolute;
    z-index: 3;
    touch-action: none;
  }

  .edge.n,
  .edge.s {
    left: 14px;
    right: 14px;
    height: 6px;
    cursor: ns-resize;
  }

  .edge.e,
  .edge.w {
    top: 14px;
    bottom: 14px;
    width: 6px;
    cursor: ew-resize;
  }

  .edge.n {
    top: 0;
  }

  .edge.s {
    bottom: 0;
  }

  .edge.e {
    right: 0;
  }

  .edge.w {
    left: 0;
  }

  .edge.ne,
  .edge.nw,
  .edge.se,
  .edge.sw {
    width: 14px;
    height: 14px;
  }

  .edge.ne {
    top: 0;
    right: 0;
    cursor: nesw-resize;
  }

  .edge.sw {
    bottom: 0;
    left: 0;
    cursor: nesw-resize;
  }

  .edge.nw {
    top: 0;
    left: 0;
    cursor: nwse-resize;
  }

  .edge.se {
    bottom: 0;
    right: 0;
    cursor: nwse-resize;
  }

  .docked .edge.e,
  .docked .edge.w {
    top: 0;
    bottom: 0;
  }

  .edge.e:hover,
  .edge.w:hover {
    background: color-mix(in srgb, var(--ui-accent) 40%, transparent);
  }
</style>
