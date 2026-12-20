<script lang="ts">
  import { onMount } from 'svelte';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import Play from '@lucide/svelte/icons/play';
  import RotateCw from '@lucide/svelte/icons/rotate-cw';
  import ModeRail from '../../../../../inspect/src/webview/ModeRail.svelte';
  import AgentRail from '../../../../../inspect/src/webview/AgentRail.svelte';
  import ConnectorsButton from '../../../../../inspect/src/webview/ConnectorsButton.svelte';
  import ServerPopover from '../../../../../inspect/src/webview/ServerPopover.svelte';
  import BadgesToggle from '../../../../../inspect/src/webview/BadgesToggle.svelte';
  import PageAddress from '../../../../../inspect/src/webview/PageAddress.svelte';
  import PeerAvatars from '../../../../../inspect/src/webview/PeerAvatars.svelte';
  import ShareMenu from '../../../../../inspect/src/webview/ShareMenu.svelte';
  import PublishButton from '../../../../../inspect/src/webview/PublishButton.svelte';
  import SideToggle from '../../../../../inspect/src/webview/SideToggle.svelte';
  import AgentCursors from '../../../../../inspect/src/webview/AgentCursors.svelte';
  import PersonFace from '../../../../../inspect/src/webview/PersonFace.svelte';
  import CopyButton from '../../../../../inspect/src/webview/CopyButton.svelte';
  import { selfAvatar } from '../../../../../inspect/src/webview/avatars';
  import { SwitchMode } from '../../../../../inspect/src/webview/editor-mode';
  import { ShareItem } from '../../../../../inspect/src/webview/share-menu';
  import { NO_PUBLISH } from '../../../../../inspect/src/webview/publish-button';
  import { Side } from '../../../../../inspect/src/webview/side-toggle';
  import { BadgeVisibility } from '../../../../../inspect/src/webview/problem-pins';
  import { ServerState } from '../../../../../inspect/src/messages';
  import type { AgentCursorView } from '../../../../../inspect/src/webview/agent-place';
  import { EDITOR_CLASS, EDITOR_CSS } from './hero/editor-theme';

  const NOOP = () => undefined;
  const TICK_MS = 1700;
  const SHARE_URL = 'https://relay.feega.app/s/k9x2m8';

  const RAIL_AGENTS = {
    defs: [
      { slug: 'feega', name: 'Designer', role: 'designer', provider: 'agent', instructions: '' },
      { slug: 'qa-agent', name: 'QA', role: 'qa', provider: 'agent', instructions: '' }
    ],
    chats: [],
    unread: {},
    needsReply: null,
    current: 'feega'
  };

  const PEERS = [
    { userId: 'sara', name: 'Sara Rossi', role: 'editor' as const },
    { userId: 'luca', name: 'Luca Bianchi', role: 'viewer' as const }
  ];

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

  let mounted = $state(false);
  let cursors = $state.raw<AgentCursorView[]>(cursorsAt(0));
  let clock = $state(Date.now());

  onMount(() => {
    mounted = true;

    let step = 0;
    const timer = setInterval(() => {
      step += 1;
      clock = Date.now();
      cursors = cursorsAt(step);
    }, TICK_MS);

    return () => clearInterval(timer);
  });
</script>

<svelte:head>{@html `<style data-feega-editor-css>${EDITOR_CSS}</style>`}</svelte:head>

<div class="bleed">
  <div class="window {EDITOR_CLASS}">
    <div class="titlebar" aria-hidden="true">
      <i class="r"></i><i class="y"></i><i class="g"></i>
      <span class="win-title">feega / studio-mac</span>
    </div>

    <div class="{EDITOR_CLASS} editor">
      <div class="rail-wrap" inert aria-hidden="true">
        {#if mounted}
          <ModeRail mode={SwitchMode.Design} onmode={NOOP}>
            {#snippet agents()}
              <AgentRail {...RAIL_AGENTS} onpick={NOOP} onedit={NOOP} onchat={NOOP} onpin={NOOP} onnew={NOOP} onall={NOOP} />
            {/snippet}
            {#snippet top()}<img src="/site/favicon.svg" alt="" width="20" height="20" />{/snippet}
            <ConnectorsButton />
          </ModeRail>
        {/if}
      </div>

      <div class="shell">
        <header class="toolbar" inert aria-hidden="true">
          {#if mounted}
            <div class="tb-left">
              <SideToggle side={Side.Left} on={false} title="Agents" label="Toggle sidebar" testid="team-left-toggle" onclick={NOOP} />
              <div class="nav-btns">
                <button type="button" class="tb-ico" disabled aria-label="Back"><ArrowLeft size={13} /></button>
                <button type="button" class="tb-ico" disabled aria-label="Forward"><ArrowRight size={13} /></button>
                <button type="button" class="tb-ico" aria-label="Reload"><RotateCw size={12} /></button>
              </div>
              <div class="address">
                <ServerPopover state={ServerState.Running} reason="" info={null} onaction={NOOP} onopen={NOOP} />
                <BadgesToggle visibility={BadgeVisibility.Shown} ontoggle={NOOP} />
                <PageAddress bar={null} address="/" path="/" onopen={NOOP} onadd={NOOP} />
                <button type="button" class="open-ext" aria-label="Open in browser"><ExternalLink size={11} /></button>
              </div>
            </div>

            <div class="tb-right">
              <span class="peers-wrap"><PeerAvatars peers={PEERS} me={selfAvatar('andrea@feega.app')} onjump={NOOP} /></span>
              <button type="button" class="tb-play" aria-label="Play"><Play size={12} /></button>
              <span class="share-wrap"><ShareMenu items={[ShareItem.Share]} onpick={NOOP} /></span>
              <PublishButton publish={NO_PUBLISH} oninfo={NOOP} ondeploy={async () => undefined} onagent={NOOP} oncopy={NOOP} onopen={NOOP} />
            </div>
          {/if}
        </header>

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

          <aside class="share-popover" aria-label="Feega Share live link popover">
            <div class="sp-head">
              <strong>Live link</strong>
              <span class="sp-status">Live · E2E</span>
            </div>

            <div class="sp-field">
              <input readonly value={SHARE_URL} aria-label="Share link" tabindex="-1" />
              <span class="sp-ico" aria-hidden="true"><ExternalLink size={12} /></span>
              {#if mounted}
                <CopyButton text={SHARE_URL} label="Copy link" />
              {/if}
            </div>

            <span class="sp-part">Who is here</span>
            <ul class="sp-people">
              {#each PEERS as person (person.userId)}
                <li>
                  {#if mounted}
                    <PersonFace name={person.name} image={null} />
                  {/if}
                  <span class="sp-who">{person.name}</span>
                  <span class="sp-role">{person.role}</span>
                </li>
              {/each}
            </ul>
          </aside>

          {#if mounted}
            <AgentCursors {cursors} {clock} />
          {/if}
        </div>
      </div>
    </div>
  </div>
</div>

<style>
  .bleed {
    display: grid;
    padding: 4px 0 0 22px;
    overflow: hidden;
  }

  .window {
    display: grid;
    grid-template-rows: 24px minmax(0, 1fr);
    width: calc(100% + 120px);
    min-height: calc(100% + 22px);
    overflow: hidden;
    border-radius: 12px 0 0 0;
    background: var(--ui-panel);
    box-shadow: 0 22px 56px rgba(0, 0, 0, 0.58);
  }

  .titlebar {
    position: relative;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 10px;
    background: var(--ui-menu);
  }

  .titlebar i {
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }

  .r { background: #ff5f57; }
  .y { background: #febc2e; }
  .g { background: #28c840; }

  .win-title {
    margin-left: 8px;
    font-size: 9.5px;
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
    gap: 6px;
    padding: 0 10px;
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
    flex: 1 1 auto;
    max-width: 340px;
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

  .tb-ico:disabled {
    opacity: 0.35;
  }

  .address {
    display: flex;
    flex: 1 1 110px;
    align-items: center;
    gap: 4px;
    min-width: 90px;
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
    display: inline-flex;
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
    display: inline-flex;
    align-items: center;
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
    grid-template-columns: minmax(0, 1.05fr) minmax(240px, 0.95fr);
    align-items: start;
    gap: 14px;
    min-height: 214px;
    padding: 16px 14px 0;
    overflow: hidden;
    background-color: var(--ui-canvas-bg, #1c1c1c);
    background-image: radial-gradient(var(--ui-canvas-dot, rgba(255, 255, 255, 0.13)) 1px, transparent 1px);
    background-size: 18px 18px;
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

  .share-popover {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px;
    border-radius: var(--ui-radius-lg, 10px);
    background: var(--ui-panel, #1f1f1f);
    box-shadow: 0 0 0 1px var(--ui-divider, rgba(255, 255, 255, 0.08)), 0 14px 36px rgba(0, 0, 0, 0.45);
    color: var(--ui-text);
    font-size: 12px;
  }

  .sp-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .sp-head strong {
    font-size: 12.5px;
    font-weight: 600;
    color: var(--ui-text);
  }

  .sp-status {
    padding: 2px 7px;
    border-radius: 999px;
    background: rgba(48, 164, 108, 0.2);
    color: #4ade80;
    font-size: 9.5px;
    font-weight: 600;
  }

  .sp-field {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 3px 4px 3px 8px;
    border-radius: var(--ui-radius-sm, 6px);
    background: var(--ui-input, #262626);
  }

  .sp-field input {
    flex: 1;
    min-width: 0;
    border: 0;
    background: none;
    color: var(--ui-text);
    font-size: 10.5px;
    outline: none;
  }

  .sp-ico {
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    color: var(--ui-text-3);
  }

  .sp-part {
    margin-top: 2px;
    font-size: 10.5px;
    font-weight: 600;
    color: var(--ui-text-3);
  }

  .sp-people {
    display: grid;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .sp-people li {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 11.5px;
  }

  .sp-who {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--ui-text);
  }

  .sp-role {
    padding: 1px 6px;
    border-radius: 999px;
    background: var(--ui-input, #262626);
    color: var(--ui-text-2);
    font-size: 9.5px;
  }

  @media (min-width: 720px) {
    .rail-wrap {
      display: flex;
    }

    .nav-btns {
      display: flex;
    }
  }

  @media (min-width: 900px) {
    .bleed {
      padding: 4px 0 0 26px;
    }
  }
</style>
