<script lang="ts">
  import { onMount, type Component } from 'svelte';
  import { DEFAULT_AGENTS } from '../../../../../inspect/src/agents/agent-def';
  import { EDITOR_CLASS, EDITOR_THEME_CSS } from './design/editor-theme';
  import { itemsAt, signatureAt, stateAt } from './design/chat-script';

  const CHAT_WIDTH_PX = 340;
  const REDUCED_PROGRESS = 1;
  const AGENT = { id: 'codex', label: 'your agent', installed: true, install: '', adapter: true };

  let Overlay = $state<Component<any> | null>(null);
  let store = $state<any>(null);

  onMount(() => {
    (window as unknown as { acquireVsCodeApi: () => { postMessage: () => void } }).acquireVsCodeApi = () => ({ postMessage: () => undefined });

    const scene = document.getElementById('design')!;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    let last = '';
    let alive = true;

    const progress = () => (reduced ? REDUCED_PROGRESS : parseFloat(getComputedStyle(scene).getPropertyValue('--p')) || 0);

    const sync = () => {
      const p = progress();
      const signature = signatureAt(p);
      if (signature === last) {
        return;
      }

      last = signature;
      store.items = itemsAt(p);
      store.state = stateAt(p);
    };

    const tick = () => {
      frame = requestAnimationFrame(tick);
      sync();
    };

    (async () => {
      const [overlay, state, detail, kinds] = await Promise.all([import('../../../../../inspect/src/webview/AgentOverlay.svelte'), import('../../../../../inspect/src/webview/ai-state.svelte'), import('../../../../../inspect/src/webview/chat-detail.svelte'), import('../../../../../inspect/src/chat-detail')]);
      if (!alive) {
        return;
      }

      detail.chatDetail.level = kinds.ChatDetail.Steps;
      state.ai.agents = [AGENT];
      state.ai.listed = true;
      store = state.chatState();
      store.agent = AGENT.id;
      Overlay = overlay.default;
      sync();
      tick();
    })();

    return () => {
      alive = false;
      cancelAnimationFrame(frame);
    };
  });

  const nothing = () => undefined;
  const noPicture = async () => null;
</script>

<svelte:head>
  {@html `<style>${EDITOR_THEME_CSS}</style>`}
</svelte:head>

<aside class="dock {EDITOR_CLASS}" aria-label="an agent editing the page">
  {#if Overlay && store}
    <Overlay
      {store}
      def={DEFAULT_AGENTS[0]}
      pinned
      scrim={false}
      width={CHAT_WIDTH_PX}
      context={null}
      onsave={nothing}
      onremove={nothing}
      onpin={nothing}
      onclose={nothing}
      onclearcontext={nothing}
      onconnect={nothing}
      tohost={nothing}
      capture={noPicture}
    />
  {/if}
</aside>

<style>
  .dock {
    z-index: 5;
    display: flex;
    min-height: 0;
    height: 276px;
    padding-top: var(--site-bar-top, 56px);
    overflow: hidden;
    background: var(--ui-panel);
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  }

  .dock :global(.overlay) {
    width: 100% !important;
    max-width: 100% !important;
  }

  .dock :global(.edge) {
    display: none;
  }

  .dock :global([data-testid='chat-footer']) {
    display: none;
  }

  .dock :global([data-testid='ai-thread']) {
    padding-top: 8px;
  }

  @media (min-width: 900px) {
    .dock {
      width: 340px;
      height: auto;
      padding-top: var(--site-bar-top, 56px);
      border-right: 1px solid rgba(255, 255, 255, 0.08);
      border-bottom: 0;
    }

    .dock :global([data-testid='chat-footer']) {
      display: flex;
    }
  }
</style>
