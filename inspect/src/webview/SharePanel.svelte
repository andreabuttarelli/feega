<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import Check from '@lucide/svelte/icons/check';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Share2 from '@lucide/svelte/icons/share-2';
  import ShareUp from '@lucide/svelte/icons/share';
  import X from '@lucide/svelte/icons/x';
  import type { VisitorRole } from '../../../packages/share-protocol/src/frame';
  import { avatarUrlOf, isGuest } from '../../../packages/share-protocol/src/visitor';
  import type { OrgRole } from '../../../src/lib/org-roles';
  import type { InviteResult } from '../host/onboarding-profile';
  import type { PhoneRow, PhoneState } from '../host/phone-port';
  import type { Team } from '../host/teams';
  import { AccountState, ToView, type ViewMessage } from '../messages';
  import { parseEmails } from './handoff-menu';
  import PersonFace from './PersonFace.svelte';
  import { seenLine } from './phone-view';
  import { holdOpen } from './open-panels';
  import { portal } from './portal';
  import { ShareLook } from './share-menu';
  import { Page, PhoneStage, Right, SWITCH_WORDS, Switch, codeClock, codeExpired, codeLeftMs, invitedRows, otherRight, phoneStageOf, qrPxOf, rightOf, rightsOf, sheetOf, switchOf, teamRoleOf, visitorRoleOf } from './share-panel';
  import { qrOf } from './share-qr';
  import { CopyState, PopoverState, copyFlash, popoverOf } from './share-view';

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
    teams: readonly Team[];
    onchooseteam: (id: string) => void;
    onmanageteam: () => void;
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

  let { look = ShareLook.Label, testid = 'share-button', share, account, pairing, canInvite, roles, invited, teams, onchooseteam, onmanageteam, anchor = $bindable(null), onshow, onpair, onpairremove, onstart, onstop, onkick, onrole, oninvite, onsignin }: SharePanelProps = $props();

  const TICK_MS = 1000;
  const REMOVE_CHOICE = 'remove';

  let open = $state(false);
  let page = $state<Page>(Page.Main);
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
  let inviting = $state(false);
  let removing = $state<string | null>(null);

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
  const right = $derived(chosen && rights.includes(chosen) ? chosen : (rights[0] ?? null));
  const qrSize = $derived(qrPxOf(sheet));
  const left = $derived(codeLeftMs(shownAt, now));
  const phoneCode = $derived(page === Page.Phone && stage === PhoneStage.Code ? (pairing?.link ?? null) : null);
  const shownLink = $derived(page === Page.Phone ? phoneCode : live ? (share?.url ?? null) : null);
  const qr = $derived(shownLink ? qrOf(shownLink) : null);
  const paired = $derived(baseline !== null && phones.length > baseline);
  const here = $derived(live ? (share?.visitors ?? []) : []);
  const activeTeam = $derived(teams.find((one) => one.active) ?? teams[0] ?? null);
  const rows = $derived(invitedRows(invited));
  const parsed = $derived(parseEmails(emails));
  const canSend = $derived(canInvite && right !== null && parsed.valid.length > 0 && parsed.invalid.length === 0);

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
    if (open && page === Page.Phone && phoneCode && !paired && codeExpired(left) && !renewed) {
      renewed = true;
      onpair();
    }
  });

  $effect(() => {
    if (!open) {
      page = Page.Main;
      removing = null;
      inviting = false;
      baseline = null;
      confirming = false;

      return;
    }

    untrack(() => onshow());
  });

  $effect(() => {
    if (open && page === Page.Phone) {
      untrack(() => pairing && onpair());
    }
  });

  async function copyLink() {
    if (!share?.url) {
      return;
    }

    await navigator.clipboard?.writeText(share.url);
    flash.fire();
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

  function send() {
    if (!canSend || right === null) {
      return;
    }

    oninvite(parsed.valid.join(' '), teamRoleOf(right));
    emails = '';
  }

  function choose(person: { userId: string; role: VisitorRole }, value: string) {
    if (value === REMOVE_CHOICE) {
      onkick(person.userId);
      return;
    }

    onrole(person.userId, visitorRoleOf(value as Right));
  }

  let panelEl = $state<HTMLElement | null>(null);

  $effect(() => {
    if (!open) {
      return;
    }

    return holdOpen({ close: () => (open = false), back: () => page !== Page.Main && ((page = Page.Main), true), inside: () => panelEl, ignore: () => [anchor] });
  });
</script>

<button type="button" class={look === ShareLook.Round ? 'phone-share' : look === ShareLook.Icon ? 'rail-share' : 'review-trigger'} aria-label="Share project" aria-expanded={open} data-testid={testid} bind:this={anchor} onclick={() => (open = !open)}>
  {#if look === ShareLook.Icon}<Share2 size={16} />{:else if look === ShareLook.Round}<ShareUp size={22} />{:else}Share{/if}
</button>

{#snippet back(title: string)}
  <header class="head">
    <button type="button" class="back" aria-label="Back" data-testid="share-back" onclick={() => (page = Page.Main)}><ArrowLeft size={18} /></button>
    <h2>{title}</h2>
  </header>
{/snippet}

{#snippet go(id: string, label: string, target: Page, hint: string)}
  <button type="button" class="row" data-testid={id} onclick={() => (page = target)}><span>{label}</span><span class="hint">{hint}</span><ChevronRight size={18} /></button>
{/snippet}

{#if open}
  <div use:portal class="share-layer" class:sheet data-testid="share-panel-layer">
    <button type="button" class="scrim" aria-label="Close" tabindex="-1" onclick={() => (open = false)}></button>
    <div class="share-panel" class:compact={page === Page.Main && live} role="dialog" aria-label="Share" data-testid="share-panel" bind:this={panelEl}>
      <button type="button" class="close" aria-label="Close" data-testid="share-close" onclick={() => (open = false)}><X size={16} /></button>

      {#if page === Page.Main}
        <section class="main-page" data-testid="share-main">
          {#if gate === Switch.Hidden}
            <h2>share</h2>
            <p class="line" data-testid="share-unavailable">{SWITCH_WORDS.unavailable}</p>
          {:else if view.state === PopoverState.SignedOut}
            <h2>share</h2>
            <p class="line" data-testid="share-signin-line">{SWITCH_WORDS.signInShare}</p>
            <button type="button" class="main" data-testid="share-signin" disabled={account === AccountState.Waiting} onclick={onsignin}>{account === AccountState.Waiting ? 'waiting for the browser' : 'sign in'}</button>
          {:else if live && qr && share?.url}
            <figure class="qr" data-testid="share-qr" style:--qr="{qrSize}px">
              <svg viewBox="0 0 {qr.size} {qr.size}" shape-rendering="crispEdges" role="img" aria-label="QR code"><path d={qr.path} /></svg>
            </figure>
            <button type="button" class="main" data-testid="share-copy" onclick={copyLink}>{copied === CopyState.Copied ? 'copied' : 'copy the link'}</button>
            <div class="under">
              <p class="line" data-testid="share-meaning">{SWITCH_WORDS.on}</p>
              <button type="button" class="quiet" data-testid="share-stop" disabled={busy} onclick={turnOff}>{SWITCH_WORDS.stop}</button>
            </div>
          {:else}
            <h2>share</h2>
            <p class="line" data-testid="share-meaning">{SWITCH_WORDS.off}</p>
            {#if confirming && share?.notice}<p class="line warn" data-testid="share-notice">{SWITCH_WORDS.notice}</p>{/if}
            {#if share?.error}<p class="line warn" data-testid="share-error">{share.error}</p>{/if}
            <button type="button" class="main" data-testid="share-switch" disabled={busy || gate === Switch.Starting} onclick={turnOn}>{confirming ? SWITCH_WORDS.confirm : SWITCH_WORDS.create}</button>
          {/if}

          <div class="rows">
            {#if stage !== PhoneStage.Hidden}{@render go('share-row-phone', 'open on my phone', Page.Phone, '')}{/if}
            {@render go('share-row-people', 'people', Page.People, String(here.length))}
            {@render go('share-row-team', 'team', Page.Team, activeTeam?.name ?? '')}
          </div>
        </section>
      {:else if page === Page.Phone}
        <section class="sub" data-testid="share-phone-page">
          {@render back('open on my phone')}
          {#if qr && shownLink}
            <figure class="qr" data-testid="share-qr" style:--qr="{qrSize}px">
              <svg viewBox="0 0 {qr.size} {qr.size}" shape-rendering="crispEdges" role="img" aria-label="QR code"><path d={qr.path} /></svg>
            </figure>
          {:else}
            <div class="qr off" data-testid="share-qr-off" style:--qr="{qrSize}px"><span>{SWITCH_WORDS.waiting}</span></div>
          {/if}

          {#if paired}
            <p class="line ok center" data-testid="share-paired"><Check size={16} />phone connected</p>
          {:else if stage === PhoneStage.Code}
            <p class="line center" data-testid="share-code-left">works once, <b>{codeClock(left)}</b></p>
          {:else if stage === PhoneStage.SignIn}
            <button type="button" class="main" data-testid="share-phone-signin" onclick={onsignin}>sign in</button>
          {:else if stage === PhoneStage.TurnOn}
            <button type="button" class="main" data-testid="share-phone-on" onclick={onpair}>turn on</button>
          {/if}
          {#if stage === PhoneStage.TurnOn || stage === PhoneStage.SignIn}<p class="line" data-testid="share-unreachable">{SWITCH_WORDS.unreachable}</p>{/if}
          {#if stage === PhoneStage.Code}<p class="line" data-testid="share-phone-note">{SWITCH_WORDS.phone}</p>{/if}

          <h3>your devices</h3>
          <ul class="list" data-testid="share-devices">
            {#each phones as phone (phone.id)}
              {@const seen = seenLine(phone.lastUsedAt, now)}
              <li data-testid="share-phone-row">
                <PersonFace name={phone.name} />
                <span class="who">{phone.name}<small>{seen.text}</small></span>
                {#if removing === phone.id}
                  <button type="button" class="pill hot" aria-label={`Confirm remove ${phone.name}`} data-testid="share-phone-confirm" onclick={() => ((removing = null), onpairremove(phone.id))}>sure?</button>
                {:else}
                  <button type="button" class="pill" aria-label={`Remove ${phone.name}`} data-testid="share-phone-remove" onclick={() => (removing = phone.id)}>remove</button>
                {/if}
              </li>
            {:else}
              <li class="empty">{SWITCH_WORDS.noDevices}</li>
            {/each}
          </ul>
        </section>
      {:else if page === Page.People}
        <section class="sub" data-testid="share-people">
          {@render back('people')}
          <ul class="list" data-testid="share-visitors">
            {#each here as person (person.userId)}
              <li data-testid="share-person">
                <PersonFace name={person.name} image={avatarUrlOf(person.avatar)} />
                <span class="who">{person.name}{person.guest ? ' (guest)' : ''}</span>
                <select class="menu" aria-label={`Right of ${person.name}`} data-testid="share-role" value={rightOf(person.role)} onchange={(event) => choose(person, event.currentTarget.value)}>
                  <option value={rightOf(person.role)}>{rightOf(person.role)}</option>
                  {#if !isGuest(person.userId)}<option value={otherRight(rightOf(person.role))}>{otherRight(rightOf(person.role))}</option>{/if}
                  <option value={REMOVE_CHOICE}>{REMOVE_CHOICE}</option>
                </select>
              </li>
            {:else}
              <li class="empty" data-testid="share-nobody">{SWITCH_WORDS.nobody}</li>
            {/each}
          </ul>
        </section>
      {:else}
        <section class="sub" data-testid="share-team-page">
          {@render back('team')}
          {#if activeTeam}
            <p class="line"><b data-testid="share-team-name">{activeTeam.name}</b>, your role: {activeTeam.role}</p>
          {:else}
            <p class="line" data-testid="share-team-none">{SWITCH_WORDS.noTeam}</p>
          {/if}

          {#if teams.length > 1}
            <ul class="list">
              {#each teams as one (one.id)}
                <li><PersonFace name={one.name} /><span class="who">{one.name}<small>{one.role}</small></span>{#if one.active}<span class="right">current</span>{:else}<button type="button" class="pill" data-testid="share-team-switch" onclick={() => onchooseteam(one.id)}>switch</button>{/if}</li>
              {/each}
            </ul>
          {/if}

          {#if view.state === PopoverState.SignedOut}
            <p class="line" data-testid="share-team-signin">{SWITCH_WORDS.signIn}</p>
          {:else if canInvite && rights.length > 0}
            {#if inviting}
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
              <p class="line" data-testid="share-invite-note">{SWITCH_WORDS.teamSees}</p>
              {#if parsed.invalid.length}<p class="line warn" data-testid="share-invalid">not an email: {parsed.invalid.join(', ')}</p>{/if}
            {:else}
              <button type="button" class="main" data-testid="share-invite-open" onclick={() => (inviting = true)}>invite to the team</button>
            {/if}
          {:else}
            <p class="line" data-testid="share-no-invite">{SWITCH_WORDS.noInvite}</p>
          {/if}

          {#if rows.length}
            <ul class="list">
              {#each rows as row (row.email)}
                <li data-testid="share-invited" class:fail={!row.ok}><PersonFace name={row.email} /><span class="who">{row.email}<small>{row.line}</small></span></li>
              {/each}
            </ul>
          {/if}

          <button type="button" class="row" data-testid="share-team-manage" onclick={onmanageteam}><span>members, plan, billing</span><span class="hint">oh.feega.app</span><ChevronRight size={18} /></button>
        </section>
      {/if}
    </div>
  </div>
{/if}

<style>
  :global(.phone-share) {
    display: grid;
    place-items: center;
    flex: none;
    width: var(--sh-h44);
    height: var(--sh-h44);
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    color: var(--ui-text);
  }

  .share-layer {
    --ui-input: #1f1f1f;
    --ui-input-hover: var(--sh-raised);
    --ui-text: #f1efe9;
    --ui-text-2: #b9b4aa;
    --ui-text-3: #8b877f;
    --ui-orange: var(--sh-warm);
    --ui-blue: #1f5eff;
    position: fixed;
    inset: 0;
    z-index: 2000;
    font-family: 'Feega Layout', system-ui, sans-serif;
    font-size: var(--sh-t16);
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
    box-sizing: border-box;
    width: 320px;
    max-height: calc(100vh - 64px);
    overflow-y: auto;
    padding: 10px;
    border-radius: var(--sh-r-menu);
    background: var(--sh-card);
    box-shadow: var(--sh-shadow);
    color: var(--ui-text);
  }

  .sheet .share-panel {
    inset: auto 0 0 0;
    width: auto;
    max-height: 88vh;
    padding: 10px 10px max(10px, env(safe-area-inset-bottom));
    border-radius: var(--sh-r-menu) 28px 0 0;
  }

  section {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .main-page {
    align-items: stretch;
  }

  h2 {
    margin: 0;
    padding: 4px 36px 0 8px;
    font-size: var(--sh-t20);
    font-weight: 500;
  }

  h3 {
    margin: 4px 0 0;
    padding: 0 8px;
    color: var(--ui-text-3);
    font-size: var(--sh-t16);
    font-weight: 500;
  }

  .close {
    position: absolute;
    top: 10px;
    right: 10px;
    z-index: 1;
    display: grid;
    place-items: center;
    width: var(--sh-h32);
    height: var(--sh-h32);
    padding: 0;
    border: 0;
    border-radius: 16px;
    background: none;
    color: var(--ui-text-3);
    cursor: pointer;
  }

  .head {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: var(--sh-h40);
  }

  .head h2 {
    padding: 0;
  }

  .back {
    display: grid;
    place-items: center;
    width: var(--sh-h36);
    height: var(--sh-h36);
    padding: 0;
    border: 0;
    border-radius: 18px;
    background: var(--ui-input);
    color: var(--ui-text);
    cursor: pointer;
  }

  .qr {
    display: grid;
    place-items: center;
    align-self: center;
    width: var(--qr);
    height: var(--qr);
    margin: 0;
    border-radius: 16px;
    background: #fff;
  }

  .qr svg {
    display: block;
    width: calc(var(--qr) - 20px);
    height: calc(var(--qr) - 20px);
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
    padding: 0 8px;
    color: var(--ui-text-2);
    font-size: var(--sh-t16);
    line-height: 1.3;
  }

  .center {
    justify-content: center;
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

  .under {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .under .line {
    flex: 1;
    padding-right: 0;
    font-size: var(--sh-t13);
    white-space: nowrap;
  }

  .quiet {
    flex: none;
    height: var(--sh-h28);
    padding: 0 10px;
    border: 0;
    border-radius: 16px;
    background: none;
    color: var(--ui-text-3);
    font: inherit;
    font-size: var(--sh-t14);
    text-transform: lowercase;
    cursor: pointer;
  }

  .quiet:hover {
    color: var(--ui-text);
  }

  .main {
    height: var(--sh-h42);
    border: 0;
    border-radius: 21px;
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
    padding: 0 18px;
  }

  .rows {
    display: flex;
    flex-direction: column;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 8px;
    height: var(--sh-h44);
    padding: 0 8px;
    border: 0;
    border-radius: var(--sh-r-card);
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    text-transform: lowercase;
    cursor: pointer;
  }

  .row:hover {
    background: var(--ui-input);
  }

  .row span:first-child {
    flex: 1;
  }

  .hint {
    max-width: 120px;
    overflow: hidden;
    color: var(--ui-text-3);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row :global(svg) {
    flex: none;
    color: var(--ui-text-3);
  }

  .seg {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    gap: 4px;
    padding: 4px;
    border-radius: 24px;
    background: var(--ui-input);
  }

  .seg button {
    height: var(--sh-h36);
    border: 0;
    border-radius: 18px;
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

  .invite {
    display: flex;
    gap: 8px;
  }

  input {
    flex: 1;
    min-width: 0;
    height: var(--sh-h44);
    padding: 0 16px;
    border: 0;
    border-radius: var(--sh-r-card);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    text-transform: none;
  }

  input::placeholder {
    color: var(--ui-text-3);
  }

  input:focus-visible,
  .menu:focus-visible {
    outline: 2px solid var(--ui-blue);
  }

  .list {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .list li {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: var(--sh-h48);
    padding: 0 4px;
  }

  .list li.empty {
    padding: 0 8px;
    color: var(--ui-text-3);
  }

  .list li.fail small {
    color: #ffb199;
  }

  .list :global(.face) {
    width: var(--sh-h32);
    height: var(--sh-h32);
    font-size: var(--sh-t14);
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
    font-size: var(--sh-t13);
  }

  .right {
    color: var(--ui-text-3);
  }

  .pill,
  .menu {
    flex: none;
    height: var(--sh-h36);
    padding: 0 14px;
    border: 0;
    border-radius: 18px;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    text-transform: lowercase;
    cursor: pointer;
  }

  .pill.hot {
    background: var(--ui-orange);
    color: #fff;
  }

  button:focus-visible {
    outline: 2px solid var(--ui-blue);
    outline-offset: 2px;
  }
</style>
