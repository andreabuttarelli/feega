<script lang="ts">
  import { onMount, tick, type Component } from 'svelte';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import RotateCw from '@lucide/svelte/icons/rotate-cw';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import ModeRail from '../../../../../inspect/src/webview/ModeRail.svelte';
  import AgentRail from '../../../../../inspect/src/webview/AgentRail.svelte';
  import ConnectorsButton from '../../../../../inspect/src/webview/ConnectorsButton.svelte';
  import ServerPopover from '../../../../../inspect/src/webview/ServerPopover.svelte';
  import BadgesToggle from '../../../../../inspect/src/webview/BadgesToggle.svelte';
  import PageAddress from '../../../../../inspect/src/webview/PageAddress.svelte';
  import ShareMenu from '../../../../../inspect/src/webview/ShareMenu.svelte';
  import PublishButton from '../../../../../inspect/src/webview/PublishButton.svelte';
  import SideToggle from '../../../../../inspect/src/webview/SideToggle.svelte';
  import { SwitchMode } from '../../../../../inspect/src/webview/editor-mode';
  import { ShareItem } from '../../../../../inspect/src/webview/share-menu';
  import { NO_PUBLISH } from '../../../../../inspect/src/webview/publish-button';
  import { Side } from '../../../../../inspect/src/webview/side-toggle';
  import { BadgeVisibility } from '../../../../../inspect/src/webview/problem-pins';
  import { AiState, ServerState } from '../../../../../inspect/src/messages';
  import { ItemKind } from '../../../../../inspect/src/host/ai/transcript';
  import { ToolStatus } from '../../../../../inspect/src/host/ai/agent-session';
  import { ChatDetail } from '../../../../../inspect/src/chat-detail';
  import { ai, chatState } from '../../../../../inspect/src/webview/ai-state.svelte';
  import { chatDetail } from '../../../../../inspect/src/webview/chat-detail.svelte';
  import { EDITOR_CLASS, EDITOR_CSS } from './hero/editor-theme';
  import Backdrop from './Backdrop.svelte';
  import { Scene } from '../home/dither';
  import Scaled from './hero/Scaled.svelte';
  import { Fit } from './hero/fit';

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
    current: 'feega'
  };

  const DIFF_BEFORE = ['.cta {', '  background: #141416;', '  border-radius: 6px;', '}'].join('\n');
  const DIFF_AFTER = ['.cta {', '  background: #2f6bff;', '  border-radius: 999px;', '}'].join('\n');

  const BARS_DESKTOP = [
    { label: 'Apr', height: 36, hi: false },
    { label: 'May', height: 48, hi: false },
    { label: 'Jun', height: 44, hi: false },
    { label: 'Jul', height: 64, hi: false },
    { label: 'Aug', height: 58, hi: false },
    { label: 'Sep', height: 80, hi: true },
    { label: 'Oct', height: 96, hi: true }
  ];

  const TRANSFERS = [
    { name: 'Stripe Payout', meta: 'Settled · 2m ago', amount: '+$38,400', credit: true },
    { name: 'AWS Europe', meta: 'Auto-debit · 1h ago', amount: '-$4,280', credit: false },
    { name: 'Linear Team', meta: 'Card · Today', amount: '-$640', credit: false }
  ];

  const BARS_PHONE = [42, 58, 52, 76, 94];

  let mounted = $state(false);
  let Panel = $state.raw<Component<any> | null>(null);
  let props = $state.raw<Record<string, unknown>>({});
  let root: HTMLElement | undefined = $state();

  const openDiffs = (): void => {
    root?.querySelectorAll<HTMLDetailsElement>('details[data-testid="ai-tool"]').forEach((tool) => {
      if (tool.querySelector('.diff')) {
        tool.open = true;
      }
    });
  };

  onMount(async () => {
    mounted = true;
    const panelMod = await import('../../../../../inspect/src/webview/AiPanel.svelte');
    const store = chatState();

    ai.agents = [{ id: 'codex', label: 'your agent', installed: true, install: '', adapter: true }] as typeof ai.agents;
    ai.listed = true;
    chatDetail.level = ChatDetail.Full;

    store.agent = 'codex';
    store.state = AiState.Ready;
    store.items = [
      { kind: ItemKind.User, text: 'Make the hero CTA solid blue on desktop & phone', context: null },
      { kind: ItemKind.Tool, tool: { id: 'r1', title: 'Read Hero.svelte', kind: 'read', status: ToolStatus.Done, diffs: [] } },
      {
        kind: ItemKind.Tool,
        tool: {
          id: 'e1',
          title: 'Edit Hero.svelte',
          kind: 'edit',
          status: ToolStatus.Done,
          diffs: [{ path: 'src/lib/Hero.svelte', before: DIFF_BEFORE, after: DIFF_AFTER }]
        }
      },
      { kind: ItemKind.Agent, text: 'Updated .cta across Desktop 1440 and Phone 390.' }
    ];

    props = { store, title: 'Designer', seed: 'feega', slug: 'feega', context: null, tohost: NOOP, capture: async () => null };
    Panel = panelMod.default;
    await tick();
    openDiffs();
    setTimeout(openDiffs, 140);
  });
</script>

<svelte:head>{@html `<style data-feega-editor-css>${EDITOR_CSS}</style>`}</svelte:head>

<article class="box" aria-label="Agent-assisted editing in Feega">
  <div class="pixel-bg" aria-hidden="true"><Backdrop scene={Scene.Forge} /></div>

  <div class="{EDITOR_CLASS} editor" bind:this={root}>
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
            <SideToggle side={Side.Left} on={true} title="Agents" label="Toggle sidebar" testid="agent-left-toggle" onclick={NOOP} />
            <div class="nav-btns">
              <button type="button" class="tb-ico" disabled aria-label="Back"><ArrowLeft size={13} /></button>
              <button type="button" class="tb-ico" disabled aria-label="Forward"><ArrowRight size={13} /></button>
              <button type="button" class="tb-ico" aria-label="Reload"><RotateCw size={12} /></button>
            </div>
            <div class="address">
              <ServerPopover state={ServerState.Running} reason="" info={null} onaction={NOOP} onopen={NOOP} />
              <BadgesToggle visibility={BadgeVisibility.Shown} ontoggle={NOOP} />
              <PageAddress bar={null} address="/treasury" path="/treasury" onopen={NOOP} onadd={NOOP} />
              <button type="button" class="open-ext" aria-label="Open in browser"><ExternalLink size={11} /></button>
            </div>
          </div>

          <div class="tb-right">
            <span class="share-wrap"><ShareMenu items={[ShareItem.Share]} onpick={NOOP} /></span>
            <PublishButton publish={NO_PUBLISH} oninfo={NOOP} ondeploy={async () => undefined} onagent={NOOP} oncopy={NOOP} onopen={NOOP} />
          </div>
        {/if}
      </header>

      <div class="workspace">
        <div class="chat" inert>
          {#if Panel}
            <Panel {...props} />
          {/if}
        </div>

        <div class="preview" aria-hidden="true">
          <div class="frame desktop">
            <span class="frame-head"><span>Desktop 1440</span><em class="ok">updated</em></span>
            <div class="scaled-slot desktop-slot">
              <Scaled width={800} height={1480} fit={Fit.Width}>
                <div class="kova-desktop">
                  <div class="kd-nav">
                    <span class="kd-brand"><i class="kd-mark"></i>KOVA</span>
                    <span class="kd-links">
                      <span>Treasury</span>
                      <span>Corporate Cards</span>
                      <span>Accounting</span>
                      <span>API</span>
                    </span>
                    <span class="kd-actions">
                      <span class="kd-login">Log in</span>
                      <span class="kd-start">Open account</span>
                    </span>
                  </div>

                  <div class="kd-hero">
                    <div class="kd-copy">
                      <span class="kd-pill"><i class="kd-dot"></i>TREASURY OS · 4.9% APY</span>
                      <h4>Modern finance for fast teams.</h4>
                      <p>Automated yields, instant global wires, and real-time cashflow visibility in one clean workspace.</p>
                      <div class="kd-btns">
                        <span class="kd-cta">Open account →</span>
                        <span class="kd-ghost">Live sandbox</span>
                      </div>
                      <div class="kd-trust">
                        <span><b>$14.2B</b> volume</span>
                        <span>·</span>
                        <span><b>42ms</b> settlement</span>
                        <span>·</span>
                        <span>FDIC up to $25M</span>
                      </div>
                    </div>

                    <div class="kd-card">
                      <div class="kc-top">
                        <div>
                          <span class="kc-label">Net Cashflow · USD</span>
                          <strong class="kc-val">$248,920.40</strong>
                        </div>
                        <span class="kc-up">▲ +18.4%</span>
                      </div>

                      <div class="kc-chart">
                        {#each BARS_DESKTOP as bar (bar.label)}
                          <div class="kc-col">
                            <div class="kc-bar-wrap"><i class:hi={bar.hi} style:height="{bar.height}%"></i></div>
                            <span>{bar.label}</span>
                          </div>
                        {/each}
                      </div>

                      <div class="kc-list">
                        {#each TRANSFERS as tx (tx.name)}
                          <div class="kc-tx">
                            <div>
                              <b>{tx.name}</b>
                              <span>{tx.meta}</span>
                            </div>
                            <strong class:credit={tx.credit}>{tx.amount}</strong>
                          </div>
                        {/each}
                      </div>
                    </div>
                  </div>

                  <div class="kd-stats">
                    <div><b>$4.2B+</b><span>Annual treasury volume</span></div>
                    <div><b>18,400+</b><span>High-growth companies</span></div>
                    <div><b>5.15%</b><span>Automated T-Bill yield</span></div>
                    <div><b>99.99%</b><span>Settlement uptime</span></div>
                  </div>

                  <div class="kd-section">
                    <div class="ks-head">
                      <h5>Built for multi-entity finance</h5>
                      <span>Automated treasury rules across 40+ currencies</span>
                    </div>
                    <div class="ks-grid">
                      <div class="ks-item">
                        <b>5.15% Treasury Yield</b>
                        <span>Idle USD sweeps automatically into T-Bills with daily liquidity.</span>
                      </div>
                      <div class="ks-item">
                        <b>Virtual Corporate Cards</b>
                        <span>Issue vendor-locked cards with per-seat budgets in one click.</span>
                      </div>
                      <div class="ks-item">
                        <b>Real-time NetSuite Sync</b>
                        <span>Reconcile invoices, receipts, and payroll journals automatically.</span>
                      </div>
                    </div>
                  </div>

                  <div class="kd-plans">
                    <div class="ks-head">
                      <h5>Transparent pricing</h5>
                      <span>No hidden FX spreads or wire fees</span>
                    </div>
                    <div class="kp-grid">
                      <div class="kp-tier">
                        <em>Startup</em>
                        <strong>$0 <small>/ mo</small></strong>
                        <span>Up to 10 virtual cards &amp; ACH</span>
                      </div>
                      <div class="kp-tier dark">
                        <em>Growth</em>
                        <strong>$49 <small>/ mo</small></strong>
                        <span>Multi-currency treasury &amp; ERP sync</span>
                      </div>
                      <div class="kp-tier">
                        <em>Enterprise</em>
                        <strong>Custom</strong>
                        <span>Dedicated entities &amp; SLA support</span>
                      </div>
                    </div>
                  </div>

                  <div class="kd-security">
                    <div class="ks-head">
                      <h5>Bank-grade security by default</h5>
                      <span>Audited controls for treasury teams</span>
                    </div>
                    <div class="ksec-grid">
                      <div class="ksec-item">
                        <b>SOC2 Type II</b>
                        <span>Continuous third-party audits and role-based approvals.</span>
                      </div>
                      <div class="ksec-item">
                        <b>FDIC up to $25M</b>
                        <span>Sweep networks across partner US depository banks.</span>
                      </div>
                    </div>
                  </div>

                  <div class="kd-foot">
                    <strong>Ready to move off legacy banking?</strong>
                    <span class="kd-cta">Start free →</span>
                  </div>
                </div>
              </Scaled>
            </div>
          </div>

          <div class="frame phone">
            <span class="frame-head"><span>Phone 390</span><em class="ok">synced</em></span>
            <div class="scaled-slot phone-slot">
              <Scaled width={360} height={1480} fit={Fit.Width}>
                <div class="kova-phone">
                  <div class="kp-nav">
                    <span class="kd-brand"><i class="kd-mark"></i>KOVA</span>
                    <span class="kp-menu"><i></i><i></i></span>
                  </div>

                  <div class="kp-body">
                    <span class="kd-pill sm"><i class="kd-dot"></i>TREASURY OS</span>
                    <h4>Modern finance for fast teams.</h4>
                    <span class="kd-cta full">Open account →</span>

                    <div class="kd-card sm">
                      <div class="kc-top">
                        <div>
                          <span class="kc-label">Net Cashflow</span>
                          <strong class="kc-val sm">$248,920</strong>
                        </div>
                        <span class="kc-up">+18.4%</span>
                      </div>
                      <div class="kp-bars">
                        {#each BARS_PHONE as height, index (index)}
                          <i class:hi={index >= 3} style:height="{height}%"></i>
                        {/each}
                      </div>
                      <div class="kc-tx sm">
                        <b>Stripe Payout</b>
                        <strong class="credit">+$38,400</strong>
                      </div>
                    </div>

                    <div class="kp-metrics">
                      <div><b>$4.2B+</b><span>Volume</span></div>
                      <div><b>5.15%</b><span>T-Bill yield</span></div>
                    </div>

                    <div class="kp-stack">
                      <div class="ks-item">
                        <b>5.15% Treasury Yield</b>
                        <span>Daily liquidity in US T-Bills.</span>
                      </div>
                      <div class="ks-item">
                        <b>Virtual Team Cards</b>
                        <span>Per-vendor spend limits built in.</span>
                      </div>
                      <div class="ks-item">
                        <b>SOC2 Type II</b>
                        <span>FDIC insured up to $25M.</span>
                      </div>
                    </div>

                    <div class="kp-tier dark">
                      <em>Growth plan</em>
                      <strong>$49 <small>/ mo</small></strong>
                      <span>Multi-currency treasury &amp; ERP sync</span>
                    </div>

                    <div class="kp-tier">
                      <em>Startup plan</em>
                      <strong>$0 <small>/ mo</small></strong>
                      <span>Up to 10 virtual cards &amp; ACH</span>
                    </div>
                  </div>

                  <div class="kd-foot phone-foot">
                    <strong>Move off legacy banking.</strong>
                    <span class="kd-cta full">Start free →</span>
                  </div>
                </div>
              </Scaled>
            </div>
          </div>
        </div>
      </div>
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
    display: flex;
    height: 500px;
    overflow: hidden;
    border-radius: 12px;
    background: var(--vscode-editor-background);
    color: var(--ui-text);
    font-family: var(--vscode-font-family);
    font-size: var(--ui-text-md);
    box-shadow: 0 28px 72px rgba(0, 0, 0, 0.65);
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
    height: 100%;
    grid-template-rows: 42px minmax(0, 1fr);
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
    flex: 1 1 130px;
    align-items: center;
    gap: 4px;
    min-width: 90px;
    max-width: 230px;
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
    min-height: 0;
    overflow: hidden;
  }

  .chat {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    height: 100%;
    background: var(--ui-panel);
  }

  .chat :global([data-testid='ai-panel']) {
    flex: 1;
    min-height: 0;
    height: 100%;
    padding-bottom: 10px;
  }

  .chat :global(.dock) {
    flex: none;
    margin-top: auto;
  }

  .chat :global([data-testid='ai-thread']) {
    gap: 8px;
    padding-top: 8px;
    padding-bottom: 8px;
  }

  .chat :global([data-testid='chat-footer']) {
    display: none;
  }

  .preview {
    display: none;
    grid-template-columns: 380px 144px;
    align-items: stretch;
    gap: 14px;
    padding: 16px 14px 0;
    overflow: hidden;
    border-left: 1px solid var(--ui-divider);
    background-color: var(--ui-canvas-bg, #1c1c1c);
    background-image: radial-gradient(var(--ui-canvas-dot, rgba(255, 255, 255, 0.14)) 1px, transparent 1px);
    background-size: 18px 18px;
  }

  .frame {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    gap: 6px;
    min-width: 0;
    min-height: 0;
    height: 100%;
  }

  .frame-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 9.5px;
    color: rgba(255, 255, 255, 0.58);
  }

  .ok {
    padding: 1px 6px;
    border-radius: 999px;
    background: rgba(47, 107, 255, 0.22);
    color: #8ab0ff;
    font-style: normal;
  }

  .scaled-slot {
    position: relative;
    overflow: hidden;
    border-radius: 10px 10px 0 0;
    box-shadow: 0 22px 52px rgba(0, 0, 0, 0.5);
  }

  .desktop-slot,
  .phone-slot {
    width: 100%;
    height: 100%;
  }

  .kova-desktop,
  .kova-phone {
    width: 100%;
    min-height: 100%;
    display: flex;
    flex-direction: column;
    background: #fbfbfd;
    color: #111318;
    font-family: -apple-system, BlinkMacSystemFont, 'Inter', sans-serif;
    text-align: left;
  }

  .kd-nav,
  .kp-nav {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16px 28px;
    border-bottom: 1px solid rgba(17, 19, 24, 0.07);
  }

  .kp-nav {
    padding: 16px 22px;
  }

  .kd-brand {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    font-size: 18px;
    font-weight: 800;
    letter-spacing: 0.08em;
    color: #111318;
  }

  .kd-mark {
    width: 22px;
    height: 22px;
    border-radius: 6px;
    background: linear-gradient(135deg, #2f6bff 0%, #0ea5e9 100%);
  }

  .kd-links {
    display: flex;
    gap: 20px;
    font-size: 13px;
    font-weight: 500;
    color: #5b6170;
  }

  .kd-actions {
    display: flex;
    align-items: center;
    gap: 14px;
    font-size: 13.5px;
    font-weight: 600;
  }

  .kd-login {
    color: #5b6170;
  }

  .kd-start {
    padding: 8px 16px;
    border-radius: 999px;
    background: #111318;
    color: #fff;
  }

  .kd-hero {
    display: grid;
    flex: none;
    grid-template-columns: 1.05fr 0.95fr;
    gap: 28px;
    align-items: center;
    padding: 32px 28px 36px;
  }

  .kd-copy {
    display: grid;
    justify-items: start;
    gap: 16px;
  }

  .kd-pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 6px 12px;
    border: 1px solid rgba(47, 107, 255, 0.22);
    border-radius: 999px;
    background: #eef3ff;
    font-size: 11px;
    font-weight: 600;
    color: #2457d6;
  }

  .kd-pill.sm {
    font-size: 10.5px;
    padding: 5px 10px;
  }

  .kd-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #2f6bff;
  }

  .kova-desktop h4 {
    margin: 0;
    font-size: 42px;
    font-weight: 700;
    letter-spacing: -0.045em;
    line-height: 0.98;
    color: #111318;
  }

  .kova-phone h4 {
    margin: 0;
    font-size: 32px;
    font-weight: 700;
    letter-spacing: -0.04em;
    line-height: 1.02;
    color: #111318;
  }

  .kd-copy p {
    margin: 0;
    font-size: 16px;
    line-height: 1.48;
    color: #5b6170;
    max-width: 34ch;
  }

  .kd-btns {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-top: 6px;
  }

  .kd-cta {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 13px 24px;
    border-radius: 999px;
    background: #2f6bff;
    color: #fff;
    font-size: 15px;
    font-weight: 600;
    box-shadow: 0 12px 28px rgba(47, 107, 255, 0.34);
  }

  .kd-cta.full {
    width: 100%;
    padding: 13px 20px;
  }

  .kd-ghost {
    padding: 12px 20px;
    border: 1px solid rgba(17, 19, 24, 0.14);
    border-radius: 999px;
    background: #fff;
    font-size: 14.5px;
    font-weight: 500;
    color: #2b303a;
  }

  .kd-trust {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: 10px;
    padding-top: 16px;
    border-top: 1px solid rgba(17, 19, 24, 0.08);
    font-size: 12.5px;
    color: #6b7280;
  }

  .kd-trust b {
    color: #111318;
    font-weight: 700;
  }

  .kd-card {
    display: grid;
    gap: 18px;
    padding: 24px;
    border-radius: 18px;
    background: #181818;
    color: #f4f6fb;
    box-shadow: 0 24px 56px rgba(17, 19, 24, 0.22);
  }

  .kd-card.sm {
    gap: 12px;
    padding: 16px;
    border-radius: 14px;
  }

  .kc-top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }

  .kc-label {
    display: block;
    font-size: 12px;
    color: rgba(244, 246, 251, 0.56);
  }

  .kc-val {
    display: block;
    margin-top: 4px;
    font-size: 32px;
    font-weight: 700;
    letter-spacing: -0.04em;
    font-variant-numeric: tabular-nums;
    color: #fff;
  }

  .kc-val.sm {
    font-size: 24px;
  }

  .kc-up {
    padding: 4px 10px;
    border-radius: 999px;
    background: rgba(16, 185, 129, 0.18);
    color: #34d399;
    font-size: 11.5px;
    font-weight: 600;
  }

  .kc-chart {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 10px;
    height: 112px;
  }

  .kc-col {
    display: grid;
    grid-template-rows: 1fr auto;
    gap: 6px;
    text-align: center;
  }

  .kc-col span {
    font-size: 10px;
    color: rgba(244, 246, 251, 0.44);
  }

  .kc-bar-wrap {
    display: flex;
    align-items: flex-end;
    height: 100%;
  }

  .kc-bar-wrap i,
  .kp-bars i {
    display: block;
    width: 100%;
    border-radius: 4px 4px 0 0;
    background: rgba(255, 255, 255, 0.16);
  }

  .kc-bar-wrap i.hi,
  .kp-bars i.hi {
    background: linear-gradient(180deg, #4b84ff 0%, #2457d6 100%);
  }

  .kc-list {
    display: grid;
    gap: 8px;
    padding-top: 14px;
    border-top: 1px solid rgba(255, 255, 255, 0.08);
  }

  .kc-tx {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    font-size: 12.5px;
  }

  .kc-tx b {
    display: block;
    font-weight: 600;
    color: #fff;
  }

  .kc-tx span {
    font-size: 11px;
    color: rgba(244, 246, 251, 0.46);
  }

  .kc-tx strong {
    font-size: 12.5px;
    color: rgba(244, 246, 251, 0.78);
  }

  .kc-tx strong.credit {
    color: #34d399;
  }

  .kc-tx.sm {
    padding-top: 10px;
    border-top: 1px solid rgba(255, 255, 255, 0.08);
    font-size: 12px;
  }

  .kp-menu {
    display: grid;
    gap: 4px;
  }

  .kp-menu i {
    width: 18px;
    height: 2px;
    border-radius: 999px;
    background: #111318;
  }

  .kp-body {
    display: grid;
    gap: 14px;
    padding: 20px 22px;
  }

  .kp-bars {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    align-items: end;
    gap: 8px;
    height: 52px;
  }

  .kd-section {
    display: grid;
    gap: 18px;
    padding: 32px 28px;
    border-top: 1px solid rgba(17, 19, 24, 0.08);
    background: #f4f5f8;
  }

  .ks-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
  }

  .ks-head h5 {
    margin: 0;
    font-size: 26px;
    font-weight: 700;
    letter-spacing: -0.04em;
    color: #111318;
  }

  .ks-head span {
    font-size: 13px;
    color: #555c69;
  }

  .ks-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 14px;
  }

  .ks-item {
    display: grid;
    gap: 6px;
    padding: 18px;
    border: 1px solid rgba(17, 19, 24, 0.07);
    border-radius: 12px;
    background: #fff;
  }

  .ks-item b {
    font-size: 15px;
    font-weight: 600;
    color: #111318;
  }

  .ks-item span {
    font-size: 13px;
    line-height: 1.45;
    color: #555c69;
  }

  .kd-stats {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 14px;
    padding: 24px 28px;
    border-top: 1px solid rgba(17, 19, 24, 0.08);
    background: #fff;
  }

  .kd-stats b {
    display: block;
    font-size: 26px;
    font-weight: 700;
    letter-spacing: -0.04em;
    color: #111318;
  }

  .kd-stats span {
    display: block;
    margin-top: 3px;
    font-size: 12px;
    color: #5b6170;
  }

  .kd-plans {
    display: grid;
    gap: 18px;
    padding: 32px 28px;
    border-top: 1px solid rgba(17, 19, 24, 0.08);
    background: #fbfbfd;
  }

  .kp-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 14px;
  }

  .kp-tier {
    display: grid;
    gap: 6px;
    padding: 20px;
    border: 1px solid rgba(17, 19, 24, 0.08);
    border-radius: 14px;
    background: #fff;
    color: #111318;
  }

  .kp-tier.dark {
    border-color: #181818;
    background: #181818;
    color: #fff;
  }

  .kp-tier em {
    font-style: normal;
    font-size: 12px;
    font-weight: 600;
    color: #2f6bff;
  }

  .kp-tier.dark em {
    color: #8ab0ff;
  }

  .kp-tier strong {
    font-size: 28px;
    font-weight: 700;
    letter-spacing: -0.04em;
  }

  .kp-tier strong small {
    font-size: 12px;
    font-weight: 500;
    opacity: 0.6;
  }

  .kp-tier span {
    font-size: 12.5px;
    color: #5b6170;
  }

  .kp-tier.dark span {
    color: rgba(255, 255, 255, 0.72);
  }

  .kd-security {
    display: grid;
    gap: 16px;
    padding: 32px 28px;
    border-top: 1px solid rgba(17, 19, 24, 0.08);
    background: #f4f5f8;
  }

  .ksec-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 14px;
  }

  .ksec-item {
    display: grid;
    gap: 5px;
    padding: 16px 18px;
    border: 1px solid rgba(17, 19, 24, 0.08);
    border-radius: 12px;
    background: #fff;
  }

  .ksec-item b {
    font-size: 14.5px;
    font-weight: 600;
    color: #111318;
  }

  .ksec-item span {
    font-size: 12.5px;
    line-height: 1.45;
    color: #555c69;
  }

  .kp-metrics {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }

  .kp-metrics div {
    padding: 12px 14px;
    border: 1px solid rgba(17, 19, 24, 0.08);
    border-radius: 10px;
    background: #fff;
  }

  .kp-metrics b {
    display: block;
    font-size: 20px;
    font-weight: 700;
    letter-spacing: -0.03em;
    color: #111318;
  }

  .kp-metrics span {
    font-size: 11px;
    color: #5b6170;
  }

  .kd-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: auto;
    padding: 32px 28px;
    background: #181818;
    color: #fff;
  }

  .kd-foot.phone-foot {
    flex-direction: column;
    align-items: stretch;
    gap: 12px;
    padding: 24px 22px;
    text-align: center;
  }

  .kd-foot strong {
    font-size: 22px;
    font-weight: 600;
    letter-spacing: -0.03em;
  }

  .kp-stack {
    display: grid;
    gap: 12px;
  }

  @container design (min-width: 480px) {
    .nav-btns,
    .share-wrap {
      display: inline-flex;
    }

    .workspace {
      grid-template-columns: 268px minmax(0, 1fr);
    }

    .preview {
      display: grid;
    }
  }

  @container design (min-width: 480px) {
    .box {
      padding: 28px 0 28px 28px;
    }

    .rail-wrap {
      display: flex;
    }

    .editor {
      width: calc(100% + 220px);
      min-height: 0;
      height: 100%;
      border-radius: 12px 0 0 12px;
    }

    .workspace {
      grid-template-columns: 296px minmax(0, 1fr);
    }

    .preview {
      grid-template-columns: 420px 154px;
    }
  }
</style>
