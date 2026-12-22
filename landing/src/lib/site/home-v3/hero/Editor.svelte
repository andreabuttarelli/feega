<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import Play from '@lucide/svelte/icons/play';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import RotateCw from '@lucide/svelte/icons/rotate-cw';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import Mic from '@lucide/svelte/icons/mic';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import Redo2 from '@lucide/svelte/icons/redo-2';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import CanvasShell from '../../../../../../inspect/src/webview/CanvasShell.svelte';
  import ModeRail from '../../../../../../inspect/src/webview/ModeRail.svelte';
  import AgentRail from '../../../../../../inspect/src/webview/AgentRail.svelte';
  import ConnectorsButton from '../../../../../../inspect/src/webview/ConnectorsButton.svelte';
  import ServerPopover from '../../../../../../inspect/src/webview/ServerPopover.svelte';
  import BadgesToggle from '../../../../../../inspect/src/webview/BadgesToggle.svelte';
  import ChecksMenu from '../../../../../../inspect/src/webview/ChecksMenu.svelte';
  import PageAddress from '../../../../../../inspect/src/webview/PageAddress.svelte';
  import PageMenu from '../../../../../../inspect/src/webview/PageMenu.svelte';
  import ModeSwitch from '../../../../../../inspect/src/webview/ModeSwitch.svelte';
  import PeerAvatars from '../../../../../../inspect/src/webview/PeerAvatars.svelte';
  import ShareMenu from '../../../../../../inspect/src/webview/ShareMenu.svelte';
  import PublishButton from '../../../../../../inspect/src/webview/PublishButton.svelte';
  import SideToggle from '../../../../../../inspect/src/webview/SideToggle.svelte';
  import { selfAvatar } from '../../../../../../inspect/src/webview/avatars';
  import { ShareItem } from '../../../../../../inspect/src/webview/share-menu';
  import { NO_PUBLISH } from '../../../../../../inspect/src/webview/publish-button';
  import { Side } from '../../../../../../inspect/src/webview/side-toggle';
  import { SwitchMode } from '../../../../../../inspect/src/webview/editor-mode';
  import { BadgeVisibility } from '../../../../../../inspect/src/webview/problem-pins';
  import { PageStateChoice } from '../../../../../../inspect/src/webview/page-states';
  import { ZoomControls, fitView } from '../../../../../../inspect/src/webview/canvas-view';
  import { Freezing } from '../../../../../../inspect/src/webview/canvas-pool';
  import { SIZES } from '../../../../../../inspect/src/webview/sizes';
  import { Mode, ServerState } from '../../../../../../inspect/src/messages';
  import ChatPane from './ChatPane.svelte';
  import { EDITOR_CLASS, EDITOR_CSS } from './editor-theme';
  import { FRAMES_WIDE, ISSUE, SITE_BEFORE, boundsOf, startBoundsOf, type DemoFrame } from './demo';
  import { Channel, type Frame } from './timeline';

  let { frame }: { frame: Frame } = $props();

  const ZOOM_GAIN = 0.9;
  const FIXED_AT = 0.5;
  const ISSUE_AT = 0.5;
  const NOOP = () => undefined;
  const DEMO_AGENTS = {
    defs: [
      { slug: 'feega', name: 'Designer', role: 'designer', provider: 'agent', instructions: '' },
      { slug: 'ux-agent', name: 'UX', role: 'ux', provider: 'agent', instructions: '' },
      { slug: 'qa-agent', name: 'QA', role: 'qa', provider: 'agent', instructions: '' }
    ],
    chats: [],
    unread: {},
    needsReply: null,
    current: 'feega'
  };
  const DEMO_PEERS = [
    { userId: 'sofia', name: 'Sofia Conti', role: 'editor' as const },
    { userId: 'marco', name: 'Marco Ferri', role: 'viewer' as const }
  ];

  const bounds = boundsOf(FRAMES_WIDE);
  const startBounds = startBoundsOf(FRAMES_WIDE);

  let root: HTMLElement;
  let canvas = $state<HTMLElement>();
  let shell = $state<ReturnType<typeof CanvasShell<DemoFrame>>>();
  let cta = { x: 240, y: 560 };
  let wasZoomed = false;

  const fixed = $derived(frame[Channel.Fix] >= FIXED_AT);

  const badgeOf = (f: DemoFrame): string | null => {
    if (f.key !== 'desktop' || frame[Channel.Issue] < ISSUE_AT) {
      return null;
    }

    return frame[Channel.Fix] >= FIXED_AT ? 'fixed' : ISSUE;
  };

  const labelOf = (f: DemoFrame): string => `${SIZES[f.size].label} ${f.width}`;

  const pages = (): HTMLIFrameElement[] => [...root.querySelectorAll('iframe')];

  const paint = (): void => {
    for (const page of pages()) {
      page.contentDocument?.documentElement?.toggleAttribute('data-fixed', fixed);
    }
  };

  const measure = (): void => {
    const rect = pages()[0]?.contentDocument?.querySelector('.cta')?.getBoundingClientRect();
    if (rect) {
      cta = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }
  };

  $effect(() => {
    fixed;
    paint();
  });

  $effect(() => {
    const zoom = frame[Channel.Zoom];
    if (!shell || !canvas) {
      return;
    }

    if (zoom < 0.002) {
      wasZoomed && untrack(() => shell?.fitStart());
      wasZoomed = false;
      return;
    }

    wasZoomed = true;
    const viewport = { w: canvas.clientWidth, h: canvas.clientHeight };
    const fit = fitView(startBounds, viewport);
    const centre = { x: startBounds.width / 2, y: startBounds.height / 2 };
    const aim = { x: centre.x + (cta.x - centre.x) * zoom, y: centre.y + (cta.y - centre.y) * zoom };
    untrack(() => shell?.track(aim, fit.scale * (1 + ZOOM_GAIN * zoom)));
  });

  onMount(() => {
    const loaded = () => (measure(), paint());
    root.addEventListener('load', loaded, true);

    return () => root.removeEventListener('load', loaded, true);
  });
</script>

<svelte:head>{@html `<style>${EDITOR_CSS}</style>`}</svelte:head>

<div class="{EDITOR_CLASS} editor" bind:this={root}>
  <ModeRail mode={SwitchMode.Design} onmode={NOOP}>
    {#snippet agents()}
      <AgentRail {...DEMO_AGENTS} onpick={NOOP} onedit={NOOP} onchat={NOOP} onpin={NOOP} onnew={NOOP} onall={NOOP} />
    {/snippet}
    {#snippet top()}<img src="/site/favicon.svg" alt="" width="22" height="22" />{/snippet}
    <ConnectorsButton />
  </ModeRail>

  <main class="shell">
    <header class="toolbar">
      <div class="tb-left">
        <SideToggle side={Side.Left} on={true} title="Layers" label="Toggle sidebar" testid="left-toggle" onclick={NOOP} />
      </div>
      <div class="tb-center">
        <div class="nav">
          <button type="button" class="icon" title="Back" aria-label="Back" disabled><ArrowLeft size={15} /></button>
          <button type="button" class="icon" title="Forward" aria-label="Forward" disabled><ArrowRight size={15} /></button>
          <button type="button" class="icon" title="Reload" aria-label="Reload"><RotateCw size={14} /></button>
        </div>
        <form class="address" onsubmit={(e) => e.preventDefault()}>
          <ServerPopover state={ServerState.Running} reason="" info={null} onaction={NOOP} onopen={NOOP} />
          <BadgesToggle visibility={BadgeVisibility.Shown} ontoggle={NOOP} />
          <ChecksMenu findings={[]} onshow={NOOP}>{#snippet seo()}{/snippet}</ChecksMenu>
          <PageAddress bar={null} address="/" path="/" onopen={NOOP} onadd={NOOP} />
          <PageMenu pageState={PageStateChoice.Default} proposals={[]} variantView={null} onstate={NOOP} onreview={NOOP} onproposalopen={NOOP} onproposalaccept={NOOP} onproposaldiscard={NOOP} onvariantuse={NOOP} onvariantnew={NOOP} onvariantapply={NOOP} onvariantdiscard={NOOP} onvariantshare={NOOP} onvariantsave={NOOP} />
          <button type="button" class="open-external" title="Open in a browser" aria-label="Open in a browser"><ExternalLink size={13} /></button>
        </form>
      </div>
      <div class="tb-right">
        <PeerAvatars peers={DEMO_PEERS} me={selfAvatar('you@feega.app')} onjump={NOOP} />
        <button type="button" class="tb-play" title="Play the page (P)" aria-label="Play"><Play size={14} /></button>
        <ShareMenu items={[ShareItem.Share]} onpick={NOOP} />
        <PublishButton publish={NO_PUBLISH} oninfo={NOOP} ondeploy={async () => undefined} onagent={NOOP} oncopy={NOOP} onopen={NOOP} />
        <SideToggle side={Side.Right} on={false} title="Sidebar" testid="bar-toggle" onclick={NOOP} />
      </div>
    </header>

    <div class="body">
      <aside class="chat"><ChatPane {frame} /></aside>

      <section class="view" bind:this={canvas}>
        <CanvasShell
          bind:this={shell}
          frames={FRAMES_WIDE}
          {bounds}
          {startBounds}
          label="Design"
          testid="hero-canvas"
          zoomControls={ZoomControls.Hidden}
          freezing={Freezing.Never}
          frameLabel={labelOf}
          frameBadge={badgeOf}
          srcOf={() => `${SITE_BEFORE}/index.html`}
          hitOf={(f) => ({ label: labelOf(f), title: labelOf(f), enabled: false })}
          onopen={NOOP}
          onclose={NOOP}
        >
          {#snippet card(f)}<b>{labelOf(f)}</b>{/snippet}
        </CanvasShell>

        <footer class="strip">
          <span class="talk"><button type="button" class="wide" aria-label="Talk to the Designer"><Mic size={13} /><span>Talk</span></button></span>
          <button type="button" class="wide" title="Ask your agent"><Sparkles size={13} /><span>Ask</span></button>
          <span class="sep" aria-hidden="true"></span>
          <ModeSwitch mode={Mode.Design} onmode={NOOP} />
          <span class="sep" aria-hidden="true"></span>
          <button type="button" class="icon" title="Undo" disabled><Undo2 size={13} /></button>
          <button type="button" class="icon" title="Redo" disabled><Redo2 size={13} /></button>
          <button type="button" class="more-toggle" title="More" aria-label="More"><Ellipsis size={13} /></button>
        </footer>
      </section>
    </div>
  </main>
</div>

<style>
  .editor {
    display: flex;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: var(--vscode-editor-background);
    color: var(--ui-text);
    font-family: var(--vscode-font-family);
    font-size: var(--ui-text-md);
  }

  .shell {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    --top-row: 52px;
  }

  .body {
    display: flex;
    flex: 1;
    min-height: 0;
  }

  .chat {
    flex: none;
    width: 300px;
    border-right: 1px solid var(--ui-divider);
    background: var(--ui-panel);
  }

  .view {
    position: relative;
    flex: 1;
    min-width: 0;
    --canvas-bg: var(--ui-canvas-bg);
    --canvas-dot: var(--ui-canvas-dot);
  }

  .view :global(.canvas) {
    position: absolute;
    inset: 0;
  }

  .toolbar {
    --toolbar-center-max: 600px;
    --topbar-control-h: 28px;
    --topbar-seg-pad: 2px;
    display: flex;
    align-items: center;
    gap: 4px;
    height: var(--top-row);
    box-sizing: border-box;
    padding: 0 var(--ui-space-2);
    border-bottom: 1px solid var(--ui-divider);
    background: var(--ui-panel);
  }

  .tb-left,
  .tb-center,
  .tb-right {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .tb-left {
    flex: 1 1 0;
  }

  .tb-center {
    flex: 0 1 var(--toolbar-center-max);
    min-width: auto;
  }

  .tb-right {
    flex: 1 1 0;
    min-width: max-content;
    justify-content: flex-end;
  }

  .tb-play {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: var(--topbar-control-h);
    height: var(--topbar-control-h);
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
  }

  .nav {
    display: flex;
    flex: none;
  }

  .nav .icon {
    width: 24px;
  }

  .icon,
  :global(.side-toggle) {
    display: grid;
    place-items: center;
    width: var(--topbar-control-h);
    height: var(--topbar-control-h);
    flex: none;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  :global(.side-toggle.on) {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .icon:disabled {
    opacity: 0.35;
    cursor: default;
  }

  .address {
    display: flex;
    flex: 1 1 360px;
    align-items: center;
    gap: 4px;
    min-width: 96px;
    height: var(--topbar-control-h);
    padding: 0 var(--ui-space-2);
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
  }

  .address .open-external {
    display: grid;
    margin-left: auto;
    flex: none;
    place-items: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    color: var(--ui-text-3);
    cursor: pointer;
  }

  .tb-right :global(.review-trigger) {
    height: var(--topbar-control-h);
    flex: none;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-accent);
    color: #fff;
    font: inherit;
    font-size: 12px;
    font-weight: 500;
  }

  .strip {
    --strip-icon: 28px;
    --mode-segment: 28px;
    --mode-height: 28px;
    position: absolute;
    bottom: var(--ui-space-3);
    left: 50%;
    z-index: 25;
    display: flex;
    align-items: center;
    gap: 6px;
    box-sizing: border-box;
    width: max-content;
    max-width: calc(100% - 2 * var(--ui-space-3));
    padding: 4px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-full);
    background: var(--ui-panel);
    box-shadow: 0 12px 32px rgb(0 0 0 / 0.28);
    transform: translateX(-50%);
  }

  .sep {
    flex: none;
    width: 1px;
    height: 18px;
    margin: 0 2px;
    background: var(--ui-divider);
  }

  .talk {
    display: inline-flex;
  }

  .talk .wide {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 0;
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .strip .talk .wide {
    height: 28px;
    padding: 0 14px 0 12px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font-weight: 500;
  }

  .strip > :global(*) {
    flex: none;
  }

  .strip :global(.track button span) {
    display: none;
  }

  .strip :global(.track) {
    padding: 0;
    gap: 2px;
    background: none;
  }

  .strip :global(.track .thumb) {
    display: none;
  }

  .strip :global(.track button) {
    border-radius: var(--ui-radius-sm);
  }

  .strip :global(.track button.on) {
    color: var(--ui-text);
  }

  .strip > .wide {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .strip .icon,
  .strip .more-toggle {
    width: var(--strip-icon);
    height: var(--strip-icon);
  }

  .strip .more-toggle {
    display: grid;
    place-items: center;
    flex: none;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }
</style>
