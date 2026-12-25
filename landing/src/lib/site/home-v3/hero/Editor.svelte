<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import GitBranch from '@lucide/svelte/icons/git-branch';
  import Monitor from '@lucide/svelte/icons/monitor';
  import Smartphone from '@lucide/svelte/icons/smartphone';
  import '../../../../../../inspect/src/webview/shell-tokens.css';
  import '../../../../../../inspect/src/webview/chat-layout.css';
  import '../../../../../../inspect/src/webview/desk-frame.css';
  import '../../../../../../inspect/src/webview/panels-chat.css';
  import ActionPill from '../../../../../../inspect/src/webview/ActionPill.svelte';
  import CanvasShell from '../../../../../../inspect/src/webview/CanvasShell.svelte';
  import ChatShell from '../../../../../../inspect/src/webview/ChatShell.svelte';
  import LogoMenu from '../../../../../../inspect/src/webview/LogoMenu.svelte';
  import PublishButton from '../../../../../../inspect/src/webview/PublishButton.svelte';
  import ShareMenu from '../../../../../../inspect/src/webview/ShareMenu.svelte';
  import SideRail from '../../../../../../inspect/src/webview/SideRail.svelte';
  import WorkTabs from '../../../../../../inspect/src/webview/WorkTabs.svelte';
  import { presence } from '../../../../../../inspect/src/webview/header-presence.svelte';
  import { selfAvatar } from '../../../../../../inspect/src/webview/avatars';
  import { ShareItem } from '../../../../../../inspect/src/webview/share-menu';
  import { NO_PUBLISH } from '../../../../../../inspect/src/webview/publish-button';
  import { ProjectKind, ProjectStatus } from '../../../../../../inspect/src/webview/project-menu';
  import { ColumnWidth, SideTab } from '../../../../../../inspect/src/webview/chat-layout';
  import { Piece, SHELL, Zone } from '../../../../../../inspect/src/webview/shell-plan';
  import { LogoPlace } from '../../../../../../inspect/src/webview/logo-menu';
  import { ZoomControls, fitView } from '../../../../../../inspect/src/webview/canvas-view';
  import { Freezing } from '../../../../../../inspect/src/webview/canvas-pool';
  import { SIZES, Size } from '../../../../../../inspect/src/webview/sizes';
  import { AccountState, Mode } from '../../../../../../inspect/src/messages';
  import ChatPane from './ChatPane.svelte';
  import { EDITOR_CLASS, EDITOR_CSS } from './editor-theme';
  import { FRAMES_WIDE, ISSUE, SITE_BEFORE, boundsOf, startBoundsOf, type DemoFrame } from './demo';
  import { Channel, type Frame } from './timeline';

  let { frame }: { frame: Frame } = $props();

  const ZOOM_GAIN = 0.9;
  const FIXED_AT = 0.5;
  const ISSUE_AT = 0.5;
  const NOOP = () => undefined;
  const CHAT_PX = 320;
  const PROJECT = 'landing';
  const TAB_ID = 'page:/';
  const TABS_OPEN = [{ id: TAB_ID, kind: SideTab.Page, arg: '/', title: 'home', pinned: false }];
  const RAIL_PROJECTS = [{ key: PROJECT, kind: ProjectKind.Open, name: PROJECT, status: ProjectStatus.Ready, working: false, waiting: 0, current: true, at: 0, icon: null }];

  presence.me = selfAvatar('you@feega.app');
  presence.peers = [
    { userId: 'sofia', name: 'Sofia Conti', role: 'editor' as const },
    { userId: 'marco', name: 'Marco Ferri', role: 'viewer' as const }
  ];
  presence.jump = NOOP;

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

  const labelOf = (f: DemoFrame): string => `${SIZES[f.size].label} ${f.width}×${f.height}`;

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

{#snippet logo(place: LogoPlace)}
  <LogoMenu {place} account={{ state: AccountState.SignedOut }} onaccount={NOOP} facts={null} values={null} onsetting={NOOP} commands={[]} oncommand={NOOP} onplugins={NOOP} onconnect={NOOP} onlink={NOOP} />
{/snippet}

{#snippet rail()}
  <SideRail projects={RAIL_PROJECTS} account="you@feega.app" team={null} onact={NOOP} onsignin={NOOP} onsignout={NOOP} oninvite={NOOP} {logo} />
{/snippet}

{#snippet column()}
  <ChatPane {frame} project={PROJECT} {branch} />
{/snippet}

{#snippet branch()}
  <button type="button" class="branch-chip"><GitBranch size={13} /><span>main</span></button>
{/snippet}

{#snippet share()}
  <ShareMenu items={[ShareItem.Share]} onpick={NOOP} />
{/snippet}

{#snippet publish()}
  <PublishButton publish={NO_PUBLISH} oninfo={NOOP} ondeploy={async () => undefined} onagent={NOOP} oncopy={NOOP} onopen={NOOP} plain />
{/snippet}

{#snippet tabs()}
  <WorkTabs pieces={SHELL.zones[Zone.Tabs]} {share} {publish} tabs={TABS_OPEN} active={TAB_ID} wide={false} entries={() => null} lists={() => null} onselect={NOOP} onclose={NOOP} onpin={NOOP} onduplicate={NOOP} onothers={NOOP} onreopen={NOOP} recent={[]} onrestore={NOOP} onmove={NOOP} onopen={NOOP} onlist={NOOP} splitId={null} cansplit={() => false} onsplit={NOOP} onwide={NOOP} onadd={NOOP} />
{/snippet}

{#snippet pill()}
  <ActionPill pieces={SHELL.zones[Zone.Pill]} canUndo={false} canRedo={false} groups={[]} language={null} onundo={NOOP} onredo={NOOP} onpreview={NOOP} oncomments={NOOP} mode={Mode.Navigate} onmode={NOOP} />
{/snippet}

{#snippet dialogs()}{/snippet}

{#snippet deviceRow(f: DemoFrame)}
  {@const Icon = f.size === Size.Phone ? Smartphone : Monitor}
  <span class="device-name"><Icon size="1.1em" strokeWidth={1.5} /><span>{SIZES[f.size].label}</span><em>{f.width}×{f.height}</em>{#if badgeOf(f)}<em>{badgeOf(f)}</em>{/if}</span>
{/snippet}

{#snippet page()}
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
      titleRow={deviceRow}
      srcOf={() => `${SITE_BEFORE}/index.html`}
      hitOf={(f) => ({ label: labelOf(f), title: labelOf(f), enabled: false })}
      onopen={NOOP}
      onclose={NOOP}
    >
      {#snippet card(f)}<b>{labelOf(f)}</b>{/snippet}
    </CanvasShell>
  </section>
{/snippet}

<div class="{EDITOR_CLASS} editor shell chat-layout rail-on" data-skin="chat" bind:this={root}>
  <ChatShell plan={SHELL} width={ColumnWidth.Wanted} dragged={CHAT_PX} resumed={CHAT_PX} widthKey={null} panel={false} panelPx={0} pageHidden={false} thumbing={false} split={false} floating={false} floatKey={PROJECT} onback={NOOP} pieces={{ [Piece.Projects]: rail, [Piece.Chat]: column }} {page} {tabs} {pill} {dialogs} />
</div>

<style>
  .editor {
    display: flex;
    width: 100%;
    height: 100%;
    overflow: hidden;
    pointer-events: none;
    user-select: none;
  }

  .view {
    position: relative;
    min-width: 0;
    min-height: 0;
    --canvas-bg: var(--cl-stage);
    --canvas-dot: var(--ui-canvas-dot);
  }

  .view :global(.canvas) {
    position: absolute;
    inset: 0;
  }

  .device-name {
    display: inline-flex;
    align-items: center;
    gap: 0.5em;
    min-width: 0;
  }

  .device-name em {
    flex: none;
    color: var(--ui-text-3);
    font-style: normal;
    opacity: 0.7;
  }

  .branch-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: var(--sh-stack);
    padding: 0 10px;
    border: 0;
    border-radius: 999px;
    background: var(--sh-card);
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--sh-t13);
  }
</style>
