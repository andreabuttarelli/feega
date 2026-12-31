<script lang="ts">
  import type { DiffView } from '../host/ai/agent-session';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import History from '@lucide/svelte/icons/history';
  import { offsetTopOf, undoScroll } from './phone-element';
  import { Tooltip } from 'bits-ui';
  import type { ComponentProps } from 'svelte';
  import type { AgentDef } from '../agents/agent-def';
  import AiPanel from './AiPanel.svelte';
  import CloudSteps from './CloudSteps.svelte';
  import type { CloudAgent } from './cloud-agent';
  import type { ChatState } from './ai-state.svelte';
  import CalendarClock from '@lucide/svelte/icons/calendar-clock';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import Smile from '@lucide/svelte/icons/smile';
  import type { Snippet } from 'svelte';
  import type { FeegoLook } from '../../../packages/faces/src';
  import FacePicker from './FacePicker.svelte';
  import FeegoMark from './FeegoMark.svelte';
  import PhoneFrame from './PhoneFrame.svelte';
  import { ai } from './ai-state.svelte';
  import { nameOf, shownDefName } from './chat-face';
  import { faceSeed } from './chat-panels';
  import { dressChat } from './dress-chat';
  import { feegoFace } from './feego-face.svelte';
  import { lookBook } from './look-book.svelte';
  import { SheetKind } from './phone';
  import { Height, Pull, heightAfterPull, keyboardOf, sheetPx } from './phone-feego';
  import { keyboardAhead, slideDock } from './phone-keyboard.svelte';

  type Shared = Pick<ComponentProps<typeof AiPanel>, 'where' | 'context' | 'focusTick' | 'onclearcontext' | 'tohost' | 'capture' | 'onconnect' | 'offer'>;
  type Props = Shared & { open: boolean; def: AgentDef | null; store: ChatState | null; cloud?: CloudAgent | null; onundo?: (id: string) => void; onsee: (diffs: DiffView[]) => void; onclose: () => void; over?: SheetKind | null; onover?: (kind: SheetKind) => void; routines?: Snippet<[() => void]> };

  let { open, def, store, cloud = null, onundo = () => undefined, onsee, onclose, over = null, onover = () => undefined, routines, ...shared }: Props = $props();

  const HEAD_FACE_PX = 28;
  const ROOT_PAGE = 'root';
  const AVATAR_PAGE = 'avatar';
  const ROUTINES_PAGE = 'routines';

  let agentPage = $state(ROOT_PAGE);
  let height = $state(Height.Full);
  let from = $state<number | null>(null);
  let pull = $state(0);
  let history = $state(false);
  let viewport = $state({ layout: 0, visual: 0, offsetTop: 0 });

  let sheet = $state<HTMLElement>();
  let settledAt = 0;

  const measured = $derived(keyboardOf(viewport));
  const ahead = keyboardAhead(() => measured);
  const keyboard = $derived(ahead.px);
  const room = $derived((viewport.visual || viewport.layout) - (keyboard - measured));
  const sheetHeight = $derived(sheetPx({ height, visual: room }));
  const MOVES: Record<Pull, () => void> = {
    [Pull.Stay]: () => undefined,
    [Pull.Full]: () => (height = Height.Full),
    [Pull.Close]: () => onclose()
  };

  const measure = () => {
    const visual = window.visualViewport;
    viewport = { layout: document.documentElement.clientHeight, visual: visual?.height ?? window.innerHeight, offsetTop: visual ? offsetTopOf(visual) : 0 };
    open && undoScroll();
  };
  const settled = () => (measure(), requestAnimationFrame(measure));

  $effect(() => {
    measure();
    const visual = window.visualViewport;
    visual?.addEventListener('resize', settled);
    visual?.addEventListener('scroll', settled);
    window.addEventListener('resize', measure);

    return () => {
      visual?.removeEventListener('resize', settled);
      visual?.removeEventListener('scroll', settled);
      window.removeEventListener('resize', measure);
    };
  });

  $effect(() => {
    const moved = keyboard - settledAt;
    settledAt = keyboard;
    sheet && open && slideDock(sheet, moved);
  });

  $effect(() => {
    if (open) {
      height = Height.Full;
    }
  });

  const grab = (e: PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    from = e.clientY;
  };

  const drag = (e: PointerEvent) => {
    if (from !== null) {
      pull = e.clientY - from;
    }
  };

  const release = () => {
    if (from === null) {
      return;
    }
    const moved = pull;
    from = null;
    pull = 0;
    MOVES[heightAfterPull(height, moved)]();
  };

  const chat = $derived((store ?? ai).chat);
  const name = $derived((chat && nameOf(ai.chats, chat)) || shownDefName(def, 'New chat'));
  const seed = $derived(chat ? faceSeed(chat) : def?.slug);
  const look = $derived(seed ? lookBook.lookOf(seed) : feegoFace.look);
  const titles = $derived<Record<string, string>>({ [ROOT_PAGE]: name, [AVATAR_PAGE]: 'avatar', [ROUTINES_PAGE]: 'routines' });

  $effect(() => {
    over === SheetKind.FeegoAgent || (agentPage = ROOT_PAGE);
  });

  const dress = (next: FeegoLook) => dressChat(chat, next, shared.tohost);

  const openAgent = () => onover(SheetKind.FeegoAgent);
  const adding = () => over === SheetKind.FeegoAdd;
  const add = (open: boolean) => {
    if (open) {
      onover(SheetKind.FeegoAdd);

      return;
    }
    adding() && onclose();
  };

  const see = (diffs: DiffView[]) => {
    height = Height.Strip;
    onsee(diffs);
  };
</script>

<Tooltip.Provider delayDuration={250}>
  <section
    bind:this={sheet}
    onfocusin={ahead.focused}
    onfocusout={ahead.left}
    class="feego"
    class:pulling={from !== null}
    class:keyboard={keyboard > 0}
    class:strip={height === Height.Strip}
    hidden={!open}
    role="dialog"
    aria-label="{name} chat"
    data-testid="phone-feego-sheet"
    data-height={height}
    style:height="{sheetHeight}px"
    style:bottom="{keyboard}px"
    style:transform={pull > 0 ? `translate3d(0, ${pull}px, 0)` : undefined}
  >
    <div class="top" role="presentation" data-testid="feego-grab" onpointerdown={grab} onpointermove={drag} onpointerup={release} onpointercancel={release}>
      <button type="button" class="side" aria-label="Close" data-testid="feego-close" onpointerdown={(e) => e.stopPropagation()} onclick={onclose}><ChevronDown size={26} /></button>
      <button type="button" class="head" aria-label="{name}, avatar and routines" data-testid="phone-agent-head" onpointerdown={(e) => e.stopPropagation()} onclick={openAgent}><FeegoMark size={HEAD_FACE_PX} {seed} /><h1>{name}</h1></button>
      <button type="button" class="side" class:on={history} aria-label="History" aria-pressed={history} data-testid="ai-history" onpointerdown={(e) => e.stopPropagation()} onclick={() => (history = !history)}><History size={20} /></button>
    </div>
    {#if store}
      <AiPanel phone onsee={see} onedit={onclose} {store} onagent={openAgent} {addSheet} bind:more={adding, add} title={name} role={def?.role} seed={def?.slug} slug={def?.slug ?? null} taking={open} bind:historyOpen={history} {...shared}>
        {#snippet extra()}
          {#if cloud}<CloudSteps agent={cloud} {onundo} />{/if}
        {/snippet}
      </AiPanel>
    {:else if def}
      <p class="waiting" data-testid="feego-waiting">Getting your agent ready.</p>
    {:else}
      <AiPanel phone onedit={onclose} onagent={openAgent} {addSheet} bind:more={adding, add} title={name} {...shared} />
    {/if}
    {#if height === Height.Strip}
      <div class="lift" role="presentation" data-testid="feego-lift" onpointerdown={grab} onpointermove={drag} onpointerup={release} onpointercancel={release}></div>
    {/if}
    {#if over === SheetKind.FeegoAgent}
      <PhoneFrame title={titles[agentPage]} label="Avatar and routines" testid="phone-agent" {onclose}>
        {#if agentPage === ROOT_PAGE}
          <div class="fm-kit agent-rows">
            <button type="button" class="fm-row" data-testid="phone-agent-avatar" onclick={() => (agentPage = AVATAR_PAGE)}><Smile size={20} /><span class="fm-name">avatar</span></button>
            <button type="button" class="fm-row" data-testid="phone-agent-routines" onclick={() => (agentPage = ROUTINES_PAGE)}><CalendarClock size={20} /><span class="fm-name">routines</span></button>
          </div>
        {:else}
          <div class="fm-kit agent-rows">
            <button type="button" class="fm-row" data-testid="phone-agent-back" onclick={() => (agentPage = ROOT_PAGE)}><ChevronLeft size={20} /><span class="fm-name">back</span></button>
          </div>
          {#if agentPage === AVATAR_PAGE}
            <div class="picker-room"><FacePicker {look} onchoose={dress} /></div>
          {:else}
            <div class="agent-rows">{@render routines?.(onclose)}</div>
          {/if}
        {/if}
      </PhoneFrame>
    {/if}
  </section>
</Tooltip.Provider>

{#snippet addSheet(rows: Snippet)}
  <PhoneFrame title="add" label="Add" testid="phone-add" {onclose}>
    <div class="add-rows">{@render rows()}</div>
  </PhoneFrame>
{/snippet}

<style>
  .feego {
    --ui-hit: 44px;
    --chat-text: 16px;
    --chat-line: 1.45;

    position: fixed;
    right: 0;
    left: 0;
    z-index: 60;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    overflow: hidden;
    background: var(--ui-bg);
    color: var(--ui-text);
    font-size: 16px;
    animation: rise 280ms cubic-bezier(0.16, 1, 0.3, 1);
    will-change: transform;
  }

  .feego[hidden] {
    display: none;
  }

  .feego.pulling {
    animation: none;
  }

  .feego.strip {
    border-top: 1px solid var(--ui-divider);
    border-radius: 28px 28px 0 0;
    box-shadow: 0 -30px 80px rgb(0 0 0 / 0.5);
  }

  .top {
    display: grid;
    flex: none;
    grid-template-columns: 52px 1fr 52px;
    align-items: center;
    height: calc(52px + env(safe-area-inset-top));
    padding: env(safe-area-inset-top) 8px 0;
    touch-action: none;
  }

  .strip .top {
    display: none;
  }

  .feego :global(.phone-row .face.plus) {
    border-radius: var(--ui-radius-full);
    background: color-mix(in srgb, var(--ui-text) 12%, var(--ui-bg));
    color: var(--ui-text);
  }

  .feego :global(.phone-row .face.plus svg) {
    width: 22px;
    height: 22px;
  }

  .feego :global(button.feego-face-trigger) {
    display: inline-grid;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
  }

  .head {
    display: flex;
    justify-content: center;
    justify-self: center;
    align-items: center;
    gap: 8px;
    min-width: 0;
    max-width: 100%;
    min-height: 44px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    color: inherit;
    font: inherit;
  }

  .head h1,
  .feego :global([data-testid='phone-agent'] h1) {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .agent-rows :global(.fm-row),
  .add-rows :global(.fm-row) {
    min-height: 48px;
  }

  .picker-room :global(.picker) {
    width: 100%;
  }

  .picker-room :global(.grid) {
    grid-template-columns: repeat(7, 44px);
  }

  .picker-room :global(.choice) {
    width: 44px;
    height: 44px;
  }

  .picker-room :global(.reset) {
    height: 44px;
  }

  h1 {
    margin: 0;
    font-size: 17px;
    font-weight: 500;
    letter-spacing: -0.02em;
    text-align: center;
  }

  .side {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    color: var(--ui-text-2);
  }

  .side.on {
    color: var(--ui-text);
  }

  .lift {
    position: absolute;
    top: 0;
    right: 0;
    left: 0;
    height: calc(100% - 96px);
    touch-action: none;
  }

  .feego:not(.strip):not(.keyboard) {
    height: 100dvh !important;
  }

  .feego > :global(.ai) {
    position: relative;
    flex: 1;
    min-height: 0;
    padding-bottom: env(safe-area-inset-bottom);
  }

  .feego.keyboard > :global(.ai) {
    padding-bottom: 0;
  }

  .feego.keyboard:not(.strip) {
    box-shadow:
      0 25vh 0 0 var(--ui-bg),
      0 50vh 0 0 var(--ui-bg),
      0 75vh 0 0 var(--ui-bg);
  }

  .waiting {
    margin: 24px 20px;
    color: var(--ui-text-2);
  }

  .feego :global(.thread) {
    gap: 16px;
    padding: 8px 20px 16px;
    overflow-x: hidden;
  }

  .feego.strip :global(.user),
  .feego.strip :global(.see-it:not(.undo)) {
    display: none;
  }

  .feego.strip :global(.thread) {
    padding-top: 28px;
    overflow: hidden;
    pointer-events: none;
  }

  .feego :global(.user:not(.queued)) {
    align-self: flex-end;
    max-width: 86%;
    padding: 12px 16px;
    border-radius: 20px 20px 6px 20px;
    background: color-mix(in srgb, var(--ui-text) 12%, var(--ui-bg));
    font-size: 16px;
    line-height: 1.4;
  }

  .feego :global(.agent),
  .feego :global(.error),
  .feego :global(.note) {
    font-size: 16px;
    line-height: 1.45;
  }

  .feego :global(.agent pre),
  .feego :global(.agent .table-wrap) {
    max-width: 100%;
  }

  .feego :global(.empty) {
    flex: 1;
    align-items: stretch;
    justify-content: space-between;
    gap: 14px;
    padding: 0 0 12px;
    text-align: center;
  }

  .feego :global(.empty-core) {
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 18px;
  }

  .feego :global(.empty p) {
    color: var(--ui-text);
    font-size: 26px;
    font-weight: 500;
    letter-spacing: -0.04em;
    line-height: 1.1;
  }

  .feego :global(.suggestions.chips) {
    flex-direction: row;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
    margin-top: 0;
  }

  .feego :global(.suggestions.chips .suggestion) {
    width: auto;
    min-height: 44px;
    padding: 0 18px;
    border: 0;
    border-radius: 22px;
    background: color-mix(in srgb, var(--ui-text) 12%, var(--ui-bg));
    background-image: none;
    color: var(--ui-text);
    font-size: 16px;
    text-align: left;
  }

  .feego :global(.permission) {
    padding: 16px;
    border: 0;
    border-radius: 20px;
    background: color-mix(in srgb, var(--ui-text) 8%, var(--ui-bg));
  }

  .feego :global(.permission-head) {
    font-size: 17px;
    font-weight: 500;
  }

  .feego :global(.see-change) {
    margin: 8px 0;
    color: var(--ui-text-2);
    font-size: 15px;
  }

  .feego :global(.see-change summary) {
    min-height: 44px;
    display: flex;
    align-items: center;
  }

  .feego :global(.choices) {
    display: flex;
    gap: 10px;
  }

  .feego :global(.choices button) {
    flex: 1;
    min-height: 48px;
    border: 0;
    border-radius: 24px;
    background: color-mix(in srgb, var(--ui-text) 14%, var(--ui-bg));
    color: var(--ui-text);
    font-size: 16px;
  }

  .feego :global(.choices button.allow) {
    background: #ff5100;
    color: #fff;
  }

  .feego :global(.changed.see) {
    display: flex;
    flex-direction: row;
    align-self: stretch;
    align-items: center;
    justify-content: space-between;
    text-align: left;
    gap: 12px;
    color: var(--ui-text-2);
    font-size: 15px;
  }

  .feego :global(.see-it) {
    min-width: 44px;
    min-height: 44px;
    padding: 0 18px;
    border: 0;
    border-radius: 22px;
    background: color-mix(in srgb, var(--ui-text) 14%, var(--ui-bg));
    color: var(--ui-text);
    font: inherit;
  }

  .feego :global(.retry) {
    min-height: 44px;
    padding: 0 18px;
    border: 0;
    border-radius: 22px;
    background: #ff5100;
    color: #fff;
    font-size: 16px;
  }

  .feego :global(.thread.gated),
  .feego :global(.dock.gated) {
    visibility: hidden;
  }

  .feego > :global(.ai) {
    --chat-pad: 20px !important;
  }

  .feego :global(.dock) {
    padding: 0 0 12px;
  }

  .feego :global(.composer) {
    padding: 0;
    border: 0;
    background: none;
  }

  .feego :global(.phone-row) {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 60px;
    padding: 8px;
    border-radius: 30px;
    background: color-mix(in srgb, var(--ui-text) 10%, var(--ui-bg));
  }

  .feego :global(.phone-row .face) {
    position: relative;
    display: grid;
    flex: none;
    place-items: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
  }

  .feego :global(.phone-row .face .badge) {
    position: absolute;
    right: -2px;
    bottom: -2px;
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: #3a3a3c;
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--ui-text) 10%, var(--ui-bg));
    color: #fff;
    transition: transform 180ms ease;
  }

  .feego :global(.phone-row .face.open .badge) {
    background: #ececec;
    color: #111;
    transform: rotate(45deg);
  }

  .feego :global(.phone-row textarea) {
    flex: 1;
    min-width: 0;
    min-height: 40px;
    padding: 9px 0;
    border: 0;
    background: none;
    color: var(--ui-text);
    font-size: 16px;
    line-height: 22px;
  }

  .feego :global(.phone-row .round) {
    display: grid;
    flex: none;
    place-items: center;
    width: 44px;
    height: 44px;
    min-height: 44px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: color-mix(in srgb, var(--ui-text) 14%, var(--ui-bg));
    color: var(--ui-text-2);
  }

  .feego :global(.phone-row .round.primary) {
    background: #ff5100;
    color: #fff;
  }

  .feego :global(.phone-row .round.primary:disabled) {
    background: color-mix(in srgb, var(--ui-text) 14%, var(--ui-bg));
    color: var(--ui-text-3);
  }

  .feego :global(.phone-row.wrapped) {
    flex-wrap: wrap;
    border-radius: 30px;
  }

  .feego :global(.phone-row.wrapped textarea) {
    flex: 1 0 100%;
    order: -1;
    padding: 9px 12px;
  }

  .feego :global(.phone-row.wrapped .face) {
    margin-right: auto;
  }

  .feego :global(.phone-more) {
    display: flex;
    flex-direction: column;
    order: -1;
    align-self: flex-start;
    width: 250px;
    margin: 0 0 8px;
    padding: 4px 16px;
    border-radius: 24px;
    background: color-mix(in srgb, var(--ui-text) 10%, var(--ui-bg));
  }

  .feego :global(.more-row) {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 52px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: 16px;
    text-align: left;
  }

  .feego :global(.more-row .grow) {
    flex: 1;
  }

  .feego :global(.more-advanced summary) {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 52px;
    color: var(--ui-text-2);
    font-size: 16px;
  }

  .feego :global(.more-advanced .tools) {
    padding-bottom: 12px;
  }

  .feego :global(.more-advanced [data-testid='ai-plus']) {
    display: none;
  }

  .feego :global(.phone-more .model-chip),
  .feego :global(.phone-more .agent-trigger) {
    min-height: 44px;
    min-width: 44px;
  }

  .feego :global(.chip) {
    height: 28px;
    margin-bottom: 8px;
    padding: 0 6px 0 10px;
    border-radius: 14px;
    font-size: 14px;
  }

  .feego :global(.chip button) {
    position: relative;
  }

  .feego :global(.chip button)::after {
    content: '';
    position: absolute;
    inset: -15px;
  }

  .feego :global([data-testid='chat-footer']),
  .feego :global([data-testid='ai-upgrade']) {
    display: none;
  }

  .feego :global(.connect),
  .feego :global(.buy-credits) {
    min-height: 44px;
  }

  .feego :global(.gate) {
    position: absolute;
    inset: 0;
    z-index: 2;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 14px;
    padding: 0 32px 64px;
    background: var(--ui-bg);
    text-align: center;
  }

  .feego :global(.gate h2) {
    margin: 12px 0 0;
    font-size: 34px;
    font-weight: 500;
    letter-spacing: -0.045em;
    line-height: 1.05;
  }

  .feego :global(.gate p) {
    margin: 0;
    max-width: 300px;
    color: var(--ui-text-2);
    font-size: 17px;
    line-height: 1.4;
  }

  .feego :global(.gate-button) {
    min-height: 56px;
    margin-top: 14px;
    padding: 0 32px;
    border: 0;
    border-radius: 28px;
    background: #ff5100;
    color: #fff;
    font: inherit;
    font-size: 17px;
    font-weight: 500;
  }

  @keyframes rise {
    from {
      transform: translate3d(0, 100%, 0);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .feego {
      animation: none;
    }
  }
</style>
