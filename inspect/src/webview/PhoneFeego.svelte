<script lang="ts">
  import Maximize2 from '@lucide/svelte/icons/maximize-2';
  import Minimize2 from '@lucide/svelte/icons/minimize-2';
  import X from '@lucide/svelte/icons/x';
  import { Tooltip } from 'bits-ui';
  import type { ComponentProps } from 'svelte';
  import type { AgentDef } from '../agents/agent-def';
  import AiPanel from './AiPanel.svelte';
  import CloudSteps from './CloudSteps.svelte';
  import type { CloudAgent } from './cloud-agent';
  import type { ChatState } from './ai-state.svelte';
  import { Height, Pull, heightAfterPull, keyboardOf, sheetPx } from './phone-feego';

  type Shared = Pick<ComponentProps<typeof AiPanel>, 'context' | 'focusTick' | 'onclearcontext' | 'tohost' | 'capture' | 'onconnect' | 'opening' | 'greeting' | 'offer'>;
  type Props = Shared & { open: boolean; def: AgentDef | null; store: ChatState | null; cloud?: CloudAgent | null; onundo?: (id: string) => void; onclose: () => void };

  const TOP_BAR_PX = 52;

  let { open, def, store, cloud = null, onundo = () => undefined, onclose, ...shared }: Props = $props();

  let height = $state(Height.Low);
  let from = $state<number | null>(null);
  let pull = $state(0);
  let viewport = $state({ layout: 0, visual: 0, offsetTop: 0 });

  const keyboard = $derived(keyboardOf(viewport));
  const sheetHeight = $derived(sheetPx({ height, visual: viewport.visual || viewport.layout, top: TOP_BAR_PX }));
  const MOVES: Record<Pull, () => void> = {
    [Pull.Stay]: () => undefined,
    [Pull.Tall]: () => (height = Height.Tall),
    [Pull.Low]: () => (height = Height.Low),
    [Pull.Close]: () => onclose()
  };

  const measure = () => {
    const visual = window.visualViewport;
    viewport = { layout: window.innerHeight, visual: visual?.height ?? window.innerHeight, offsetTop: visual?.offsetTop ?? 0 };
  };

  $effect(() => {
    measure();
    const visual = window.visualViewport;
    visual?.addEventListener('resize', measure);
    visual?.addEventListener('scroll', measure);
    window.addEventListener('resize', measure);

    return () => {
      visual?.removeEventListener('resize', measure);
      visual?.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
    };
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

  const toggle = () => (height = height === Height.Tall ? Height.Low : Height.Tall);
</script>

<Tooltip.Provider delayDuration={250}>
  <section
    class="feego"
    class:pulling={from !== null}
    class:keyboard={keyboard > 0}
    hidden={!open}
    role="dialog"
    aria-label="Feego chat"
    data-testid="phone-feego-sheet"
    data-height={height}
    style:height="{sheetHeight}px"
    style:bottom="{keyboard}px"
    style:transform={pull > 0 ? `translate3d(0, ${pull}px, 0)` : undefined}
  >
    <div class="grab" role="presentation" data-testid="feego-grab" onpointerdown={grab} onpointermove={drag} onpointerup={release} onpointercancel={release}><span class="grip"></span></div>
    {#if store}
      <AiPanel {store} title={def?.name ?? 'Feego'} role={def?.role} seed={def?.slug} slug={def?.slug ?? null} taking={open} {...shared}>
        {#snippet extra()}
          {#if cloud}<CloudSteps agent={cloud} {onundo} />{/if}
        {/snippet}
        {#snippet actions()}
          <button type="button" class="head-button" aria-label={height === Height.Tall ? 'Make it shorter' : 'Make it taller'} data-testid="feego-height" onclick={toggle}>{#if height === Height.Tall}<Minimize2 size={18} />{:else}<Maximize2 size={18} />{/if}</button>
          <button type="button" class="head-button" aria-label="Close" data-testid="feego-close" onclick={onclose}><X size={20} /></button>
        {/snippet}
      </AiPanel>
    {:else if def}
      <p class="waiting" data-testid="feego-waiting">Getting Feego ready.</p>
    {:else}
      <AiPanel title="Feego" {...shared}>
        {#snippet actions()}
          <button type="button" class="head-button" aria-label="Close" data-testid="feego-close" onclick={onclose}><X size={20} /></button>
        {/snippet}
      </AiPanel>
    {/if}
  </section>
</Tooltip.Provider>

<style>
  .feego {
    --ui-hit: 44px;
    --chat-text: 16px;

    position: fixed;
    right: 0;
    left: 0;
    z-index: 41;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    max-height: calc(100dvh - 52px - env(safe-area-inset-top));
    overflow: hidden;
    border: 1px solid var(--ui-divider);
    border-radius: 28px 28px 0 0;
    background: var(--ui-bg);
    box-shadow: 0 -30px 80px rgb(0 0 0 / 0.5);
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

  .grab {
    display: grid;
    flex: none;
    place-items: center;
    height: 28px;
    touch-action: none;
  }

  .grip {
    width: 38px;
    height: 5px;
    border-radius: 3px;
    background: var(--ui-line-strong);
  }

  .feego > :global(.ai) {
    flex: 1;
    min-height: 0;
    padding-bottom: env(safe-area-inset-bottom);
  }

  .feego.keyboard > :global(.ai) {
    padding-bottom: 0;
  }

  .head-button {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-2);
  }

  .waiting {
    margin: 24px 20px;
    color: var(--ui-text-2);
  }

  .feego :global(header) {
    height: 52px;
  }

  .feego :global(header .float),
  .feego :global(header .agent-trigger.float) {
    width: 44px;
    height: 44px;
  }

  .feego :global(.thread) {
    overflow-x: hidden;
  }

  .feego :global(textarea) {
    font-size: 16px;
  }

  .feego :global(.agent pre),
  .feego :global(.agent .table-wrap) {
    max-width: 100%;
  }

  .feego :global(.round),
  .feego :global(.model-chip),
  .feego :global(.suggestion),
  .feego :global(.connect),
  .feego :global(.buy-credits),
  .feego :global(.choices button) {
    min-height: 44px;
  }

  .feego :global(.round) {
    min-width: 44px;
  }

  .feego :global(.chip button) {
    position: relative;
  }

  .feego :global(.chip button)::after {
    content: '';
    position: absolute;
    inset: -15px;
  }

  .feego :global([data-testid='chat-footer']) {
    display: none;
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
