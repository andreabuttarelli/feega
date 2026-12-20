<script lang="ts">
  import { onMount } from 'svelte';
  import RotateCw from '@lucide/svelte/icons/rotate-cw';
  import Mic from '@lucide/svelte/icons/mic';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import Redo2 from '@lucide/svelte/icons/redo-2';
  import ModeRail from '../../../../../inspect/src/webview/ModeRail.svelte';
  import AgentRail from '../../../../../inspect/src/webview/AgentRail.svelte';
  import ConnectorsButton from '../../../../../inspect/src/webview/ConnectorsButton.svelte';
  import FlowsDeviceSwitch from '../../../../../inspect/src/webview/FlowsDeviceSwitch.svelte';
  import PeerAvatars from '../../../../../inspect/src/webview/PeerAvatars.svelte';
  import ShareMenu from '../../../../../inspect/src/webview/ShareMenu.svelte';
  import PublishButton from '../../../../../inspect/src/webview/PublishButton.svelte';
  import ModeSwitch from '../../../../../inspect/src/webview/ModeSwitch.svelte';
  import { DeviceMode } from '../../../../../inspect/src/webview/flow-devices.svelte';
  import { selfAvatar } from '../../../../../inspect/src/webview/avatars';
  import { SwitchMode } from '../../../../../inspect/src/webview/editor-mode';
  import { ShareItem } from '../../../../../inspect/src/webview/share-menu';
  import { NO_PUBLISH } from '../../../../../inspect/src/webview/publish-button';
  import { Mode } from '../../../../../inspect/src/messages';
  import { EDITOR_CLASS, EDITOR_CSS } from './hero/editor-theme';
  import Backdrop from './Backdrop.svelte';
  import { Scene } from '../home/dither';
  import Cursor from './Cursor.svelte';

  const NOOP = () => undefined;

  const RAIL_AGENTS = {
    defs: [
      { slug: 'feega', name: 'Designer', role: 'designer', provider: 'agent', instructions: '' },
      { slug: 'ux-agent', name: 'UX', role: 'ux', provider: 'agent', instructions: '' },
      { slug: 'qa-agent', name: 'QA', role: 'qa', provider: 'agent', instructions: '' }
    ],
    chats: [],
    unread: {},
    needsReply: null,
    current: 'ux-agent'
  };

  const PEERS = [
    { userId: 'sofia', name: 'Sofia Conti', role: 'editor' as const },
    { userId: 'marco', name: 'Marco Ferri', role: 'viewer' as const }
  ];

  let mounted = $state(false);
  let device = $state<DeviceMode>(DeviceMode.Desktop);

  onMount(() => {
    mounted = true;
  });
</script>

<svelte:head>{@html `<style data-feega-editor-css>${EDITOR_CSS}</style>`}</svelte:head>

<div class="flows-box" aria-label="Feega Flows editor preview">
  <div class="pixel-bg" aria-hidden="true"><Backdrop scene={Scene.Windows} /></div>

  <div class="window {EDITOR_CLASS}">
    <div class="titlebar" aria-hidden="true">
      <i class="r"></i><i class="y"></i><i class="g"></i>
      <span class="win-title">feega / flows</span>
    </div>

    <div class="{EDITOR_CLASS} editor">
      <div class="rail-wrap" inert aria-hidden="true">
        {#if mounted}
          <ModeRail mode={SwitchMode.Flows} onmode={NOOP}>
            {#snippet agents()}
              <AgentRail {...RAIL_AGENTS} onpick={NOOP} onedit={NOOP} onchat={NOOP} onpin={NOOP} onnew={NOOP} onall={NOOP} />
            {/snippet}
            {#snippet top()}<img src="/site/favicon.svg" alt="" width="20" height="20" />{/snippet}
            <ConnectorsButton />
          </ModeRail>
        {/if}
      </div>

      <div class="shell">
        <header class="toolbar">
          <div class="tb-mid">
            {#if mounted}
              <FlowsDeviceSwitch mode={device} onmode={(next) => (device = next)} />
            {/if}
          </div>

          <div class="tb-right" inert aria-hidden="true">
            {#if mounted}
              <span class="peers-wrap"><PeerAvatars peers={PEERS} me={selfAvatar('you@feega.app')} onjump={NOOP} /></span>
              <span class="share-wrap"><ShareMenu items={[ShareItem.Share]} onpick={NOOP} /></span>
              <PublishButton publish={NO_PUBLISH} oninfo={NOOP} ondeploy={async () => undefined} onagent={NOOP} oncopy={NOOP} onopen={NOOP} />
            {/if}
          </div>
        </header>

        <div class="canvas" class:phone={device === DeviceMode.Phone}>
          <section class="flow-panel">
            <div class="panel-head">
              <div class="head-left">
                <span class="pid">F1</span>
                <strong class="flow-name">Download &amp; install</strong>
                <span class="mark broken">Broken</span>
              </div>
              <span class="replay"><RotateCw size={10} />Replay</span>
            </div>

            <div class="steps">
              <figure class="snap passed">
                <figcaption><b>1</b> /pricing</figcaption>
                <div class="shot">
                  <div class="s-nav"><i class="s-logo"></i><em>Lumen</em><span class="s-nav-link">Docs</span></div>
                  <div class="s-hero">
                    <div class="s-title">Simple team plans</div>
                    <div class="s-grid2">
                      <div class="s-card"><span>Starter</span><b>$0</b></div>
                      <div class="s-card hi"><span>Pro</span><b>$15</b></div>
                    </div>
                  </div>
                  <div class="s-page-block">
                    <div class="s-row"><span>Unlimited seats</span><b>✓</b></div>
                    <div class="s-row"><span>Custom SSO</span><b>✓</b></div>
                    <div class="s-row"><span>Audit logs</span><b>✓</b></div>
                  </div>
                  <div class="s-page-foot">FAQ · Security · Terms</div>
                </div>
              </figure>

              <svg class="arrow" viewBox="0 0 36 24" aria-hidden="true">
                <circle cx="4" cy="12" r="3" fill="#2f6bff" />
                <path d="M7 12 C 16 12, 20 12, 29 12" stroke="#2f6bff" stroke-width="2" fill="none" />
                <path d="M25 8 L 31 12 L 25 16" fill="#2f6bff" />
              </svg>

              <figure class="snap broken">
                <figcaption><b>2</b> /download <span class="err-tag">CTA hidden</span></figcaption>
                <div class="shot">
                  <div class="s-nav"><i class="s-logo"></i><em>Lumen</em><span class="s-nav-link">v2.4</span></div>
                  <div class="s-hero">
                    <div class="s-title">Install desktop</div>
                    <div class="s-sub">macOS, Windows, Linux</div>
                    <div class="s-warn-box">42% exit · fold cut</div>
                  </div>
                  <div class="s-page-block">
                    <div class="s-row"><span>Release notes</span><b>v2.4</b></div>
                    <div class="s-row"><span>Apple Silicon</span><b>.dmg</b></div>
                    <div class="s-row"><span>Linux AppImage</span><b>x64</b></div>
                  </div>
                  <div class="s-page-foot">CLI · Checksums</div>
                </div>
                <div class="finding-bar">
                  <span class="f-badge">1 finding</span>
                  <span class="f-fix">Fix with agent</span>
                </div>
                <span class="agent-pin ux"><Cursor name="ux agent" seed="feega" color="#ff5100" /></span>
              </figure>

              <svg class="arrow muted" viewBox="0 0 36 24" aria-hidden="true">
                <circle cx="4" cy="12" r="3" fill="#d97a2b" />
                <path d="M7 12 C 16 12, 20 12, 29 12" stroke="#d97a2b" stroke-width="2" stroke-dasharray="4 3" fill="none" />
                <path d="M25 8 L 31 12 L 25 16" fill="#d97a2b" />
              </svg>

              <figure class="snap notrun">
                <figcaption><b>3</b> /thanks</figcaption>
                <div class="shot dim">
                  <div class="s-nav"><i class="s-logo"></i><em>Lumen</em></div>
                  <div class="s-hero center">
                    <div class="s-check">✓</div>
                    <div class="s-title sm">Download ready</div>
                  </div>
                  <div class="s-page-block">
                    <div class="s-row"><span>1. Open .dmg</span><b>macOS</b></div>
                    <div class="s-row"><span>2. Connect repo</span><b>Git</b></div>
                  </div>
                  <div class="s-page-foot">Docs · Discord</div>
                </div>
              </figure>
            </div>
          </section>

          <section class="flow-panel">
            <div class="panel-head">
              <div class="head-left">
                <span class="pid">F2</span>
                <strong class="flow-name">Agent checkout &amp; webhook</strong>
                <span class="audience">Agent</span>
                <span class="mark passed">Passed</span>
              </div>
              <span class="replay"><RotateCw size={10} />Replay</span>
            </div>

            <div class="steps">
              <figure class="snap headless passed">
                <div class="h-top">
                  <span class="h-num">1</span>
                  <span class="h-badge mcp">MCP</span>
                  <code>posthog.funnel</code>
                </div>
                <div class="h-title">Query drop-off step</div>
                <p class="h-detail">/download exited at 42% on mobile</p>
              </figure>

              <svg class="arrow" viewBox="0 0 36 24" aria-hidden="true">
                <circle cx="4" cy="12" r="3" fill="#30a46c" />
                <path d="M7 12 C 16 12, 20 12, 29 12" stroke="#30a46c" stroke-width="2" fill="none" />
                <path d="M25 8 L 31 12 L 25 16" fill="#30a46c" />
              </svg>

              <figure class="snap headless passed">
                <div class="h-top">
                  <span class="h-num">2</span>
                  <span class="h-badge api">API</span>
                  <code>POST /api/seats</code>
                </div>
                <div class="h-title">Provision team seats</div>
                <p class="h-detail">200 OK · 84ms · 3 seats active</p>
                <span class="agent-pin qa"><Cursor name="qa agent" seed="qa-agent" color="#2f6bff" /></span>
              </figure>

              <svg class="arrow" viewBox="0 0 36 24" aria-hidden="true">
                <circle cx="4" cy="12" r="3" fill="#30a46c" />
                <path d="M7 12 C 16 12, 20 12, 29 12" stroke="#30a46c" stroke-width="2" fill="none" />
                <path d="M25 8 L 31 12 L 25 16" fill="#30a46c" />
              </svg>

              <figure class="snap passed">
                <figcaption><b>3</b> /workspace</figcaption>
                <div class="shot">
                  <div class="s-nav"><i class="s-logo blue"></i><em>Lumen</em></div>
                  <div class="s-hero">
                    <div class="s-ok-pill">● Ready · 3 seats</div>
                    <div class="s-title sm">Team workspace live</div>
                    <div class="s-cta blue">Open studio</div>
                  </div>
                  <div class="s-page-block">
                    <div class="s-row"><span>Active peers</span><b>3</b></div>
                    <div class="s-row"><span>Relay status</span><b>Online</b></div>
                  </div>
                  <div class="s-page-foot">Settings · Billing</div>
                </div>
              </figure>
            </div>
          </section>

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
          </footer>
        </div>
      </div>
    </div>
  </div>
</div>

<style>
  .flows-box {
    position: relative;
    box-sizing: border-box;
    display: grid;
    grid-template-rows: minmax(0, 1fr);
    height: 460px;
    min-height: 0;
    padding: 20px 0 0 20px;
    overflow: hidden;
    border-radius: 16px;
    background: #0b0b0b;
  }

  .pixel-bg {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  .window {
    position: relative;
    z-index: 1;
    display: grid;
    grid-template-rows: 26px minmax(0, 1fr);
    width: calc(100% + 128px);
    height: calc(100% + 32px);
    min-height: 0;
    overflow: hidden;
    border-radius: 12px 0 0 0;
    background: var(--ui-panel);
    box-shadow: 0 28px 72px rgba(0, 0, 0, 0.68);
  }

  .titlebar {
    position: relative;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 11px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.06);
    background: var(--ui-menu);
  }

  .titlebar i {
    width: 9px;
    height: 9px;
    border-radius: 50%;
  }

  .r { background: #ff5f57; }
  .y { background: #febc2e; }
  .g { background: #28c840; }

  .win-title {
    position: absolute;
    left: 50%;
    transform: translateX(-50%);
    font-size: 10px;
    color: rgba(255, 255, 255, 0.44);
  }

  .editor {
    --topbar-control-h: 26px;
    --topbar-seg-pad: 2px;
    display: flex;
    min-height: 0;
    overflow: hidden;
    background: var(--vscode-editor-background);
    color: var(--ui-text);
    font-family: var(--vscode-font-family);
    font-size: var(--ui-text-md);
  }

  .rail-wrap {
    display: none;
    flex: none;
  }

  .shell {
    display: grid;
    flex: 1;
    min-width: 0;
    min-height: 0;
    grid-template-rows: 42px minmax(0, 1fr);
  }

  .toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 0 10px;
    border-bottom: 1px solid var(--ui-divider);
    background: var(--ui-panel);
  }

  .tb-mid {
    display: flex;
    align-items: center;
    min-width: 0;
  }

  .tb-mid :global(.legend) {
    display: none;
  }

  .tb-right {
    display: flex;
    align-items: center;
    gap: 5px;
    flex: none;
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

  .canvas {
    position: relative;
    display: grid;
    align-content: start;
    gap: 14px;
    padding: 18px 16px 76px;
    overflow: hidden;
    background-color: var(--ui-canvas-bg, #1c1c1c);
    background-image: radial-gradient(var(--ui-canvas-dot, rgba(255, 255, 255, 0.13)) 1px, transparent 1px);
    background-size: 18px 18px;
  }

  .flow-panel {
    display: grid;
    gap: 14px;
    padding: 14px;
    border-radius: 16px;
    background: color-mix(in srgb, var(--ui-panel) 58%, transparent);
    box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.08);
  }

  .panel-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .head-left {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 7px;
  }

  .pid {
    padding: 2px 6px;
    border-radius: 5px;
    background: var(--ui-text);
    color: var(--ui-panel);
    font-size: 10px;
    font-weight: 700;
  }

  .flow-name {
    font-size: 13px;
    font-weight: 600;
    letter-spacing: -0.02em;
    color: var(--ui-text);
  }

  .audience {
    padding: 2px 7px;
    border-radius: 999px;
    background: rgba(47, 107, 255, 0.22);
    color: #8ab0ff;
    font-size: 9.5px;
    font-weight: 600;
  }

  .mark {
    padding: 2px 7px;
    border-radius: 999px;
    font-size: 9.5px;
    font-weight: 600;
  }

  .mark.broken {
    background: rgba(229, 72, 77, 0.2);
    color: #ff7b7e;
  }

  .mark.passed {
    background: rgba(48, 164, 108, 0.2);
    color: #4ade80;
  }

  .replay {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px 9px;
    border-radius: 999px;
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: 10.5px;
    font-weight: 500;
    white-space: nowrap;
  }

  .steps {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 24px minmax(0, 1fr) 24px minmax(0, 1fr);
    align-items: start;
    gap: 4px;
  }

  .arrow {
    width: 24px;
    height: 18px;
    margin-top: 64px;
    flex: none;
  }

  .arrow.muted {
    opacity: 0.72;
  }

  .snap {
    position: relative;
    display: grid;
    gap: 6px;
    margin: 0;
    min-width: 0;
  }

  figcaption {
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 9.5px;
    color: var(--ui-text-2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  figcaption b {
    display: inline-grid;
    place-items: center;
    width: 14px;
    height: 14px;
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.1);
    color: var(--ui-text);
    font-size: 9px;
  }

  .err-tag {
    margin-left: auto;
    padding: 1px 5px;
    border-radius: 4px;
    background: rgba(229, 72, 77, 0.24);
    color: #ff7b7e;
    font-size: 8.5px;
  }

  .shot {
    display: flex;
    flex-direction: column;
    height: 186px;
    overflow: hidden;
    border-radius: 8px;
    background: #fbfaf7;
    color: #151412;
    box-shadow: 0 0 0 1.5px rgba(255, 255, 255, 0.1), 0 10px 24px rgba(0, 0, 0, 0.36);
    transition: width 0.25s ease, height 0.25s ease, border-radius 0.25s ease;
  }

  .canvas.phone .shot {
    width: 82px;
    height: 204px;
    margin-inline: auto;
    border-radius: 12px;
  }

  .snap.passed .shot {
    box-shadow: 0 0 0 1.5px #30a46c, 0 10px 24px rgba(0, 0, 0, 0.36);
  }

  .snap.broken .shot {
    box-shadow: 0 0 0 2px #e5484d, 0 10px 24px rgba(229, 72, 77, 0.22);
  }

  .snap.notrun .shot {
    box-shadow: 0 0 0 1.5px rgba(217, 122, 43, 0.7), 0 10px 24px rgba(0, 0, 0, 0.36);
  }

  .shot.dim {
    opacity: 0.6;
  }

  .s-nav {
    display: flex;
    align-items: center;
    gap: 5px;
    padding: 5px 8px;
    border-bottom: 1px solid rgba(21, 20, 18, 0.08);
    background: #fff;
  }

  .s-logo {
    width: 7px;
    height: 7px;
    border-radius: 2px;
    background: #151412;
  }

  .s-logo.blue {
    background: #2f6bff;
  }

  .s-nav em {
    font-style: normal;
    font-size: 7.5px;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: #151412;
  }

  .s-nav-link {
    margin-left: auto;
    font-size: 6.5px;
    color: rgba(21, 20, 18, 0.45);
  }

  .s-hero {
    display: grid;
    align-content: center;
    gap: 5px;
    flex: 1;
    padding: 7px 8px;
  }

  .s-hero.center {
    justify-items: center;
    text-align: center;
  }

  .s-title {
    font-size: 9px;
    font-weight: 600;
    letter-spacing: -0.03em;
    line-height: 1.1;
    color: #151412;
  }

  .s-title.sm {
    font-size: 8px;
  }

  .s-sub {
    font-size: 7px;
    color: rgba(21, 20, 18, 0.55);
  }

  .s-grid2 {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 4px;
  }

  .s-card {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 3px;
    padding: 5px 6px;
    border-radius: 5px;
    background: #ede9e0;
    font-size: 7px;
    font-weight: 500;
    color: #151412;
  }

  .s-card b {
    font-size: 8px;
    font-weight: 700;
  }

  .s-card.hi {
    background: #151412;
    color: #fff;
  }

  .s-warn-box {
    width: max-content;
    padding: 3px 6px;
    border-radius: 4px;
    background: rgba(229, 72, 77, 0.14);
    color: #c92a2a;
    font-size: 7.5px;
    font-weight: 600;
  }

  .s-check {
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: #e6f4ea;
    color: #16a34a;
    font-size: 11px;
    font-weight: 700;
  }

  .s-ok-pill {
    font-size: 7.5px;
    color: #16a34a;
    font-weight: 600;
  }

  .s-cta {
    width: max-content;
    padding: 3px 7px;
    border-radius: 999px;
    background: #2f6bff;
    color: #fff;
    font-size: 7.5px;
    font-weight: 600;
  }

  .s-page-block {
    display: grid;
    gap: 4px;
    padding: 6px 8px;
    border-top: 1px solid rgba(21, 20, 18, 0.07);
    background: #f3f0e8;
  }

  .s-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 4px;
    font-size: 6.5px;
    color: rgba(21, 20, 18, 0.68);
  }

  .s-row b {
    font-size: 6.5px;
    color: #151412;
  }

  .s-page-foot {
    margin-top: auto;
    padding: 5px 8px;
    background: #151412;
    color: rgba(250, 248, 244, 0.58);
    font-size: 6px;
  }

  .finding-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 4px;
    padding: 4px 6px;
    border-radius: 6px;
    background: rgba(229, 72, 77, 0.14);
    font-size: 8.5px;
  }

  .f-badge {
    color: #ff7b7e;
    font-weight: 600;
  }

  .f-fix {
    padding: 2px 6px;
    border-radius: 999px;
    background: #ff5100;
    color: #fff;
    font-weight: 600;
    white-space: nowrap;
  }

  .snap.headless {
    display: grid;
    align-content: start;
    gap: 5px;
    min-height: 104px;
    padding: 9px 10px;
    border-radius: 9px;
    background: #181818;
    box-shadow: 0 0 0 1.5px #30a46c, 0 10px 24px rgba(0, 0, 0, 0.36);
  }

  .h-top {
    display: flex;
    align-items: center;
    gap: 5px;
    min-width: 0;
  }

  .h-num {
    display: inline-grid;
    place-items: center;
    width: 14px;
    height: 14px;
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.1);
    font-size: 9px;
    color: #fff;
  }

  .h-badge {
    padding: 1px 5px;
    border-radius: 4px;
    font-size: 8px;
    font-weight: 700;
  }

  .h-badge.mcp {
    background: rgba(255, 81, 0, 0.22);
    color: #ff8a57;
  }

  .h-badge.api {
    background: rgba(47, 107, 255, 0.22);
    color: #8ab0ff;
  }

  .h-top code {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 8.5px;
    color: rgba(240, 238, 233, 0.65);
  }

  .h-title {
    font-size: 11px;
    font-weight: 600;
    letter-spacing: -0.02em;
    color: #f0eee9;
  }

  .h-detail {
    margin: 0;
    font-size: 8.5px;
    line-height: 1.35;
    color: rgba(240, 238, 233, 0.54);
  }

  .agent-pin {
    position: absolute;
    pointer-events: none;
    z-index: 3;
  }

  .agent-pin.ux {
    right: -6px;
    top: 32px;
  }

  .agent-pin.qa {
    right: -8px;
    bottom: -10px;
  }

  .strip {
    --mode-segment: 24px;
    --mode-height: 24px;
    position: absolute;
    left: calc(50% - 64px);
    bottom: 44px;
    z-index: 4;
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 3px 5px;
    border: 1px solid var(--ui-divider);
    border-radius: 999px;
    background: var(--ui-panel);
    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.45);
    transform: translateX(-50%);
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
    padding: 0 9px;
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

  @media (min-width: 720px) {
    .tb-mid :global(.legend),
    .peers-wrap,
    .share-wrap {
      display: flex;
    }

    .rail-wrap {
      display: flex;
    }
  }

  @media (min-width: 1100px) {
    .flows-box {
      height: 100%;
      padding: 28px 0 0 28px;
    }

    .window {
      width: calc(100% + 148px);
      height: calc(100% + 36px);
      border-radius: 14px 0 0 0;
    }

    .strip {
      left: calc(50% - 74px);
      bottom: 48px;
    }
  }
</style>
