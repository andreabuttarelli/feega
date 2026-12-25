<script lang="ts">
  import { onMount } from 'svelte';
  import { BitsConfig } from 'bits-ui';
  import AppShell from './AppShell.svelte';
  import BranchChip from './BranchChip.svelte';
  import { PROJECT } from './project';
  import ChatColumn from '../../../../../../inspect/src/webview/ChatColumn.svelte';
  import SharePopover from '../../../../../../inspect/src/webview/SharePopover.svelte';
  import AgentCursors from '../../../../../../inspect/src/webview/AgentCursors.svelte';
  import type { AgentCursorView } from '../../../../../../inspect/src/webview/agent-place';
  import { ai, chatState } from '../../../../../../inspect/src/webview/ai-state.svelte';
  import { AccountState, AiState, ShareState, ToView } from '../../../../../../inspect/src/messages';
  import { ItemKind } from '../../../../../../inspect/src/host/ai/transcript';

  const NOOP = () => undefined;
  const NEVER = async () => undefined;
  const CHAT_PX = 280;
  const TICK_MS = 1700;
  const SHARE_URL = 'https://relay.feega.app/s/k9x2m8';
  const DESIGNER = { slug: 'feega', name: 'Designer', role: 'designer', provider: 'agent', instructions: '' };

  const SHARE = {
    kind: ToView.Share as const,
    state: ShareState.Live,
    available: true,
    name: PROJECT,
    visibility: 'link' as const,
    orgSharing: true,
    linkSharing: true,
    teamUrl: '',
    upgradeUrl: '',
    url: SHARE_URL,
    visitors: [
      { userId: 'sara', name: 'Sara Rossi', avatar: null, role: 'editor' as const },
      { userId: 'luca', name: 'Luca Bianchi', avatar: null, role: 'viewer' as const }
    ],
    notice: false
  };

  const DESIGNER_ROUTE = [
    { x: 34, y: 52 },
    { x: 146, y: 118 },
    { x: 82, y: 80 }
  ];

  const QA_ROUTE = [
    { x: 196, y: 102 },
    { x: 162, y: 40 },
    { x: 204, y: 138 }
  ];

  const cursorsAt = (step: number): AgentCursorView[] => [
    { id: 'designer', name: 'designer', seed: 'feega', provider: '', color: '#2f6bff', label: 'editing Hero', at: Date.now(), point: DESIGNER_ROUTE[step % DESIGNER_ROUTE.length] },
    { id: 'qa', name: 'qa agent', seed: 'qa-agent', provider: '', color: '#ff5100', label: '', at: Date.now(), point: QA_ROUTE[step % QA_ROUTE.length] }
  ];

  let cursors = $state.raw<AgentCursorView[]>(cursorsAt(0));
  let clock = $state(Date.now());
  let box = $state<HTMLElement>();
  let anchor = $state<HTMLElement | null>(null);
  let popover = $state<ReturnType<typeof SharePopover>>();

  const show = () => setTimeout(() => popover?.reveal());

  onMount(() => {
    show();

    let step = 0;
    const timer = setInterval(() => {
      step += 1;
      clock = Date.now();
      cursors = cursorsAt(step);
    }, TICK_MS);

    return () => clearInterval(timer);
  });

  const store = chatState();

  ai.listed = true;
  store.state = AiState.Ready;
  store.items = [
    { kind: ItemKind.User, text: 'tighten the hero before Sara and Luca join', context: null },
    { kind: ItemKind.Agent, text: 'Done. The link is live and they can edit with you.' }
  ];
</script>

<svelte:window onclick={show} />

{#snippet branch()}
  <BranchChip />
{/snippet}

{#snippet column()}
  <ChatColumn def={DESIGNER} {store} project={PROJECT} {branch} folders={[]} context={null} tohost={NOOP} capture={async () => null} />
{/snippet}

{#snippet page()}
  <div class="canvas">
    <div class="site-frame" aria-hidden="true">
      <div class="sf-nav">
        <i class="sf-mark"></i>
        <b>Vela</b>
        <span>Docs</span>
        <span>Pricing</span>
      </div>
      <div class="sf-body">
        <span class="sf-pill">v2.4 · Edge runtime</span>
        <h4>Deploy web apps in two seconds.</h4>
        <p>Instant previews and live team editing straight on your repo.</p>
        <div class="sf-btns">
          <span class="sf-cta">Deploy now →</span>
          <span class="sf-ghost">Read docs</span>
        </div>
        <div class="sf-grid">
          <div><b>14ms</b><span>p95 edge</span></div>
          <div><b>38</b><span>regions</span></div>
        </div>
      </div>
    </div>

    <AgentCursors {cursors} {clock} />
  </div>
{/snippet}

<div class="team" bind:this={box} inert>
  <span class="anchor" bind:this={anchor}></span>

  <AppShell {column} {page} tab="home" chatPx={CHAT_PX} />

  {#if box}
    <BitsConfig defaultPortalTo={box.querySelector<HTMLElement>('.skin') ?? box}>
      <SharePopover bind:this={popover} {anchor} share={SHARE} account={AccountState.SignedIn} cloud={false} previewLocked={false} preview={null} onshow={NOOP} onstart={NEVER} onstop={NEVER} onkick={NOOP} onrole={NOOP} onsignin={NOOP} onopen={NOOP} onpreview={NOOP} onrevoke={NOOP} />
    </BitsConfig>
  {/if}
</div>

<style>
  .team {
    width: 100%;
    height: 100%;
    transform: translateZ(0);
  }

  .anchor {
    position: absolute;
    right: 356px;
    bottom: 16px;
  }

  .canvas {
    position: relative;
    min-width: 0;
    min-height: 0;
    padding: 24px;
  }

  .site-frame {
    zoom: 1.6;
  }

  .sf-nav {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    border-bottom: 1px solid rgba(20, 20, 20, 0.08);
    font-size: 9px;
    color: rgba(20, 20, 20, 0.55);
  }

  .sf-mark {
    width: 9px;
    height: 9px;
    border-radius: 3px;
    background: #141414;
  }

  .sf-nav b {
    font-size: 10px;
    color: #141414;
    margin-right: auto;
  }

  .sf-body {
    display: grid;
    gap: 7px;
    padding: 12px;
  }

  .sf-pill {
    width: max-content;
    padding: 2px 7px;
    border-radius: 999px;
    background: #eceae2;
    font-size: 8px;
    color: #4b4740;
  }

  .sf-body h4 {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    letter-spacing: -0.03em;
    line-height: 1.12;
  }

  .sf-body p {
    margin: 0;
    font-size: 9.5px;
    line-height: 1.38;
    color: rgba(20, 20, 20, 0.62);
  }

  .sf-btns {
    display: flex;
    gap: 6px;
    margin-top: 2px;
  }

  .sf-cta {
    padding: 5px 10px;
    border-radius: 999px;
    background: #ff5100;
    color: #fff;
    font-size: 9px;
    font-weight: 600;
  }

  .sf-ghost {
    padding: 5px 9px;
    border: 1px solid rgba(20, 20, 20, 0.15);
    border-radius: 999px;
    font-size: 9px;
    color: #141414;
  }

  .sf-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
    margin-top: 6px;
  }

  .sf-grid div {
    padding: 7px 8px;
    border-radius: 7px;
    background: #181818;
    color: #fff;
  }

  .sf-grid b {
    display: block;
    font-size: 11px;
  }

  .sf-grid span {
    font-size: 8px;
    color: rgba(255, 255, 255, 0.55);
  }

  .site-frame {
    min-height: 236px;
    overflow: hidden;
    border-radius: 9px 9px 0 0;
    background: #faf9f5;
    color: #141414;
    box-shadow: 0 16px 40px rgba(0, 0, 0, 0.45);
    font-family: var(--sx-font);
  }
</style>
