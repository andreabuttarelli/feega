<script lang="ts">
  import { tick } from 'svelte';
  import { Popover } from 'bits-ui';
  import { Gate, HANDOFF_DOCS, INTRO, Item, STUDIO_LABEL, StudioState, canHandoff, canInvite, parseEmails, submitLabel, type Handoff, type Menu } from './handoff-menu';

  export type HandoffMenuProps = {
    menu: Menu;
    onshow: () => void;
    onsignin: () => void;
    oninvite: (handoff: Handoff) => void;
    onstudio: () => void;
    onagent: (prompt: string) => void;
    oncopy: (text: string) => void;
    ondocs: (url: string) => void;
    anchor: HTMLElement | null;
    panel?: boolean;
  };

  let { menu, onshow, onsignin, oninvite, onstudio, onagent, oncopy, ondocs, anchor, panel = false }: HandoffMenuProps = $props();

  let open = $state(false);
  let typed = $state<string | null>(null);
  let emails = $state('');
  let upload = $state(true);
  let manual = $state(false);
  let siteInput = $state<HTMLInputElement | null>(null);
  let emailInput = $state<HTMLInputElement | null>(null);

  const site = $derived(typed ?? menu.site ?? '');
  const ready = $derived(menu.items[Item.Invite] === Gate.Open);
  const target = $derived({ site: ready ? (menu.site ?? '') : site, emails });
  const invalid = $derived(parseEmails(emails).invalid);

  const EDGE_PX = 12;
  const PANEL_TOP_PX = 44;
  const corner = { getBoundingClientRect: () => new DOMRect(window.innerWidth - EDGE_PX, PANEL_TOP_PX, 0, 0) };

  export const reveal = () => {
    open = true;
    manual = false;
    onshow();
  };

  async function focusFirstEmpty(event: Event) {
    event.preventDefault();
    await tick();
    const first = siteInput && !site.trim() ? siteInput : emailInput;
    first?.focus();
  }

  function send(handoff: Handoff) {
    oninvite(handoff);
    emails = '';
    open = false;
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!canHandoff(target)) {
      return;
    }
    send({ site: target.site.trim(), emails, uploadKeys: upload && menu.keyNames.length > 0 });
  }

  function invite(event: SubmitEvent) {
    event.preventDefault();
    if (!canInvite(target)) {
      return;
    }
    send({ site: target.site.trim(), emails, uploadKeys: false });
  }
</script>

<Popover.Root bind:open onOpenChange={(next) => { manual = false; next && onshow(); }}>
  <Popover.Portal>
    <Popover.Content class={panel ? 'review-popover handoff-panel' : 'review-popover'} side={panel ? 'bottom' : 'right'} align="end" sideOffset={8} customAnchor={panel ? corner : anchor} onOpenAutoFocus={focusFirstEmpty} data-testid="handoff-popover">
      <div class="head">
        <h3>Handoff</h3>
        <span class="status" class:on={menu.studio === StudioState.Ready} data-testid="handoff-studio-state">{STUDIO_LABEL[menu.studio]}</span>
      </div>
      {#if menu.steps.length}
        <ol class="steps" data-testid="handoff-steps">
          {#each menu.steps as step}<li>{step}</li>{/each}
        </ol>
      {:else}
        <p class="note" data-testid="handoff-intro">{INTRO}</p>
      {/if}
      {#if menu.note}
        <p class="lead" data-testid="handoff-note">{menu.note}</p>
      {/if}

      {#if menu.items[Item.SignIn] === Gate.Open}
        <button type="button" class="primary" data-testid="handoff-signin" onclick={onsignin}>Sign in</button>
      {/if}

      {#if menu.items[Item.Agent] === Gate.Open}
        <button type="button" class="primary" data-testid="handoff-agent" onclick={() => { onagent(menu.prompt); open = false; }}>Ask your agent to set it up</button>
        <button type="button" class="link" data-testid="handoff-copy-prompt" onclick={() => { oncopy(menu.prompt); open = false; }}>Copy prompt for your external agent</button>
        {#if menu.studio === StudioState.NotSetUp}<button type="button" class="secondary" aria-expanded={manual} data-testid="handoff-manual" onclick={() => (manual = !manual)}>Set it up myself</button>{/if}
      {/if}

      {#if menu.items[Item.Setup] === Gate.Open && manual}
        <form onsubmit={submit} data-testid="handoff-form">
          <label>
            Where is your site online?
            <input type="text" inputmode="url" placeholder="yoursite.com" value={site} oninput={(event) => (typed = event.currentTarget.value)} bind:this={siteInput} data-testid="handoff-site" />
            <span class="help">The public address people visit, e.g. yoursite.com or yoursite.vercel.app</span>
            <span class="help" data-testid="handoff-site-help">{menu.siteHint}</span>
          </label>
          {#if menu.choices.length}
            <div class="choices" data-testid="handoff-choices">
              {#each menu.choices as choice}
                <button type="button" class="choice" class:on={site === choice.origin} onclick={() => (typed = choice.origin)}>{choice.origin} <span>{choice.source}</span></button>
              {/each}
            </div>
          {/if}
          <label>
            Client emails (optional)
            <input type="text" placeholder="name@client.com, other@client.com" bind:value={emails} bind:this={emailInput} data-testid="handoff-email" />
            {#if invalid.length}<span class="help bad" data-testid="handoff-email-invalid">Not an email: {invalid.join(', ')}</span>{/if}
          </label>
          {#if menu.keyNames.length}
            <label class="check"><input type="checkbox" bind:checked={upload} data-testid="handoff-keys" /><span>Upload {menu.keyNames.join(', ')} from .env, encrypted. Your client never sees them.</span></label>
          {/if}
          <button type="submit" class="primary" disabled={!canHandoff(target)} data-testid="handoff-setup">{submitLabel(emails)}</button>
          <p class="foot">Feega adds one line to your site and uses your team's GitHub. Your client gets an email to sign in.</p>
        </form>
      {/if}

      {#if menu.link}
        <div class="share-link" data-testid="handoff-link">
          <span>{menu.link}</span>
          <button type="button" class="secondary" data-testid="handoff-copy-link" onclick={() => oncopy(menu.link!)}>Copy link</button>
        </div>
      {/if}

      {#if menu.items[Item.Recheck] === Gate.Open}
        <button type="button" class="secondary" data-testid="handoff-recheck" onclick={onshow}>Check again</button>
      {/if}

      {#if menu.items[Item.Rerun] === Gate.Open && menu.site}
        <button type="button" class="secondary" data-testid="handoff-rerun" onclick={() => send({ site: menu.site ?? '', emails: '', uploadKeys: false })}>Run setup again</button>
      {/if}

      {#if menu.items[Item.OpenStudio] === Gate.Open}
        <button type="button" class="secondary" data-testid="handoff-studio" onclick={() => { onstudio(); open = false; }}>Open in Studio</button>
      {/if}

      <button type="button" class="link" data-testid="handoff-docs" onclick={() => ondocs(HANDOFF_DOCS)}>How Handoff works</button>

      {#if ready}
        <form onsubmit={invite} data-testid="handoff-invite-form">
          <label>
            Invite someone else
            <input type="text" placeholder="name@client.com, other@client.com" bind:value={emails} bind:this={emailInput} data-testid="handoff-email" />
            {#if invalid.length}<span class="help bad" data-testid="handoff-email-invalid">Not an email: {invalid.join(', ')}</span>{/if}
          </label>
          <button type="submit" class="secondary" disabled={!canInvite(target)} data-testid="handoff-invite">Send invite</button>
        </form>
      {/if}
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>

<style>
  :global(.review-popover.handoff-panel) {
    --ui-input: #1f1f1f;
    --ui-input-hover: var(--sh-raised);
    --ui-text: #f1efe9;
    --ui-text-2: #b9b4aa;
    --ui-text-3: #8b877f;
    --ui-orange: var(--sh-warm);
    --ui-divider: transparent;
    --ui-radius-sm: 18px;
    box-sizing: border-box;
    width: 320px;
    max-height: calc(100vh - 64px);
    overflow-y: auto;
    padding: 16px;
    border: 0;
    border-radius: var(--sh-r-menu);
    background: var(--sh-card);
    box-shadow: var(--sh-shadow);
    color: var(--ui-text);
    font-family: 'Feega Layout', system-ui, sans-serif;
    text-transform: lowercase;
  }

  :global(.handoff-panel button) {
    text-transform: lowercase;
  }

  :global(.handoff-panel input) {
    text-transform: none;
  }

  .share-link {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px;
    border-radius: var(--ui-radius-sm);
    background: rgba(255, 255, 255, 0.05);
    font-size: 12px;
  }

  .share-link span {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  h3 {
    margin: 0;
    font-size: var(--ui-text-sm);
    font-weight: 600;
  }

  p {
    margin: 0;
    line-height: 1.45;
  }

  .note {
    color: var(--ui-text-2);
  }

  .status {
    padding: 1px 8px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-weight: 600;
  }

  .status.on {
    background: #30d158;
    color: #04210e;
  }

  .lead {
    font-weight: 500;
  }

  form {
    display: grid;
    gap: 10px;
  }

  label {
    display: grid;
    gap: 4px;
    font-size: var(--ui-text-xs);
    font-weight: 500;
    color: var(--ui-text-2);
  }

  input {
    height: 30px;
    padding: 0 8px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  .help,
  .foot {
    margin: 0;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    font-weight: 400;
    line-height: 1.4;
  }

  .help.bad {
    color: #ff453a;
  }

  .check {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    font-weight: 400;
  }

  .check input {
    height: auto;
    margin-top: 2px;
  }

  .primary,
  .secondary {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 36px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    font: inherit;
    font-size: var(--ui-text-sm);
    font-weight: 500;
    cursor: pointer;
  }

  .primary {
    background: var(--ui-accent);
    color: #fff;
  }

  button:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .secondary {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .steps {
    margin: 0;
    padding-left: 18px;
    display: grid;
    gap: 4px;
    line-height: 1.45;
  }


  .choices {
    display: grid;
    gap: 4px;
  }

  .choice {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 8px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-sm);
    background: transparent;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .choice span {
    color: var(--ui-text-3);
  }

  .choice.on {
    border-color: var(--ui-accent);
  }

  .link {
    justify-self: start;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    text-decoration: underline;
    cursor: pointer;
  }
</style>
