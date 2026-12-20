<script lang="ts">
  import { onMount, type Component } from 'svelte';
  import Mic from '@lucide/svelte/icons/mic';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import Redo2 from '@lucide/svelte/icons/redo-2';
  import RotateCw from '@lucide/svelte/icons/rotate-cw';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import Play from '@lucide/svelte/icons/play';
  import GitBranch from '@lucide/svelte/icons/git-branch';
  import Globe from '@lucide/svelte/icons/globe';
  import Zap from '@lucide/svelte/icons/zap';
  import ServerPopover from '../../../../../inspect/src/webview/ServerPopover.svelte';
  import BadgesToggle from '../../../../../inspect/src/webview/BadgesToggle.svelte';
  import PageAddress from '../../../../../inspect/src/webview/PageAddress.svelte';
  import PeerAvatars from '../../../../../inspect/src/webview/PeerAvatars.svelte';
  import ShareMenu from '../../../../../inspect/src/webview/ShareMenu.svelte';
  import PublishButton from '../../../../../inspect/src/webview/PublishButton.svelte';
  import SideToggle from '../../../../../inspect/src/webview/SideToggle.svelte';
  import ModeSwitch from '../../../../../inspect/src/webview/ModeSwitch.svelte';
  import { selfAvatar } from '../../../../../inspect/src/webview/avatars';
  import { ShareItem } from '../../../../../inspect/src/webview/share-menu';
  import { NO_PUBLISH } from '../../../../../inspect/src/webview/publish-button';
  import { Side } from '../../../../../inspect/src/webview/side-toggle';
  import { BadgeVisibility } from '../../../../../inspect/src/webview/problem-pins';
  import { Mode, ServerState, type Palette, type Pick } from '../../../../../inspect/src/messages';
  import { ElementTab } from '../../../../../inspect/src/webview/tabs';
  import type { Row } from '../../../../../inspect/src/webview/controls';
  import { EDITOR_CLASS, EDITOR_CSS } from './hero/editor-theme';
  import Backdrop from './Backdrop.svelte';
  import { Scene } from '../home/dither';

  const NOOP = () => undefined;

  const PEERS = [
    { userId: 'sofia', name: 'Sofia Conti', role: 'editor' as const },
    { userId: 'marco', name: 'Marco Ferri', role: 'viewer' as const }
  ];

  const INITIAL_STYLES: Record<string, string> = {
    display: 'inline-flex',
    'flex-direction': 'row',
    'align-items': 'center',
    'justify-content': 'center',
    gap: '8px',
    width: '164px',
    height: '40px',
    'padding-top': '10px',
    'padding-right': '18px',
    'padding-bottom': '10px',
    'padding-left': '18px',
    'margin-top': '0px',
    'margin-right': '0px',
    'margin-bottom': '0px',
    'margin-left': '0px',
    'font-family': 'BDO Grotesk, sans-serif',
    'font-size': '13px',
    'font-weight': '600',
    'line-height': '16px',
    'letter-spacing': '-0.02em',
    'text-align': 'center',
    color: 'rgb(255, 255, 255)',
    'background-color': 'rgb(47, 107, 255)',
    'border-top-left-radius': '999px',
    'border-top-right-radius': '999px',
    'border-bottom-right-radius': '999px',
    'border-bottom-left-radius': '999px',
    'border-top-width': '0px',
    'border-right-width': '0px',
    'border-bottom-width': '0px',
    'border-left-width': '0px',
    opacity: '1'
  };

  const PALETTE: Palette = {
    document: ['#2f6bff', '#ff5100', '#111214', '#fafaf8', '#ffffff'],
    tokens: [
      { name: '--accent', value: '#2f6bff' },
      { name: '--brand', value: '#ff5100' },
      { name: '--ink', value: '#111214' }
    ],
    fonts: ['BDO Grotesk', 'Inter', 'Fragment Mono'],
    missing: []
  };

  const BREAKPOINT_ITEMS = [
    { id: 'auto', label: 'auto · 1440px' },
    { id: 'md', label: 'tablet · 768px' },
    { id: 'sm', label: 'phone · 390px' }
  ];

  let mounted = $state(false);
  let styles = $state<Record<string, string>>({ ...INITIAL_STYLES });
  let RealProps = $state.raw<Component<any> | null>(null);
  let RealTabs = $state.raw<Component<any> | null>(null);
  let RealCrumbs = $state.raw<Component<any> | null>(null);
  let RealBp = $state.raw<Component<any> | null>(null);

  const pick = $derived<Pick>({
    source: { file: 'src/lib/Hero.svelte', line: 28, col: 6 },
    component: { file: 'src/lib/Hero.svelte', line: 1, col: 1 },
    tag: 'button',
    rect: { x: 420, y: 310, width: 164, height: 40 },
    styles,
    classes: 'cta primary',
    rem: 16,
    viewport: 1440,
    ownText: true,
    inlineText: true,
    elements: 1,
    name: 'button.cta',
    parentWidth: 720,
    instances: 2,
    instanceIndex: 0,
    usage: { index: 0, count: 2 },
    classCount: 2,
    ancestors: [
      { source: { file: 'src/routes/+page.svelte', line: 4, col: 2 }, name: 'main' },
      { source: { file: 'src/lib/Hero.svelte', line: 10, col: 2 }, name: 'Hero' }
    ],
    inner: 'Deploy now →',
    rendered: 'Deploy now →'
  });

  const applyRow = (row: Row, value: string): void => {
    const key = row.reads?.[0];
    if (!key || !value) {
      return;
    }

    styles = { ...styles, [key]: value };
  };

  const buttonStyle = $derived(
    [
      `background:${styles['background-color']}`,
      `color:${styles['color']}`,
      `border-radius:${styles['border-top-left-radius']}`,
      `font-size:${styles['font-size']}`,
      `font-weight:${styles['font-weight']}`,
      `padding:${styles['padding-top']} ${styles['padding-right']} ${styles['padding-bottom']} ${styles['padding-left']}`
    ].join(';')
  );

  onMount(async () => {
    mounted = true;
    const [propsMod, tabsMod, crumbsMod, bpMod] = await Promise.all([
      import('../../../../../inspect/src/webview/Properties.svelte'),
      import('../../../../../inspect/src/webview/ElementTabs.svelte'),
      import('../../../../../inspect/src/webview/Breadcrumb.svelte'),
      import('../../../../../inspect/src/webview/BreakpointBar.svelte')
    ]);
    RealProps = propsMod.default;
    RealTabs = tabsMod.default;
    RealCrumbs = crumbsMod.default;
    RealBp = bpMod.default;
  });
</script>

<svelte:head>{@html `<style data-feega-editor-css>${EDITOR_CSS}</style>`}</svelte:head>

<article class="box" aria-label="Manual visual editing in Feega">
  <div class="pixel-bg" aria-hidden="true"><Backdrop scene={Scene.Dusk} /></div>

  <div class="{EDITOR_CLASS} editor">
    <header class="toolbar" inert aria-hidden="true">
      {#if mounted}
        <div class="tb-left">
          <div class="nav-btns">
            <button type="button" class="tb-ico" disabled aria-label="Back"><ArrowLeft size={13} /></button>
            <button type="button" class="tb-ico" disabled aria-label="Forward"><ArrowRight size={13} /></button>
            <button type="button" class="tb-ico" aria-label="Reload"><RotateCw size={12} /></button>
          </div>
          <div class="address">
            <ServerPopover state={ServerState.Running} reason="" info={null} onaction={NOOP} onopen={NOOP} />
            <BadgesToggle visibility={BadgeVisibility.Shown} ontoggle={NOOP} />
            <PageAddress bar={null} address="/deploy" path="/deploy" onopen={NOOP} onadd={NOOP} />
            <button type="button" class="open-ext" aria-label="Open in browser"><ExternalLink size={11} /></button>
          </div>
        </div>

        <div class="tb-right">
          <span class="peers-wrap"><PeerAvatars peers={PEERS} me={selfAvatar('you@vela.sh')} onjump={NOOP} /></span>
          <button type="button" class="tb-play" aria-label="Play"><Play size={12} /></button>
          <span class="share-wrap"><ShareMenu items={[ShareItem.Share]} onpick={NOOP} /></span>
          <PublishButton publish={NO_PUBLISH} oninfo={NOOP} ondeploy={async () => undefined} onagent={NOOP} oncopy={NOOP} onopen={NOOP} />
          <SideToggle side={Side.Right} on={true} title="Sidebar" testid="manual-bar-toggle" onclick={NOOP} />
        </div>
      {/if}
    </header>

    <div class="workspace">
      <div class="canvas">
        <div class="artboard">
          <div class="art-meta" aria-hidden="true">
            <span class="art-label">Desktop 1440</span>
            <span class="art-dim">1440 × 2480</span>
          </div>

          <div class="vela">
            <div class="v-nav" aria-hidden="true">
              <span class="v-brand">
                <i class="v-mark"></i>
                Vela
              </span>
              <span class="v-links">
                <span>Platform</span>
                <span>Edge</span>
                <span>Pricing</span>
                <span>Docs</span>
              </span>
              <span class="v-login">Sign in</span>
            </div>

            <div class="v-body">
              <span class="v-pill">
                <i class="v-dot"></i>
                99.99% uptime · 38 edge regions
              </span>

              <h4>Deploy edge apps in under two seconds.</h4>
              <p class="v-lead">Zero-config previews, instant rollbacks, and live edge telemetry wired straight to Git.</p>

              <div class="cta-row">
                <div class="selected">
                  <span class="tag">button.cta <em>164×40</em></span>
                  <span class="cta-btn" style={buttonStyle}>Deploy now →</span>
                  <i class="h tl"></i><i class="h tr"></i><i class="h bl"></i><i class="h br"></i>
                </div>
                <span class="gap-guide" aria-hidden="true"><em>12</em></span>
                <span class="ghost-btn">Read docs</span>
              </div>

              <div class="deploy-card" aria-hidden="true">
                <div class="dc-top">
                  <span class="dc-repo"><GitBranch size={11} /><b>vela-web</b> <em>main · 4e8f2a1</em></span>
                  <span class="dc-live"><i class="dc-dot"></i>Ready · 1.8s</span>
                </div>
                <div class="dc-grid">
                  <div class="dc-stat">
                    <span><Zap size={10} />p95 Latency</span>
                    <strong>14ms</strong>
                  </div>
                  <div class="dc-stat">
                    <span>Throughput</span>
                    <strong>42.8k/s</strong>
                  </div>
                  <div class="dc-stat">
                    <span><Globe size={10} />Edge</span>
                    <strong>fra1 · iad1</strong>
                  </div>
                </div>
              </div>

              <div class="v-features" aria-hidden="true">
                <div class="vf-card">
                  <b>Instant rollbacks</b>
                  <span>Pin any prior SHA in 40ms across every region.</span>
                </div>
                <div class="vf-card">
                  <b>Preview URLs</b>
                  <span>Every branch boots an isolated edge environment.</span>
                </div>
              </div>

              <div class="v-band" aria-hidden="true">
                <div>
                  <strong>Simple usage pricing</strong>
                  <span>Start free on Hobby, scale to Pro at $20 / seat.</span>
                </div>
                <span class="v-band-pill">View plans</span>
              </div>
            </div>
          </div>
        </div>

        <footer class="strip" inert aria-hidden="true">
          <span class="pill accent"><Mic size={11} />Talk</span>
          <span class="pill"><Sparkles size={11} />Ask</span>
          <span class="sep"></span>
          {#if mounted}
            <ModeSwitch mode={Mode.Design} onmode={NOOP} />
          {/if}
          <span class="sep"></span>
          <span class="ico"><Undo2 size={11} /></span>
          <span class="ico"><Redo2 size={11} /></span>
          <span class="ico"><Ellipsis size={11} /></span>
        </footer>
      </div>

      <aside class="sidebar" aria-label="Feega manual design properties sidebar">
        {#if RealTabs}
          <RealTabs value={ElementTab.Style} issues={0} changes={2} onPage={true} onpick={NOOP} />
        {/if}

        <div class="what">
          {#if RealCrumbs}
            <RealCrumbs {pick} onselect={NOOP} />
          {/if}
          <span class="where">in Hero.svelte · <u>Hero.svelte:28</u> · Copy for agent</span>
        </div>

        {#if RealBp}
          <RealBp badge="editing: auto · 1440px" items={BREAKPOINT_ITEMS} choice="auto" onchoose={NOOP} />
        {/if}

        <div class="scope" aria-hidden="true">
          <span class="on">This element</span>
          <span>All .cta (2)</span>
        </div>

        <div class="props-scroll">
          {#if RealProps}
            <RealProps
              {pick}
              palette={PALETTE}
              device="Desktop"
              onpreview={applyRow}
              onchange={applyRow}
              onsavevar={NOOP}
              onhint={NOOP}
              onfont={NOOP}
              onfontreplace={NOOP}
              onfontload={NOOP}
              onnotice={NOOP}
            />
          {/if}
        </div>
      </aside>
    </div>
  </div>
</article>

<style>
  .box {
    position: relative;
    box-sizing: border-box;
    display: grid;
    grid-template-rows: minmax(0, 1fr);
    min-height: 0;
    height: 100%;
    padding: 18px;
    overflow: hidden;
    border-radius: 16px;
    background: #0b0b0b;
    font-family: var(--sx-font);
  }

  .pixel-bg {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  .editor {
    --topbar-control-h: 26px;
    --topbar-seg-pad: 2px;
    position: relative;
    z-index: 1;
    display: grid;
    grid-template-rows: 42px minmax(0, 1fr);
    height: 540px;
    overflow: hidden;
    border-radius: 12px;
    background: var(--vscode-editor-background);
    color: var(--ui-text);
    font-family: var(--vscode-font-family);
    font-size: var(--ui-text-md);
    box-shadow: 0 28px 72px rgba(0, 0, 0, 0.65);
  }

  .toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    padding: 0 8px;
    border-bottom: 1px solid var(--ui-divider);
    background: var(--ui-panel);
  }

  .tb-left,
  .tb-right {
    display: flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
  }

  .tb-left {
    flex: 1 1 0;
  }

  .tb-right {
    flex: none;
  }

  .nav-btns {
    display: none;
    align-items: center;
  }

  .tb-ico,
  .toolbar :global(.side-toggle) {
    display: grid;
    place-items: center;
    width: 24px;
    height: var(--topbar-control-h);
    flex: none;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
  }

  .toolbar :global(.side-toggle.on) {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .tb-ico:disabled {
    opacity: 0.35;
  }

  .address {
    display: flex;
    flex: 1 1 140px;
    align-items: center;
    gap: 4px;
    min-width: 96px;
    max-width: 240px;
    height: var(--topbar-control-h);
    padding: 0 7px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
  }

  .open-ext {
    display: grid;
    place-items: center;
    margin-left: auto;
    width: 20px;
    height: 20px;
    border: 0;
    background: none;
    color: var(--ui-text-3);
  }

  .tb-play {
    display: none;
    align-items: center;
    justify-content: center;
    width: var(--topbar-control-h);
    height: var(--topbar-control-h);
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .peers-wrap,
  .share-wrap {
    display: none;
  }

  .tb-right :global(.review-trigger) {
    height: var(--topbar-control-h);
    flex: none;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-accent);
    color: #fff;
    font: inherit;
    font-size: 12px;
    font-weight: 500;
  }

  .workspace {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: 248px minmax(0, 1fr);
    min-height: 0;
    overflow: hidden;
  }

  .canvas {
    position: relative;
    display: flex;
    align-items: flex-start;
    justify-content: flex-end;
    padding: 16px 14px 0 14px;
    overflow: hidden;
    background-color: var(--ui-canvas-bg, #1c1c1c);
    background-image: radial-gradient(var(--ui-canvas-dot, rgba(255, 255, 255, 0.14)) 1px, transparent 1px);
    background-size: 18px 18px;
  }

  .artboard {
    display: grid;
    gap: 6px;
    width: 100%;
    max-width: 420px;
  }

  .art-meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 2px;
    font-size: 9.5px;
    color: rgba(255, 255, 255, 0.48);
  }

  .art-label {
    color: rgba(255, 255, 255, 0.74);
  }

  .vela {
    min-height: 540px;
    overflow: hidden;
    border-radius: 12px 12px 0 0;
    background: #fafaf8;
    color: #111214;
    font-family: var(--sx-font);
    box-shadow: 0 26px 64px rgba(0, 0, 0, 0.54);
  }

  .v-nav {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 11px 16px;
    border-bottom: 1px solid rgba(17, 18, 20, 0.08);
    font-size: 10.5px;
    color: rgba(17, 18, 20, 0.6);
  }

  .v-brand {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    font-weight: 700;
    letter-spacing: -0.03em;
    color: #111214;
  }

  .v-mark {
    width: 14px;
    height: 14px;
    border-radius: 4px;
    background: linear-gradient(135deg, #111214 0%, #2f6bff 100%);
  }

  .v-links {
    display: flex;
    gap: 12px;
  }

  .v-login {
    padding: 3px 9px;
    border-radius: 999px;
    background: rgba(17, 18, 20, 0.06);
    color: #111214;
    font-weight: 500;
  }

  .v-body {
    display: grid;
    justify-items: start;
    gap: 10px;
    padding: 16px 16px 18px;
  }

  .v-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 9px;
    border: 1px solid rgba(17, 18, 20, 0.09);
    border-radius: 999px;
    background: #fff;
    font-size: 9px;
    color: #4f545e;
  }

  .v-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #16a34a;
  }

  .vela h4 {
    margin: 0;
    font-size: 25px;
    font-weight: 600;
    letter-spacing: -0.045em;
    line-height: 1.02;
    color: #111214;
  }

  .v-lead {
    margin: 0;
    max-width: 38ch;
    font-size: 11.5px;
    line-height: 1.42;
    color: rgba(17, 18, 20, 0.62);
  }

  .cta-row {
    display: flex;
    align-items: center;
    margin-top: 14px;
  }

  .selected {
    position: relative;
    display: inline-flex;
    outline: 1.5px solid #2f6bff;
    outline-offset: 3px;
    border-radius: 4px;
  }

  .tag {
    position: absolute;
    bottom: calc(100% + 7px);
    left: -3px;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 2px 7px;
    border-radius: 5px;
    background: #2f6bff;
    color: #fff;
    font-size: 9.5px;
    white-space: nowrap;
  }

  .tag em {
    font-style: normal;
    opacity: 0.78;
  }

  .cta-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    line-height: 1;
    white-space: nowrap;
    transition: all 0.2s ease;
  }

  .gap-guide {
    position: relative;
    display: grid;
    place-items: center;
    width: 14px;
    height: 36px;
    margin: 0 2px;
    background: rgba(255, 81, 0, 0.14);
    border-inline: 1px dashed rgba(255, 81, 0, 0.65);
  }

  .gap-guide em {
    padding: 1px 3px;
    border-radius: 3px;
    background: #ff5100;
    color: #fff;
    font-style: normal;
    font-size: 8px;
  }

  .ghost-btn {
    display: inline-flex;
    align-items: center;
    height: 38px;
    padding: 0 13px;
    border: 1px solid rgba(17, 18, 20, 0.14);
    border-radius: 999px;
    background: #fff;
    font-size: 12px;
    font-weight: 500;
    color: rgba(17, 18, 20, 0.78);
    white-space: nowrap;
  }

  .deploy-card {
    width: 100%;
    margin-top: 6px;
    padding: 10px 12px;
    border-radius: 10px;
    background: #181818;
    color: #f4f6fa;
    display: grid;
    gap: 9px;
  }

  .dc-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 10.5px;
  }

  .dc-repo {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: #fff;
  }

  .dc-repo em {
    font-style: normal;
    font-size: 9.5px;
    color: rgba(244, 246, 250, 0.5);
  }

  .dc-live {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 2px 7px;
    border-radius: 999px;
    background: rgba(22, 163, 74, 0.18);
    color: #4ade80;
    font-size: 9px;
  }

  .dc-dot {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: currentColor;
  }

  .dc-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 6px;
  }

  .dc-stat {
    display: grid;
    gap: 2px;
    padding: 6px 8px;
    border-radius: 7px;
    background: rgba(255, 255, 255, 0.05);
  }

  .dc-stat span {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    font-size: 8.5px;
    color: rgba(244, 246, 250, 0.54);
  }

  .dc-stat strong {
    font-size: 11px;
    font-weight: 600;
    color: #fff;
  }

  .v-features {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    margin-top: 4px;
  }

  .vf-card {
    display: grid;
    gap: 3px;
    padding: 10px 11px;
    border: 1px solid rgba(17, 18, 20, 0.08);
    border-radius: 9px;
    background: #fff;
  }

  .vf-card b {
    font-size: 11px;
    font-weight: 600;
    color: #111214;
  }

  .vf-card span {
    font-size: 9.5px;
    line-height: 1.35;
    color: rgba(17, 18, 20, 0.62);
  }

  .v-band {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 12px 13px;
    border-radius: 9px;
    background: #f0eee9;
  }

  .v-band strong {
    display: block;
    font-size: 11.5px;
    font-weight: 600;
    color: #111214;
  }

  .v-band span {
    font-size: 9.5px;
    color: rgba(17, 18, 20, 0.62);
  }

  .v-band-pill {
    padding: 5px 10px;
    border-radius: 999px;
    background: #111214;
    color: #fff !important;
    font-weight: 600;
    white-space: nowrap;
  }

  .h {
    position: absolute;
    width: 6px;
    height: 6px;
    border: 1.5px solid #2f6bff;
    border-radius: 1.5px;
    background: #fff;
  }

  .tl {
    top: -6px;
    left: -6px;
  }

  .tr {
    top: -6px;
    right: -6px;
  }

  .bl {
    bottom: -6px;
    left: -6px;
  }

  .br {
    right: -6px;
    bottom: -6px;
  }

  .strip {
    --mode-segment: 24px;
    --mode-height: 24px;
    position: absolute;
    right: 10px;
    bottom: 10px;
    display: flex;
    align-items: center;
    gap: 4px;
    max-width: calc(100% - 20px);
    padding: 3px 5px;
    border: 1px solid var(--ui-divider);
    border-radius: 999px;
    background: var(--ui-panel);
    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.45);
    pointer-events: none;
  }

  .strip :global(.track button span),
  .strip :global(.track .thumb) {
    display: none;
  }

  .strip :global(.track) {
    padding: 0;
    gap: 2px;
    background: none;
  }

  .pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 24px;
    padding: 0 8px;
    border-radius: 999px;
    background: var(--ui-input);
    color: var(--ui-text);
    font-size: 10.5px;
    font-weight: 500;
  }

  .pill.accent {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .sep {
    width: 1px;
    height: 14px;
    background: var(--ui-divider);
  }

  .ico {
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    color: var(--ui-text-3);
  }

  .sidebar {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    border-top: 1px solid var(--ui-divider);
    background: var(--ui-panel);
  }

  .what {
    display: grid;
    gap: 4px;
    padding: 10px 12px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .where {
    font-size: 11px;
    color: var(--ui-text-3);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .where u {
    color: var(--ui-text-2);
    text-decoration-color: rgba(255, 255, 255, 0.25);
  }

  .scope {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 2px;
    margin: 8px 12px 4px;
    padding: 2px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    font-size: 11px;
    text-align: center;
    color: var(--ui-text-2);
  }

  .scope span {
    padding: 4px 6px;
    border-radius: 3px;
  }

  .scope .on {
    background: var(--ui-panel);
    color: var(--ui-text);
    font-weight: 500;
  }

  .props-scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    padding-bottom: 12px;
  }

  @container design (min-width: 480px) {
    .nav-btns,
    .peers-wrap,
    .share-wrap,
    .tb-play {
      display: inline-flex;
    }

    .workspace {
      grid-template-columns: minmax(0, 1fr) 264px;
      grid-template-rows: 1fr;
    }

    .editor {
      height: 500px;
    }

    .canvas {
      padding: 20px 16px 0 16px;
    }

    .sidebar {
      border-top: 0;
      border-left: 1px solid var(--ui-divider);
    }
  }

  @container design (min-width: 480px) {
    .box {
      padding: 28px 28px 28px 0;
    }

    .editor {
      width: calc(100% + 120px);
      margin-left: -120px;
      min-height: 0;
      height: 100%;
      border-radius: 0 12px 12px 0;
    }

    .workspace {
      grid-template-columns: minmax(0, 1fr) 280px;
    }
  }
</style>
