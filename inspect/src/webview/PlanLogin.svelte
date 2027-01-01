<script lang="ts">
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import Check from '@lucide/svelte/icons/check';
  import X from '@lucide/svelte/icons/x';
  import { PlanState, PlanWay, type PlanProvider, type PlanRow } from '../plan-login';
  import { ACP_LOGOS, AGENT_LOGOS, LOGO_IDS, type AgentLogo } from './agent-logos';
  import Dialog from './Dialog.svelte';

  type Props = {
    rows: PlanRow[];
    onstart: (agent: string) => void;
    oncode: (agent: string, code: string, provider?: string) => void;
    oncancel: (agent: string) => void;
    onleave: (agent: string, provider?: string) => void;
    onclose: () => void;
  };

  let { rows, onstart, oncode, oncancel, onleave, onclose }: Props = $props();

  const BUSY_STATES = new Set<PlanState>([
    PlanState.Opening,
    PlanState.Waiting,
    PlanState.Checking,
    PlanState.Failed
  ]);

  const CANCEL_STATES = new Set<PlanState>([
    PlanState.Opening,
    PlanState.Waiting,
    PlanState.Checking,
    PlanState.Failed
  ]);

  let chosen = $state<string | null>(null);
  let pickedProvider = $state<string | null>(null);
  let leavingProvider = $state<string | null>(null);
  let code = $state('');
  let copied = $state(false);

  const canPaste = typeof navigator !== 'undefined' && typeof navigator.clipboard?.readText === 'function';
  const busy = $derived(rows.find((row) => BUSY_STATES.has(row.state)));
  const picked = $derived(chosen === null ? undefined : rows.find((row) => row.agent === chosen));
  const active = $derived(busy ?? (picked?.state === PlanState.In ? picked : undefined));
  const title = $derived(resolveTitle(active));
  const canSubmit = $derived(Boolean(code.trim()));
  const activeProvider = $derived(pickedProvider ? active?.providers?.find((item) => item.id === pickedProvider) : undefined);
  const confirmProvider = $derived(leavingProvider ? active?.providers?.find((item) => item.id === leavingProvider) : undefined);

  $effect(() => {
    if (active?.state !== PlanState.Waiting) {
      clearProvider();
    }
  });

  function connectedNames(providers: PlanProvider[] | undefined): string {
    return (providers ?? []).filter((item) => item.connected).map((item) => item.label).join(', ');
  }

  function resolveTitle(row: PlanRow | undefined): string {
    if (!row) {
      return 'use your own plan';
    }
    if (row.state === PlanState.In) {
      return 'you are in';
    }

    return `sign in to ${row.label}`;
  }

  function logoOf(agent: string): AgentLogo | null {
    const id = LOGO_IDS[agent];
    if (id) {
      return AGENT_LOGOS[id];
    }

    return ACP_LOGOS[agent] ?? null;
  }

  function clearCode(): void {
    code = '';
    copied = false;
  }

  function clearProvider(): void {
    pickedProvider = null;
    leavingProvider = null;
  }

  function startFlow(agent: string): void {
    clearCode();
    clearProvider();
    chosen = agent;
    onstart(agent);
  }

  function leaveFlow(agent: string, provider?: string): void {
    if (!provider && chosen === agent) {
      chosen = null;
    }
    clearProvider();
    if (provider) {
      onleave(agent, provider);
      return;
    }
    onleave(agent);
  }

  function cancelFlow(agent: string): void {
    clearCode();
    clearProvider();
    chosen = null;
    oncancel(agent);
  }

  function pickProvider(item: PlanProvider): void {
    clearCode();
    if (item.connected) {
      leavingProvider = item.id;
      return;
    }
    pickedProvider = item.id;
  }

  function close(): void {
    const cancelAgent = active && CANCEL_STATES.has(active.state) ? active.agent : null;
    clearCode();
    clearProvider();
    chosen = null;
    if (cancelAgent) {
      oncancel(cancelAgent);
    }
    onclose();
  }

  function onSubmit(event: SubmitEvent): void {
    event.preventDefault();
    if (!active || !canSubmit) {
      return;
    }

    const sent = code.trim();
    const agent = active.agent;
    const provider = activeProvider?.id;
    clearCode();
    if (provider) {
      oncode(agent, sent, provider);
      return;
    }
    oncode(agent, sent);
  }

  async function pasteCode(): Promise<void> {
    if (!canPaste) {
      return;
    }

    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        code = text.trim();
      }
    } catch {
      return;
    }
  }

  async function copyCode(text: string): Promise<void> {
    if (typeof navigator === 'undefined' || typeof navigator.clipboard?.writeText !== 'function') {
      return;
    }

    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      copied = false;
    }
  }
</script>

{#snippet waiting(text: string, testid: string)}
  <p class="waiting" role="status" data-testid={testid}><span class="turning"><LoaderCircle size={20} /></span>{text}</p>
{/snippet}

<div class="plan-shell">
  <Dialog label={title} testid="plan-login" onescape={close} onclose={close}>
    {#if !active}
      <div class="card">
        <header>
          <h1>{title}</h1>
          <p class="lead">Sign in once. It stays on this project's computer in the Cloud, Feega does not save it.</p>
        </header>

        <div class="rows">
          {#each rows as row (row.agent)}
            {@const logo = logoOf(row.agent)}
            <div class="row" data-testid="plan-login-row-{row.agent}">
              <div class="agent">
                {#if logo}
                  <svg class="logo" viewBox={logo.viewBox} aria-hidden="true">
                    <path d={logo.path} />
                  </svg>
                {/if}
                <span class="name">{row.label}</span>
              </div>

              <div class="actions">
                {#if row.state === PlanState.In}
                  <span class="status-in" data-testid="plan-login-status-{row.agent}">{connectedNames(row.providers) || 'signed in'}</span>
                  {#if row.providers}
                    <button
                      type="button"
                      class="row-btn"
                      onclick={() => startFlow(row.agent)}
                      data-testid="plan-login-add-{row.agent}"
                    >
                      add another provider
                    </button>
                  {/if}
                  <button
                    type="button"
                    class="row-btn"
                    onclick={() => leaveFlow(row.agent)}
                    data-testid="plan-login-leave-{row.agent}"
                  >
                    sign out
                  </button>
                {:else}
                  <button
                    type="button"
                    class="row-btn primary"
                    onclick={() => startFlow(row.agent)}
                    data-testid="plan-login-start-{row.agent}"
                  >
                    sign in
                  </button>
                {/if}
              </div>
            </div>
          {/each}
        </div>

        <button type="button" class="close" aria-label="Close" onclick={close} data-testid="plan-login-close">
          <X size={16} />
        </button>
      </div>
    {:else if active.state === PlanState.Opening}
      <div class="card">
        <header>
          <h1>{title}</h1>
        </header>

        {@render waiting(`Getting ${active.label} ready. The first time takes about 20 seconds.`, 'plan-login-opening')}

        <footer>
          <button
            type="button"
            class="quiet"
            onclick={() => cancelFlow(active.agent)}
            data-testid="plan-login-cancel"
          >
            cancel
          </button>
        </footer>

        <button type="button" class="close" aria-label="Close" onclick={close} data-testid="plan-login-close">
          <X size={16} />
        </button>
      </div>
    {:else if active.state === PlanState.Checking}
      <div class="card">
        <header>
          <h1>{title}</h1>
        </header>

        {@render waiting('Checking your sign-in.', 'plan-login-checking')}

        <footer>
          <button
            type="button"
            class="quiet"
            onclick={() => cancelFlow(active.agent)}
            data-testid="plan-login-cancel"
          >
            cancel
          </button>
        </footer>

        <button type="button" class="close" aria-label="Close" onclick={close} data-testid="plan-login-close">
          <X size={16} />
        </button>
      </div>
    {:else if active.state === PlanState.In}
      <div class="card">
        <header>
          <h1>{title}</h1>
          {#if connectedNames(active.providers)}
            <p class="lead">{connectedNames(active.providers)}</p>
          {/if}
        </header>

        <footer>
          {#if active.providers}
            <button type="button" class="row-btn" onclick={() => startFlow(active.agent)} data-testid="plan-login-add-more">
              add another provider
            </button>
          {/if}
          <button type="button" class="btn" onclick={close} data-testid="plan-login-in-start">
            start
          </button>
        </footer>

        <button type="button" class="close" aria-label="Close" onclick={close} data-testid="plan-login-close">
          <X size={16} />
        </button>
      </div>
    {:else if active.state === PlanState.Failed}
      <div class="card">
        <header>
          <h1>{title}</h1>
        </header>

        <p class="problem" role="alert" data-testid="plan-login-problem">
          {active.problem ?? 'Sign-in failed.'}
        </p>

        <footer>
          <button
            type="button"
            class="btn"
            onclick={() => startFlow(active.agent)}
            data-testid="plan-login-retry"
          >
            try again
          </button>
        </footer>

        <button type="button" class="close" aria-label="Close" onclick={close} data-testid="plan-login-close">
          <X size={16} />
        </button>
      </div>
    {:else if active.way === PlanWay.ShowCode}
      <div class="card">
        <header>
          <h1>{title}</h1>
        </header>

        <div class="step">
          <span class="step-label">1. Copy this code</span>
          <div class="code-box">
            <span class="code-value" data-testid="plan-login-show-code">{active.code ?? ''}</span>
            <button
              type="button"
              class="inline-btn"
              onclick={() => copyCode(active.code ?? '')}
              data-testid="plan-login-copy"
            >
              {copied ? 'copied' : 'copy'}
            </button>
          </div>
        </div>

        <div class="step">
          <span class="step-label">2. Open the sign-in page</span>
          {#if active.url}
            <a
              class="btn link-btn"
              href={active.url}
              target="_blank"
              rel="noreferrer"
              data-testid="plan-login-open-link"
            >
              open the sign-in page
            </a>
          {/if}
        </div>

        <footer>
          <p class="hint" data-testid="plan-login-auto-close">This closes by itself when you are in.</p>
          <button
            type="button"
            class="quiet"
            onclick={() => cancelFlow(active.agent)}
            data-testid="plan-login-cancel"
          >
            cancel
          </button>
        </footer>

        <button type="button" class="close" aria-label="Close" onclick={close} data-testid="plan-login-close">
          <X size={16} />
        </button>
      </div>
    {:else if active.way === PlanWay.Key && active.providers && confirmProvider}
      <div class="card">
        <header>
          <h1>Disconnect {confirmProvider.label}?</h1>
        </header>

        <footer>
          <button
            type="button"
            class="btn"
            onclick={() => leaveFlow(active.agent, confirmProvider.id)}
            data-testid="opencode-disconnect-confirm"
          >
            disconnect
          </button>
          <button
            type="button"
            class="quiet"
            onclick={() => (leavingProvider = null)}
            data-testid="opencode-disconnect-keep"
          >
            keep
          </button>
        </footer>

        <button type="button" class="close" aria-label="Close" onclick={close} data-testid="plan-login-close">
          <X size={16} />
        </button>
      </div>
    {:else if active.way === PlanWay.Key && active.providers && activeProvider}
      <form class="card" onsubmit={onSubmit}>
        <header>
          <h1>sign in to {activeProvider.label}</h1>
        </header>

        <div class="step">
          <span class="step-label">1. Get your key</span>
          <a
            class="btn link-btn"
            href={activeProvider.url}
            target="_blank"
            rel="noreferrer"
            data-testid="plan-login-open-link"
          >
            get your key
          </a>
        </div>

        <label class="step">
          <span class="step-label">2. Paste your key here</span>
          <div class="field-row">
            <input
              type="password"
              autocomplete="off"
              autocapitalize="off"
              spellcheck="false"
              placeholder="paste your key here"
              bind:value={code}
              data-testid="plan-login-code"
            />
            {#if canPaste}
              <button
                type="button"
                class="inline-btn"
                onclick={pasteCode}
                data-testid="plan-login-paste"
              >
                paste
              </button>
            {/if}
          </div>
        </label>

        {#if active.problem}
          <p class="problem" role="alert" data-testid="plan-login-problem">
            {active.problem}
          </p>
        {/if}

        <footer>
          <button
            type="submit"
            class="btn"
            class:off={!canSubmit}
            disabled={!canSubmit}
            data-testid="plan-login-done"
          >
            done
          </button>
          <button
            type="button"
            class="quiet"
            onclick={() => (clearCode(), (pickedProvider = null))}
            data-testid="opencode-other-providers"
          >
            other providers
          </button>
          <button
            type="button"
            class="quiet"
            onclick={() => cancelFlow(active.agent)}
            data-testid="plan-login-cancel"
          >
            cancel
          </button>
        </footer>

        <button type="button" class="close" aria-label="Close" onclick={close} data-testid="plan-login-close">
          <X size={16} />
        </button>
      </form>
    {:else if active.way === PlanWay.Key && active.providers}
      <div class="card">
        <header>
          <h1>{title}</h1>
          <p class="lead">Choose a provider to connect.</p>
        </header>

        <div class="rows provider-list">
          {#each active.providers as item (item.id)}
            <button
              type="button"
              class="row provider-row"
              onclick={() => pickProvider(item)}
              data-testid="opencode-provider-{item.id}"
            >
              <span class="name">{item.label}</span>
              <span class="actions">
                {#if item.connected}
                  <span class="status-in">connected</span>
                  <Check size={16} />
                {:else}
                  <span class="status-in">connect</span>
                {/if}
              </span>
            </button>
          {/each}
        </div>

        {#if active.problem}
          <p class="problem" role="alert" data-testid="plan-login-problem">
            {active.problem}
          </p>
        {/if}

        <footer>
          <button
            type="button"
            class="quiet"
            onclick={() => cancelFlow(active.agent)}
            data-testid="plan-login-cancel"
          >
            cancel
          </button>
        </footer>

        <button type="button" class="close" aria-label="Close" onclick={close} data-testid="plan-login-close">
          <X size={16} />
        </button>
      </div>
    {:else if active.way === PlanWay.Key}
      <form class="card" onsubmit={onSubmit}>
        <header>
          <h1>{title}</h1>
        </header>

        <div class="step">
          <span class="step-label">1. Get your key on opencode.ai</span>
          {#if active.url}
            <a
              class="btn link-btn"
              href={active.url}
              target="_blank"
              rel="noreferrer"
              data-testid="plan-login-open-link"
            >
              get your key
            </a>
          {/if}
        </div>

        <label class="step">
          <span class="step-label">2. Paste your key here</span>
          <div class="field-row">
            <input
              type="password"
              autocomplete="off"
              autocapitalize="off"
              spellcheck="false"
              placeholder="paste your key here"
              bind:value={code}
              data-testid="plan-login-code"
            />
            {#if canPaste}
              <button
                type="button"
                class="inline-btn"
                onclick={pasteCode}
                data-testid="plan-login-paste"
              >
                paste
              </button>
            {/if}
          </div>
        </label>

        {#if active.problem}
          <p class="problem" role="alert" data-testid="plan-login-problem">
            {active.problem}
          </p>
        {/if}

        <footer>
          <button
            type="submit"
            class="btn"
            class:off={!canSubmit}
            disabled={!canSubmit}
            data-testid="plan-login-done"
          >
            done
          </button>
          <button
            type="button"
            class="quiet"
            onclick={() => cancelFlow(active.agent)}
            data-testid="plan-login-cancel"
          >
            cancel
          </button>
        </footer>

        <button type="button" class="close" aria-label="Close" onclick={close} data-testid="plan-login-close">
          <X size={16} />
        </button>
      </form>
    {:else}
      <form class="card" onsubmit={onSubmit}>
        <header>
          <h1>{title}</h1>
        </header>

        <div class="step">
          <span class="step-label">1. Open the sign-in page</span>
          {#if active.url}
            <a
              class="btn link-btn"
              href={active.url}
              target="_blank"
              rel="noreferrer"
              data-testid="plan-login-open-link"
            >
              open the sign-in page
            </a>
          {/if}
        </div>

        <label class="step">
          <span class="step-label">2. Paste the code here</span>
          <div class="field-row">
            <input
              type="text"
              autocomplete="off"
              autocapitalize="off"
              spellcheck="false"
              placeholder="paste the code here"
              bind:value={code}
              data-testid="plan-login-code"
            />
            {#if canPaste}
              <button
                type="button"
                class="inline-btn"
                onclick={pasteCode}
                data-testid="plan-login-paste"
              >
                paste
              </button>
            {/if}
          </div>
        </label>

        {#if active.problem}
          <p class="problem" role="alert" data-testid="plan-login-problem">
            {active.problem}
          </p>
        {/if}

        <footer>
          <button
            type="submit"
            class="btn"
            class:off={!canSubmit}
            disabled={!canSubmit}
            data-testid="plan-login-done"
          >
            done
          </button>
          <button
            type="button"
            class="quiet"
            onclick={() => cancelFlow(active.agent)}
            data-testid="plan-login-cancel"
          >
            cancel
          </button>
        </footer>

        <button type="button" class="close" aria-label="Close" onclick={close} data-testid="plan-login-close">
          <X size={16} />
        </button>
      </form>
    {/if}
  </Dialog>
</div>

<style>
  .plan-shell :global(.box) {
    width: min(520px, 100%);
    padding: 0;
    gap: 0;
    border-radius: 24px;
    overflow: hidden;
  }

  .card {
    position: relative;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 20px;
    padding: 40px;
    background: var(--ui-panel, #191919);
    color: var(--ui-text, #f1efe9);
  }

  .close {
    position: absolute;
    top: 22px;
    right: 22px;
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--ui-surface, rgb(255 255 255 / 0.08));
    color: var(--ui-muted, #a8a49c);
    cursor: pointer;
  }

  header {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  h1 {
    margin: 0;
    padding-right: 48px;
    font-size: 38px;
    font-weight: 500;
    line-height: 1.02;
    letter-spacing: -0.045em;
  }

  .lead {
    margin: 0;
    max-width: 400px;
    color: var(--ui-muted, #a8a49c);
    font-size: 15px;
    line-height: 1.45;
  }

  .waiting {
    display: flex;
    align-items: center;
    gap: 12px;
    margin: 0;
    color: var(--ui-text, #f1efe9);
    font-size: 16px;
    line-height: 1.4;
  }

  .turning {
    display: grid;
    flex: none;
    color: var(--ui-accent, #ff5100);
    animation: turn 900ms linear infinite;
  }

  @keyframes turn {
    to {
      transform: rotate(1turn);
    }
  }

  .rows {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .provider-list {
    max-height: 320px;
    overflow-y: auto;
  }

  .provider-row {
    color: var(--ui-text, #f1efe9);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .row {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    min-height: 56px;
    padding: 10px 14px;
    border: 1px solid var(--ui-border, #3a3a3a);
    border-radius: 14px;
    background: var(--ui-bg, #111);
  }

  .agent {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .logo {
    flex: none;
    width: 20px;
    height: 20px;
    fill: currentColor;
  }

  .name {
    font-size: 16px;
    font-weight: 500;
    letter-spacing: -0.02em;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 10px;
    flex: none;
  }

  .status-in {
    color: var(--ui-muted, #a8a49c);
    font-size: 14px;
  }

  .row-btn {
    min-height: 44px;
    padding: 0 16px;
    border: 1px solid var(--ui-border, #3a3a3a);
    border-radius: 22px;
    background: transparent;
    color: var(--ui-text, #f1efe9);
    font: inherit;
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
  }

  .row-btn.primary {
    border: 0;
    background: var(--ui-accent, #ff5100);
    color: #fff;
  }

  .step {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .step-label {
    font-size: 14px;
    font-weight: 500;
    color: var(--ui-muted, #a8a49c);
  }

  .field-row {
    display: flex;
    align-items: stretch;
    gap: 8px;
  }

  .field-row input {
    box-sizing: border-box;
    flex: 1;
    min-width: 0;
    height: 48px;
    padding: 0 16px;
    border: 1px solid var(--ui-border, #3a3a3a);
    border-radius: 14px;
    background: var(--ui-bg, #111);
    color: var(--ui-text, #f1efe9);
    font: inherit;
    font-size: 16px;
  }

  .code-box {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 14px;
    border: 1px solid var(--ui-border, #3a3a3a);
    border-radius: 14px;
    background: var(--ui-bg, #111);
  }

  .code-value {
    font-family: var(--ui-mono, ui-monospace, monospace);
    font-size: 28px;
    font-weight: 600;
    letter-spacing: 0.08em;
    user-select: all;
    word-break: break-all;
  }

  .inline-btn {
    flex: none;
    min-width: 68px;
    min-height: 44px;
    padding: 0 16px;
    border: 1px solid var(--ui-border, #3a3a3a);
    border-radius: 14px;
    background: var(--ui-surface, rgb(255 255 255 / 0.08));
    color: var(--ui-text, #f1efe9);
    font: inherit;
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
  }

  .hint {
    margin: 0;
    color: var(--ui-muted, #9a968e);
    font-size: 13px;
    line-height: 1.35;
    text-align: center;
  }

  .quiet {
    min-height: 44px;
    padding: 0 12px;
    border: 0;
    background: transparent;
    color: var(--ui-muted, #a8a49c);
    font: inherit;
    font-size: 14px;
    cursor: pointer;
  }

  .problem {
    margin: 0;
    color: #ff453a;
    font-size: 14px;
    line-height: 1.4;
  }

  footer {
    display: flex;
    flex-direction: column;
    gap: 12px;
    align-items: center;
  }

  .btn {
    box-sizing: border-box;
    width: 100%;
    height: 52px;
    min-height: 44px;
    padding: 0 26px;
    border: 0;
    border-radius: 26px;
    background: var(--ui-accent, #ff5100);
    color: #fff;
    font: inherit;
    font-size: 17px;
    font-weight: 500;
    letter-spacing: -0.02em;
    cursor: pointer;
  }

  .link-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 1px solid var(--ui-border, #3a3a3a);
    background: var(--ui-surface, rgb(255 255 255 / 0.08));
    color: var(--ui-text, #f1efe9);
    text-decoration: none;
  }

  .btn.off {
    background: var(--ui-surface, #2a2a2a);
    color: var(--ui-muted, #77736b);
    cursor: default;
  }

  @media (max-width: 600px) {
    .card {
      padding: 28px 20px;
    }

    h1 {
      font-size: 30px;
    }

    .close {
      top: 16px;
      right: 16px;
      width: 44px;
      height: 44px;
    }
  }
</style>
