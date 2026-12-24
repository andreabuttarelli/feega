<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import Check from '@lucide/svelte/icons/check';
  import Share2 from '@lucide/svelte/icons/share-2';
  import ShareUp from '@lucide/svelte/icons/share';
  import X from '@lucide/svelte/icons/x';
  import { avatarUrlOf, isGuest } from '../../../packages/share-protocol/src/visitor';
  import type { OrgRole } from '../../../src/lib/org-roles';
  import type { InviteResult } from '../host/onboarding-profile';
  import type { PhoneRow, PhoneState } from '../host/phone-port';
  import { AccountState, ToView, type ViewMessage } from '../messages';
  import { app as inApp } from './app-mode';
  import { parseEmails } from './handoff-menu';
  import PersonFace from './PersonFace.svelte';
  import { portal } from './portal';
  import { seenLine } from './phone-view';
  import { PhoneStage, Right, SWITCH_WORDS, Switch, Who, codeClock, codeExpired, codeLeftMs, connectedLine, invitedRows, otherRight, phoneStageOf, qrPxOf, rightOf, rightsOf, sheetOf, switchOf, teamRoleOf, visitorRoleOf } from './share-panel';
  import { ShareLook } from './share-menu';
  import { holdOpen } from './open-panels';
  import { qrOf } from './share-qr';
  import { CopyState, PopoverState, copyFlash, openedBy, popoverOf } from './share-view';
  import type { VisitorRole } from '../../../packages/share-protocol/src/frame';

  type ShareView = Extract<ViewMessage, { kind: ToView.Share }>;

  export type SharePanelProps = {
    look?: ShareLook;
    testid?: string | null;
    share: ShareView | null;
    account: AccountState;
    pairing: { state: PhoneState; link?: string; phones: PhoneRow[] } | null;
    canInvite: boolean;
    roles: readonly OrgRole[];
    invited: readonly InviteResult[] | null;
    anchor?: HTMLElement | null;
    onshow: () => void;
    onpair: () => void;
    onpairremove: (id: string) => void;
    onstart: (name: string) => Promise<unknown>;
    onstop: () => Promise<unknown>;
    onkick: (userId: string) => void;
    onrole: (userId: string, role: VisitorRole) => void;
    oninvite: (emails: string, role: string) => void;
    onsignin: () => void;
  };

  let { look = ShareLook.Label, testid = 'share-button', share, account, pairing, canInvite, roles, invited, anchor = $bindable(null), onshow, onpair, onpairremove, onstart, onstop, onkick, onrole, oninvite, onsignin }: SharePanelProps = $props();

  const TICK_MS = 1000;

  let open = $state(false);
  let who = $state<Who>(Who.Other);
  let sheet = $state(false);
  let now = $state(Date.now());
  let shownAt = $state(Date.now());
  let renewed = $state(false);
  let baseline = $state<number | null>(null);
  let confirming = $state(false);
  let busy = $state(false);
  let copied = $state(CopyState.Idle);
  let emails = $state('');
  let chosen = $state<Right | null>(null);

  const flash = copyFlash((state) => (copied = state));
  onDestroy(flash.stop);

  export const reveal = () => {
    open = true;
  };

  const view = $derived(popoverOf(share, account));
  const gate = $derived(switchOf(view.state));
  const live = $derived(view.state === PopoverState.Live && share !== null);
  const stage = $derived(phoneStageOf(pairing));
  const phones = $derived(pairing?.phones ?? []);
  const rights = $derived(rightsOf(roles));
  const right = $derived(chosen && rights.includes(chosen) ? chosen : (rights[rights.length - 1] ?? null));
  const showing = $derived(stage === PhoneStage.Hidden ? Who.Other : who);
  const qrSize = $derived(qrPxOf(sheet));
  const left = $derived(codeLeftMs(shownAt, now));
  const phoneCode = $derived(showing === Who.Phone && stage === PhoneStage.Code ? (pairing?.link ?? null) : null);
  const shownLink = $derived(showing === Who.Phone ? phoneCode : live ? (share?.url ?? null) : null);
  const qr = $derived(shownLink ? qrOf(shownLink) : null);
  const paired = $derived(baseline !== null && phones.length > baseline);
  const connected = $derived(connectedLine(live ? (share?.visitors.length ?? 0) : 0, phones.filter((phone) => seenLine(phone.lastUsedAt, now).live).length));
  const rows = $derived(invitedRows(invited));
  const parsed = $derived(parseEmails(emails));
  const canSend = $derived(canInvite && right !== null && parsed.valid.length > 0 && parsed.invalid.length === 0);
  const systemShare = $derived(Boolean(inApp) || (typeof navigator !== 'undefined' && typeof navigator.share === 'function'));

  $effect(() => {
    const check = () => (sheet = sheetOf(window.innerWidth));
    check();
    window.addEventListener('resize', check);

    return () => window.removeEventListener('resize', check);
  });

  $effect(() => {
    if (!open) {
      return;
    }

    const timer = setInterval(() => (now = Date.now()), TICK_MS);

    return () => clearInterval(timer);
  });

  $effect(() => {
    phoneCode;
    untrack(() => {
      renewed = false;
      shownAt = Date.now();
      now = shownAt;
    });
  });

  $effect(() => {
    if (open && phoneCode && baseline === null) {
      baseline = untrack(() => phones.length);
    }
  });

  $effect(() => {
    if (open && showing === Who.Phone && phoneCode && !paired && codeExpired(left) && !renewed) {
      renewed = true;
      onpair();
    }
  });

  $effect(() => {
    if (!open) {
      baseline = null;
      confirming = false;

      return;
    }

    untrack(() => {
      onshow();
      pairing && onpair();
    });
  });

  async function copyLink() {
    if (!share?.url) {
      return;
    }

    await navigator.clipboard?.writeText(share.url);
    flash.fire();
  }

  async function systemSend() {
    const url = share?.url;
    if (!url) {
      return;
    }

    if (inApp) {
      inApp.share(url);
      return;
    }

    await navigator.share({ url }).catch(() => undefined);
  }

  async function turnOn() {
    if (share?.notice && !confirming) {
      confirming = true;
      return;
    }

    confirming = false;
    busy = true;
    await onstart(share?.name || 'project').finally(() => (busy = false));
  }

  async function turnOff() {
    busy = true;
    await onstop().finally(() => (busy = false));
  }

  function flip() {
    if (gate === Switch.On) {
      void turnOff();
      return;
    }

    void turnOn();
  }

  function send() {
    if (!canSend || right === null) {
      return;
    }

    oninvite(parsed.valid.join(' '), teamRoleOf(right));
    emails = '';
  }

  let panelEl = $state<HTMLElement | null>(null);

  $effect(() => {
    if (!open) {
      return;
    }

    return holdOpen({ close: () => (open = false), inside: () => panelEl, ignore: () => [anchor] });
  });
</script>

<button type="button" class={look === ShareLook.Round ? 'phone-share' : look === ShareLook.Icon ? 'rail-share' : 'review-trigger'} aria-label="Share project" aria-expanded={open} data-testid={testid} bind:this={anchor} onclick={() => (open = !open)}>
  {#if look === ShareLook.Icon}<Share2 size={16} />{:else if look === ShareLook.Round}<ShareUp size={22} />{:else}Share{/if}
</button>

{#if open}
  <div use:portal class="share-layer" class:sheet data-testid="share-panel-layer">
    <button type="button" class="scrim" aria-label="Close" tabindex="-1" onclick={() => (open = false)}></button>
    <div class="share-panel" role="dialog" aria-label="Share" data-testid="share-panel" bind:this={panelEl}>
      <button type="button" class="close" aria-label="Close" data-testid="share-close" onclick={() => (open = false)}><X size={16} /></button>

      {#if sheet && systemShare && live}
        <button type="button" class="main sheet-first" data-testid="share-native" onclick={systemSend}>share the link</button>
      {/if}

      <section class="top">
        {#if stage !== PhoneStage.Hidden}
          <div class="seg" role="radiogroup" aria-label="Who is it for" data-testid="share-who">
            {#each [Who.Phone, Who.Other] as option (option)}
              <button type="button" role="radio" aria-checked={showing === option} class:on={showing === option} data-testid={`share-who-${option === Who.Phone ? 'phone' : 'other'}`} onclick={() => (who = option)}>{option}</button>
            {/each}
          </div>
        {/if}

        {#if qr && shownLink}
          <figure class="qr" data-testid="share-qr" style:--qr="{qrSize}px">
            <svg viewBox="0 0 {qr.size} {qr.size}" shape-rendering="crispEdges" role="img" aria-label="QR code"><path d={qr.path} /></svg>
          </figure>
        {:else}
          <div class="qr off" data-testid="share-qr-off" style:--qr="{qrSize}px"><span>{showing === Who.Phone ? SWITCH_WORDS.waiting : 'no link yet'}</span></div>
        {/if}

        {#if showing === Who.Phone}
          {#if paired}
            <p class="line ok" data-testid="share-paired"><Check size={16} />phone connected</p>
          {:else if stage === PhoneStage.Code}
            <p class="line" data-testid="share-code-left">works once. new code in <b>{codeClock(left)}</b></p>
          {:else if stage === PhoneStage.SignIn}
            <button type="button" class="main" data-testid="share-phone-signin" onclick={onsignin}>sign in</button>
          {:else if stage === PhoneStage.TurnOn}
            <button type="button" class="main" data-testid="share-phone-on" onclick={onpair}>turn on</button>
          {/if}
        {:else if live && share?.url}
          <button type="button" class="main" data-testid="share-copy" onclick={copyLink}>{copied === CopyState.Copied ? 'copied' : 'copy the link'}</button>
          {#if !sheet && systemShare}<button type="button" class="soft" data-testid="share-native" onclick={systemSend}>share</button>{/if}
        {/if}
      </section>

      <section class="people" data-testid="share-people">
        <h3>people</h3>

        {#if view.state === PopoverState.SignedOut}
          <p class="line" data-testid="share-signin-line">{SWITCH_WORDS.signIn}</p>
          <button type="button" class="main" data-testid="share-signin" disabled={account === AccountState.Waiting} onclick={onsignin}>{account === AccountState.Waiting ? 'waiting for the browser' : 'sign in'}</button>
        {:else if canInvite && rights.length > 0}
          {#if rights.length > 1}
            <div class="seg" role="radiogroup" aria-label="What they can do" data-testid="share-rights">
              {#each rights as option (option)}
                <button type="button" role="radio" aria-checked={right === option} class:on={right === option} data-testid={`share-right-${option === Right.Edit ? 'edit' : 'look'}`} onclick={() => (chosen = option)}>{option}</button>
              {/each}
            </div>
          {:else}
            <p class="line" data-testid="share-rights">{rights[0]}</p>
          {/if}
          <div class="invite">
            <input type="text" bind:value={emails} placeholder="emails, comma or space" aria-label="Emails" autocomplete="off" spellcheck="false" data-testid="share-emails" onkeydown={(event) => event.key === 'Enter' && send()} />
            <button type="button" class="main small" disabled={!canSend} data-testid="share-invite" onclick={send}>invite</button>
          </div>
          <p class="line" data-testid="share-invite-note">invited people join your team with this right</p>
          {#if parsed.invalid.length}<p class="line warn" data-testid="share-invalid">not an email: {parsed.invalid.join(', ')}</p>{/if}
        {:else}
          <p class="line" data-testid="share-no-invite">{SWITCH_WORDS.noInvite}</p>
        {/if}

        <ul class="list" data-testid="share-visitors">
          {#each live ? (share?.visitors ?? []) : [] as person (person.userId)}
            <li data-testid="share-person">
              <PersonFace name={person.name} image={avatarUrlOf(person.avatar)} />
              <span class="who">{person.name}{person.guest ? ' (guest)' : ''}</span>
              {#if isGuest(person.userId)}
                <span class="right">{rightOf(person.role)}</span>
              {:else}
                <button type="button" class="pill" data-testid="share-role" aria-label={`${otherRight(rightOf(person.role))} for ${person.name}`} onclick={() => onrole(person.userId, visitorRoleOf(otherRight(rightOf(person.role))))}>{rightOf(person.role)}</button>
              {/if}
              <button type="button" class="pill" aria-label={`Remove ${person.name}`} data-testid="share-kick" onclick={() => onkick(person.userId)}>remove</button>
            </li>
          {/each}
          {#each phones as phone (phone.id)}
            {@const seen = seenLine(phone.lastUsedAt, now)}
            <li data-testid="share-phone-row">
              <PersonFace name={phone.name} />
              <span class="who">{phone.name}<small>{seen.text}</small></span>
              <span class="right">owner</span>
              <button type="button" class="pill" aria-label={`Remove ${phone.name}`} data-testid="share-phone-remove" onclick={() => onpairremove(phone.id)}>remove</button>
            </li>
          {/each}
          {#each rows as row (row.email)}
            <li data-testid="share-invited" class:fail={!row.ok}>
              <PersonFace name={row.email} />
              <span class="who">{row.email}<small>{row.line}</small></span>
            </li>
          {/each}
          {#if !live && phones.length === 0 && rows.length === 0}<li class="empty">{SWITCH_WORDS.nobody}</li>{/if}
        </ul>
      </section>

      <section class="state" data-testid="share-state">
        {#if gate !== Switch.Hidden}
          <button type="button" role="switch" aria-checked={gate === Switch.On} class="switch" disabled={busy || gate === Switch.Starting} data-testid="share-switch" onclick={flip}>
            <span class="label">{SWITCH_WORDS.title}</span>
            <span class="track" class:on={gate === Switch.On}><i></i></span>
          </button>
          <p class="line" data-testid="share-meaning">{gate === Switch.On && share ? openedBy(share.visibility) : SWITCH_WORDS.off}</p>
          {#if showing === Who.Phone && stage === PhoneStage.Code}<p class="line" data-testid="share-phone-note">{SWITCH_WORDS.phone}</p>{/if}
          {#if confirming && share?.notice}
            <p class="line warn" data-testid="share-notice">sharing puts your dev server on the internet for the people you invite. every page, asset and file it serves is visible to them</p>
            <button type="button" class="main" data-testid="share-confirm" onclick={turnOn}>{SWITCH_WORDS.confirm}</button>
          {/if}
          {#if share?.error}<p class="line warn" data-testid="share-error">{share.error}</p>{/if}
          {#if connected}<p class="line ok" data-testid="share-connected"><i class="dot"></i>{connected}</p>{/if}
          {#if gate === Switch.On}<button type="button" class="stop" data-testid="share-stop" disabled={busy} onclick={turnOff}>{SWITCH_WORDS.stop}</button>{/if}
        {:else}
          <p class="line" data-testid="share-unavailable">sharing works from the feega extension and from npx feega</p>
        {/if}
      </section>
    </div>
  </div>
{/if}

<style>
  :global(.phone-share) {
    display: grid;
    place-items: center;
    flex: none;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    color: var(--ui-text);
  }

  .share-layer {
    --ui-input: #1f1f1f;
    --ui-input-hover: #2a2a2a;
    --ui-text: #f1efe9;
    --ui-text-2: #b9b4aa;
    --ui-text-3: #8b877f;
    --ui-orange: #ff5100;
    --ui-blue: #1f5eff;
    position: fixed;
    inset: 0;
    z-index: 2000;
    font-family: 'Feega Layout', system-ui, sans-serif;
    font-size: 16px;
    text-transform: lowercase;
  }

  .scrim {
    position: absolute;
    inset: 0;
    border: 0;
    background: transparent;
    cursor: default;
  }

  .sheet .scrim {
    background: rgb(0 0 0 / 0.5);
  }

  .share-panel {
    position: absolute;
    top: 52px;
    right: 12px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    box-sizing: border-box;
    width: 380px;
    max-height: calc(100vh - 64px);
    overflow-y: auto;
    padding: 16px;
    border-radius: 28px;
    background: #1c1c1c;
    box-shadow: 0 20px 60px rgb(0 0 0 / 0.5);
    color: var(--ui-text);
  }

  .sheet .share-panel {
    inset: auto 0 0 0;
    width: auto;
    max-height: 88vh;
    padding: 20px 16px max(20px, env(safe-area-inset-bottom));
    border-radius: 28px 28px 0 0;
  }

  .close {
    position: absolute;
    top: 12px;
    right: 12px;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: 16px;
    background: none;
    color: var(--ui-text-3);
    cursor: pointer;
  }

  section {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .top {
    align-items: center;
  }

  h3 {
    margin: 0;
    color: var(--ui-text-3);
    font-size: 16px;
    font-weight: 500;
  }

  .seg {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    gap: 4px;
    width: 100%;
    padding: 4px;
    border-radius: 24px;
    background: var(--ui-input);
  }

  .seg button {
    height: 40px;
    border: 0;
    border-radius: 20px;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    text-transform: lowercase;
    cursor: pointer;
  }

  .seg button.on {
    background: #2e2e2e;
    color: var(--ui-text);
  }

  .qr {
    display: grid;
    place-items: center;
    width: var(--qr);
    height: var(--qr);
    margin: 0;
    border-radius: 20px;
    background: #fff;
  }

  .qr svg {
    display: block;
    width: calc(var(--qr) - 32px);
    height: calc(var(--qr) - 32px);
    fill: #0a0a0a;
  }

  .qr.off {
    background: var(--ui-input);
    color: var(--ui-text-3);
    text-align: center;
  }

  .line {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    color: var(--ui-text-2);
    font-size: 16px;
    line-height: 1.35;
  }

  .top .line {
    justify-content: center;
    text-align: center;
  }

  .line b {
    color: var(--ui-text);
    font-weight: 500;
  }

  .ok {
    color: var(--ui-text);
  }

  .warn {
    color: #ffb199;
  }

  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--ui-blue);
  }

  .main {
    width: 100%;
    height: 48px;
    border: 0;
    border-radius: 24px;
    background: var(--ui-orange);
    color: #fff;
    font: inherit;
    font-weight: 500;
    text-transform: lowercase;
    cursor: pointer;
  }

  .main:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .main.small {
    flex: none;
    width: auto;
    padding: 0 20px;
  }

  .soft,
  .stop {
    height: 48px;
    border: 0;
    border-radius: 24px;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    text-transform: lowercase;
    cursor: pointer;
  }

  .soft {
    width: 100%;
  }

  .stop {
    background: var(--ui-orange);
    color: #fff;
  }

  .invite {
    display: flex;
    gap: 8px;
  }

  input {
    flex: 1;
    min-width: 0;
    height: 48px;
    padding: 0 16px;
    border: 0;
    border-radius: 24px;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    text-transform: none;
  }

  input::placeholder {
    color: var(--ui-text-3);
  }

  input:focus-visible {
    outline: 2px solid var(--ui-blue);
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .list li {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 48px;
  }

  .list li.empty {
    color: var(--ui-text-3);
  }

  .list li.fail small {
    color: #ffb199;
  }

  .list :global(.face) {
    width: 32px;
    height: 32px;
    font-size: 14px;
  }

  .who {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  small {
    color: var(--ui-text-3);
    font-size: 13px;
  }

  .right {
    color: var(--ui-text-3);
  }

  .pill {
    flex: none;
    height: 36px;
    padding: 0 14px;
    border: 0;
    border-radius: 18px;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    text-transform: lowercase;
    cursor: pointer;
  }

  .pill:hover {
    background: var(--ui-input-hover);
  }

  .switch {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 48px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-transform: lowercase;
    cursor: pointer;
  }

  .track {
    position: relative;
    width: 52px;
    height: 30px;
    border-radius: 15px;
    background: #3a3a3a;
    transition: background 0.18s;
  }

  .track i {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: #fff;
    transition: transform 0.18s;
  }

  .track.on {
    background: var(--ui-orange);
  }

  .track.on i {
    transform: translateX(22px);
  }

  .sheet-first {
    margin-top: 8px;
  }

  button:focus-visible {
    outline: 2px solid var(--ui-blue);
    outline-offset: 2px;
  }
</style>
