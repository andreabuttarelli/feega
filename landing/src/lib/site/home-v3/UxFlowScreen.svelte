<script lang="ts">
  export type FlowScreenKind =
    | 'welcome'
    | 'workspace'
    | 'plan'
    | 'checkout'
    | 'invite'
    | 'ready'
    | 'cli-init'
    | 'providers'
    | 'relay-env'
    | 'connect-apps'
    | 'mobile-preview'
    | 'pr-shipped';

  let { kind, phone = false }: { kind: FlowScreenKind; phone?: boolean } = $props();
</script>

<div class="mock" class:phone>
  {#if phone}
    <div class="p-status" aria-hidden="true">
      <span>9:41</span>
      <i class="notch"></i>
      <span class="sig"><i></i><i></i><i></i></span>
    </div>
  {:else}
    <div class="d-bar" aria-hidden="true">
      <span class="dots"><i></i><i></i><i></i></span>
      <span class="addr">app.feega.dev/{kind}</span>
    </div>
  {/if}

  <div class="body">
    {#if kind === 'welcome'}
      <span class="badge blue">LUMEN MOBILE</span>
      <strong>Plan every day in seconds.</strong>
      <p>Calendar, tasks, and deep work synced across devices.</p>
      <span class="btn primary">Continue with email</span>
      <span class="btn ghost">Use passkey</span>
    {:else if kind === 'workspace'}
      <span class="step">STEP 2 OF 4</span>
      <strong>Create your workspace</strong>
      <div class="field"><span>Studio name</span><b>Kova Design</b></div>
      <div class="chips">
        <span class="on">Product</span>
        <span>Agency</span>
        <span>Eng</span>
      </div>
      <span class="btn primary">Continue →</span>
    {:else if kind === 'plan'}
      <span class="step">CHOOSE PLAN</span>
      <div class="plan-card">
        <div class="pl-top"><b>Team Pro</b><span class="tag-up">-20%</span></div>
        <div class="pl-price">$15 <em>/ seat</em></div>
        <div class="pl-row">✓ Live multiplayer links</div>
        <div class="pl-row">✓ E2E remote relay</div>
      </div>
      <span class="btn primary">Select Pro</span>
    {:else if kind === 'checkout'}
      <span class="step">CHECKOUT</span>
      <div class="pay-apple"> Pay</div>
      <div class="field"><span>Card</span><b>•••• 4242</b></div>
      <div class="sum"><span>3 seats · Monthly</span><b>$45</b></div>
      <span class="btn primary">Pay $45</span>
    {:else if kind === 'invite'}
      <span class="step">INVITE TEAM</span>
      <strong>Bring collaborators</strong>
      <div class="list">
        <div class="row"><i class="av a1">S</i><span>sofia@kova.io</span><em>Editor</em></div>
        <div class="row"><i class="av a2">M</i><span>marco@kova.io</span><em>Admin</em></div>
        <div class="row"><i class="av a3">L</i><span>luca@kova.io</span><em>Client</em></div>
      </div>
      <span class="btn primary">Send 3 invites</span>
    {:else if kind === 'ready'}
      <div class="ok-ring">✓</div>
      <strong>Workspace live</strong>
      <p>3 teammates invited and synced on desktop &amp; mobile.</p>
      <span class="btn primary">Open editor →</span>
    {:else if kind === 'cli-init'}
      <div class="term">
        <div class="t-line"><em class="o">$</em> npx feega init</div>
        <div class="t-line ok">✓ detected SvelteKit + Vite 5</div>
        <div class="t-line ok">✓ added feega-source-map plugin</div>
        <div class="t-line ok">✓ local studio ready on :5173</div>
      </div>
    {:else if kind === 'providers'}
      <div class="d-head"><b>Connect your AI provider</b><span class="tag-ok">0 markup</span></div>
      <div class="prov-grid">
        <span class="prov on">Claude <em>ready</em></span>
        <span class="prov on">Codex <em>ready</em></span>
        <span class="prov">Gemini <em>oauth</em></span>
        <span class="prov">OpenCode <em>local</em></span>
      </div>
    {:else if kind === 'relay-env'}
      <div class="d-head"><b>Self-host relay config</b><span class="tag-err">missing key</span></div>
      <div class="env-list">
        <div class="env-row"><span>RELAY_HOST</span><b>relay.kova.io</b></div>
        <div class="env-row err"><span>RELAY_E2E_KEY</span><b>not set</b></div>
        <div class="env-row"><span>ALLOWED_ORIGINS</span><b>*.kova.io</b></div>
      </div>
    {:else if kind === 'connect-apps'}
      <div class="d-head"><b>Proactive agent connectors</b><span class="tag-ok">3 active</span></div>
      <div class="conn-grid">
        <div class="conn"><b>PostHog</b><span>funnels</span><i class="sw on"></i></div>
        <div class="conn"><b>GitHub</b><span>PRs &amp; diffs</span><i class="sw on"></i></div>
        <div class="conn"><b>Linear</b><span>issues</span><i class="sw on"></i></div>
      </div>
    {:else if kind === 'mobile-preview'}
      <div class="live-pill"><i class="ld"></i>E2E relay · live</div>
      <div class="mp-card">
        <span class="badge orange">LIVE PREVIEW</span>
        <strong>Start free</strong>
        <p>Hero button updated on Phone 390.</p>
        <span class="btn primary">Start free →</span>
      </div>
      <div class="mp-foot"><span>studio-mac</span><em>12ms</em></div>
    {:else if kind === 'pr-shipped'}
      <div class="d-head"><b>PR #148 merged to dev</b><span class="tag-ok">+172%</span></div>
      <div class="pr-diff">
        <div class="diff-del">- border-bottom: 1px solid #dcd6ca;</div>
        <div class="diff-add">+ background: #2f6bff; border-radius: 999px;</div>
      </div>
      <div class="pr-foot"><span>✓ 3 flows verified</span><span>Deployed 14s ago</span></div>
    {/if}
  </div>
</div>

<style>
  .mock {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    overflow: hidden;
    border-radius: inherit;
    background: #141519;
    color: #f0eee9;
    font-family: var(--sx-font);
    text-align: left;
  }

  .mock.phone {
    background: #fbfaf7;
    color: #151412;
  }

  .p-status {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 7px 12px 5px;
    font-size: 9px;
    font-weight: 700;
    color: #151412;
  }

  .notch {
    width: 34px;
    height: 8px;
    border-radius: 999px;
    background: #151412;
  }

  .sig {
    display: flex;
    align-items: flex-end;
    gap: 1.5px;
  }

  .sig i {
    width: 2.5px;
    border-radius: 1px;
    background: #151412;
  }

  .sig i:nth-child(1) { height: 4px; }
  .sig i:nth-child(2) { height: 6px; }
  .sig i:nth-child(3) { height: 8px; }

  .d-bar {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 12px;
    background: #1b1c22;
  }

  .dots {
    display: flex;
    gap: 4px;
  }

  .dots i {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.22);
  }

  .addr {
    font-family: 'Fragment Mono', ui-monospace, monospace;
    font-size: 9.5px;
    color: rgba(240, 238, 233, 0.54);
  }

  .body {
    display: flex;
    flex: 1;
    flex-direction: column;
    justify-content: center;
    gap: 8px;
    padding: 12px 13px;
    min-height: 0;
  }

  .mock.phone .body {
    padding: 10px 12px 14px;
    gap: 7px;
  }

  .badge {
    width: max-content;
    padding: 2px 6px;
    border-radius: 999px;
    font-family: 'Fragment Mono', ui-monospace, monospace;
    font-size: 7.5px;
    font-weight: 600;
  }

  .badge.blue {
    background: #eef3ff;
    color: #2f6bff;
  }

  .badge.orange {
    background: #fff0e8;
    color: #ff5100;
  }

  .step {
    font-family: 'Fragment Mono', ui-monospace, monospace;
    font-size: 7.5px;
    letter-spacing: 0.06em;
    color: #8a8378;
  }

  strong {
    font-size: 14px;
    font-weight: 600;
    letter-spacing: -0.03em;
    line-height: 1.12;
  }

  p {
    margin: 0;
    font-size: 9.5px;
    line-height: 1.38;
    color: #6c665d;
  }

  .btn {
    display: grid;
    place-items: center;
    height: 25px;
    border-radius: 999px;
    font-size: 9.5px;
    font-weight: 600;
  }

  .btn.primary {
    margin-top: auto;
    background: #2f6bff;
    color: #fff;
  }

  .btn.ghost {
    border: 1px solid rgba(21, 20, 18, 0.14);
    color: #403c36;
  }

  .field {
    display: grid;
    gap: 2px;
    padding: 6px 8px;
    border-radius: 7px;
    background: #f0ece4;
    font-size: 8px;
    color: #7c756b;
  }

  .field b {
    font-size: 10px;
    color: #151412;
  }

  .chips {
    display: flex;
    gap: 4px;
  }

  .chips span {
    padding: 3px 7px;
    border-radius: 999px;
    background: #f0ece4;
    font-size: 8.5px;
    color: #6b655c;
  }

  .chips .on {
    background: #151412;
    color: #fff;
  }

  .plan-card {
    display: grid;
    gap: 4px;
    padding: 9px;
    border-radius: 9px;
    background: #151412;
    color: #faf8f4;
  }

  .pl-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 10px;
  }

  .tag-up {
    padding: 1px 5px;
    border-radius: 999px;
    background: rgba(255, 81, 0, 0.25);
    color: #ff8a57;
    font-family: 'Fragment Mono', ui-monospace, monospace;
    font-size: 7.5px;
  }

  .pl-price {
    font-size: 18px;
    font-weight: 700;
    letter-spacing: -0.04em;
  }

  .pl-price em {
    font-style: normal;
    font-size: 8.5px;
    font-weight: 400;
    color: #a69f93;
  }

  .pl-row {
    font-size: 8.5px;
    color: #d6d0c6;
  }

  .pay-apple {
    display: grid;
    place-items: center;
    height: 24px;
    border-radius: 7px;
    background: #151412;
    color: #fff;
    font-size: 10px;
    font-weight: 600;
  }

  .sum {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 9px;
    color: #6b655c;
  }

  .sum b {
    font-size: 11px;
    color: #151412;
  }

  .list {
    display: grid;
    gap: 5px;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 6px;
    border-radius: 7px;
    background: #f0ece4;
    font-size: 8px;
  }

  .row span {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row em {
    font-style: normal;
    font-size: 7.5px;
    color: #7c756b;
  }

  .av {
    display: grid;
    place-items: center;
    width: 15px;
    height: 15px;
    border-radius: 50%;
    font-style: normal;
    font-size: 8px;
    font-weight: 700;
    color: #fff;
  }

  .a1 { background: #2f6bff; }
  .a2 { background: #ff5100; }
  .a3 { background: #0f766e; }

  .ok-ring {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    background: #eef3ff;
    color: #2f6bff;
    font-size: 16px;
    font-weight: 700;
  }

  .term {
    display: grid;
    gap: 6px;
    padding: 12px;
    border-radius: 9px;
    background: #0d0e11;
    font-family: 'Fragment Mono', ui-monospace, monospace;
    font-size: 10.5px;
  }

  .t-line .o {
    font-style: normal;
    color: #ff5100;
  }

  .t-line.ok {
    color: #4ade80;
  }

  .d-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 12px;
  }

  .tag-ok,
  .tag-err {
    padding: 2px 7px;
    border-radius: 999px;
    font-family: 'Fragment Mono', ui-monospace, monospace;
    font-size: 9px;
  }

  .tag-ok {
    background: rgba(47, 107, 255, 0.22);
    color: #8ab0ff;
  }

  .tag-err {
    background: rgba(255, 81, 0, 0.22);
    color: #ff7a45;
  }

  .prov-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 7px;
  }

  .prov {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 9px 10px;
    border-radius: 8px;
    background: #1d1f26;
    font-size: 11px;
    font-weight: 500;
  }

  .prov em {
    font-style: normal;
    font-family: 'Fragment Mono', ui-monospace, monospace;
    font-size: 9px;
    color: rgba(240, 238, 233, 0.45);
  }

  .prov.on em {
    color: #4ade80;
  }

  .env-list {
    display: grid;
    gap: 6px;
  }

  .env-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 7px 10px;
    border-radius: 7px;
    background: #1d1f26;
    font-family: 'Fragment Mono', ui-monospace, monospace;
    font-size: 9.5px;
    color: rgba(240, 238, 233, 0.65);
  }

  .env-row b {
    color: #f0eee9;
  }

  .env-row.err {
    background: rgba(255, 81, 0, 0.16);
  }

  .env-row.err b {
    color: #ff7a45;
  }

  .conn-grid {
    display: grid;
    gap: 6px;
  }

  .conn {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 7px 10px;
    border-radius: 8px;
    background: #1d1f26;
    font-size: 11px;
  }

  .conn span {
    flex: 1;
    font-family: 'Fragment Mono', ui-monospace, monospace;
    font-size: 9px;
    color: rgba(240, 238, 233, 0.48);
  }

  .sw {
    width: 22px;
    height: 12px;
    border-radius: 999px;
    background: #2f6bff;
  }

  .live-pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    width: max-content;
    padding: 2px 7px;
    border-radius: 999px;
    background: #151412;
    color: #faf8f4;
    font-family: 'Fragment Mono', ui-monospace, monospace;
    font-size: 7.5px;
  }

  .ld {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #ff5100;
  }

  .mp-card {
    display: grid;
    gap: 6px;
    padding: 10px;
    border-radius: 10px;
    background: #fff;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.08);
  }

  .mp-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: auto;
    font-family: 'Fragment Mono', ui-monospace, monospace;
    font-size: 8px;
    color: #8a8378;
  }

  .mp-foot em {
    font-style: normal;
    color: #2f6bff;
  }

  .pr-diff {
    display: grid;
    gap: 4px;
    padding: 9px 10px;
    border-radius: 8px;
    background: #0d0e11;
    font-family: 'Fragment Mono', ui-monospace, monospace;
    font-size: 9.5px;
  }

  .diff-del {
    color: #f87171;
  }

  .diff-add {
    color: #4ade80;
  }

  .pr-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-family: 'Fragment Mono', ui-monospace, monospace;
    font-size: 9.5px;
    color: rgba(240, 238, 233, 0.56);
  }
</style>
