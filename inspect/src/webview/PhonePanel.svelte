<script lang="ts">
  import { untrack } from 'svelte';
  import Check from '@lucide/svelte/icons/check';
  import Copy from '@lucide/svelte/icons/copy';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import Smartphone from '@lucide/svelte/icons/smartphone';
  import RailTip from './RailTip.svelte';
  import { copyToClipboard } from './external';
  import { toHost } from './host';
  import { PhoneState } from '../host/phone-port';
  import { AccountState, ToHost } from '../messages';
  import { COPIED_MS } from './phone-menu';
  import { qrOf } from './share-qr';
  import { CODE_LIFE_MS } from './phone-view';
  import { railConnected, railLinkOf, type Pairing } from './rail-phone';
  import { PhoneStage, SWITCH_WORDS, phoneStageOf } from './share-panel';

  const ANDROID_APP_URL = '';

  type Props = {
    pairing: Pairing | null;
    account: AccountState;
    onpair: () => void;
    onsignin: () => void;
    summon?: number;
    bare?: boolean;
    onopen?: () => void;
  };

  let { pairing, account, onpair, onsignin, summon = 0, bare = false, onopen }: Props = $props();

  let open = $state(false);
  let phoneTab = $state<'ios' | 'android'>('ios');
  let copied = $state(false);
  let phoneButton = $state<HTMLButtonElement | null>(null);
  let phonesBefore = $state<number | null>(null);
  let lastSummon = 0;
  let lastAccount = untrack(() => account);

  const joinLink = $derived(railLinkOf(pairing));
  const joinQr = $derived(qrOf(joinLink));
  const pageLink = $derived(railLinkOf(null));
  const pageQr = $derived(qrOf(pageLink));
  const stage = $derived(phoneStageOf(pairing));
  const connected = $derived(phoneTab === 'ios' && railConnected(pairing, phonesBefore));
  const androidQr = ANDROID_APP_URL ? qrOf(ANDROID_APP_URL) : null;
  const activeLink = $derived(phoneTab === 'ios' ? joinLink : ANDROID_APP_URL || null);
  const activeQr = $derived(phoneTab === 'ios' ? joinQr : androidQr);

  function toggle() {
    open = !open;
    phonesBefore = null;

    if (open) {
      onopen?.();
    }

    if (open && pairing) {
      onpair();
    }
  }

  export function close() {
    open = false;
  }

  function copyJoin() {
    if (!activeLink) {
      return;
    }

    copyToClipboard(activeLink);
    copied = true;
    setTimeout(() => (copied = false), COPIED_MS);
  }

  $effect(() => {
    if (summon > lastSummon) {
      lastSummon = summon;
      toggle();
    }
  });

  $effect(() => {
    if (open && pairing?.link && phonesBefore === null) {
      phonesBefore = pairing.phones.length;
    }
  });

  $effect(() => {
    const signedInNow = account === AccountState.SignedIn && lastAccount !== AccountState.SignedIn;
    lastAccount = account;
    if (open && signedInNow) {
      untrack(onpair);
    }
  });

  $effect(() => {
    if (!open || !pairing?.link) {
      return;
    }

    const renewal = setTimeout(onpair, CODE_LIFE_MS);

    return () => clearTimeout(renewal);
  });
</script>

<svelte:window onpointerdown={(event) => {
  const target = event.target as HTMLElement;
  if (open && !target.closest('[data-testid=phone-panel], [data-testid=rail-phone]')) {
    open = false;
  }
}} onkeydown={(event) => {
  if (event.key === 'Escape' && open) {
    close();
    phoneButton?.focus();
  }
}} />

{#if !bare}
  <RailTip label="Feega on your iPhone">
    <button type="button" class="me phone" bind:this={phoneButton} aria-label="Feega on your iPhone" aria-haspopup="menu" data-testid="rail-phone" aria-expanded={open} onclick={toggle}><Smartphone size={18} /></button>
  </RailTip>
{/if}

{#if open}
  <div class="phone-panel fmenu" class:bare role="menu" data-testid="phone-panel">
    <div class="fm-group">
      <div class="phone-tabs" role="tablist" aria-label="Platform" data-testid="phone-tabs">
        <button type="button" role="tab" class="phone-tab" class:active={phoneTab === 'ios'} aria-selected={phoneTab === 'ios'} data-testid="phone-tab-ios" onclick={() => ((phoneTab = 'ios'), (copied = false))}>iOS</button>
        <button type="button" role="tab" class="phone-tab" class:active={phoneTab === 'android'} aria-selected={phoneTab === 'android'} data-testid="phone-tab-android" onclick={() => ((phoneTab = 'android'), (copied = false))}>Android</button>
      </div>
      {#if phoneTab === 'ios'}
        {#if connected}
          <div class="phone-empty" data-testid="phone-connected">
            <div class="phone-empty-icon" aria-hidden="true"><Check size={20} /></div>
            <p class="phone-empty-title">iPhone connected</p>
          </div>
        {:else if stage === PhoneStage.Wait}
          <div class="qr off" data-testid="phone-qr-off"><span>{SWITCH_WORDS.waiting}</span></div>
        {:else if stage === PhoneStage.Code && activeLink && activeQr}
          <div class="fm-row"><span class="fm-name">Feega on your iPhone</span></div>
          <figure class="qr" data-testid="phone-qr">
            <svg viewBox="0 0 {activeQr.size} {activeQr.size}" shape-rendering="crispEdges" role="img" aria-label="QR code of the iPhone link"><path d={activeQr.path} /></svg>
            <figcaption>Scan with your iPhone camera</figcaption>
          </figure>
          <p class="phone-who">{SWITCH_WORDS.phone}</p>
          <div class="phone-actions">
            <button type="button" class="phone-cta primary" role="menuitem" data-testid="phone-open" onclick={() => (toHost({ kind: ToHost.External, url: activeLink }), close())}><ExternalLink size={15} /><span>open the link</span></button>
            <button type="button" class="phone-cta secondary" class:copied role="menuitem" data-testid="phone-copy" onclick={copyJoin}>{#if copied}<Check size={15} />{:else}<Copy size={15} />{/if}<span>{copied ? 'copied' : 'copy the link'}</span></button>
          </div>
        {:else}
          <figure class="qr" data-testid="phone-qr">
            <svg viewBox="0 0 {pageQr.size} {pageQr.size}" shape-rendering="crispEdges" role="img" aria-label="QR code of the iPhone link"><path d={pageQr.path} /></svg>
            <figcaption>Scan with your iPhone camera</figcaption>
          </figure>
          {#if account !== AccountState.SignedIn || stage === PhoneStage.SignIn}
            <p class="phone-who" data-testid="phone-signin-line">{SWITCH_WORDS.phoneSignIn}</p>
            <div class="phone-actions">
              <button type="button" class="phone-cta primary" role="menuitem" data-testid="phone-signin" disabled={account === AccountState.Waiting} onclick={onsignin}>{account === AccountState.Waiting ? 'waiting for the browser' : 'sign in'}</button>
            </div>
          {:else if stage === PhoneStage.TurnOn}
            <p class="phone-who" data-testid="phone-turn-on-line">{pairing?.state === PhoneState.Unavailable ? SWITCH_WORDS.unreachable : SWITCH_WORDS.phoneTurnOn}</p>
            <div class="phone-actions">
              <button type="button" class="phone-cta primary" role="menuitem" data-testid="phone-on" onclick={onpair}>turn on</button>
            </div>
          {/if}
        {/if}
      {:else}
        <div class="phone-empty" data-testid="phone-android-soon">
          <div class="phone-empty-icon" aria-hidden="true"><Smartphone size={20} /></div>
          <p class="phone-empty-title">coming soon</p>
          <p class="face-note">Android build is on the way</p>
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .me {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: #6b675f;
    outline: none;
    cursor: pointer;
  }

  .me:hover {
    color: #f1efe9;
  }

  .me:focus-visible {
    box-shadow: 0 0 0 1.5px rgb(255 255 255 / 0.35);
  }

  .me.phone {
    width: 32px;
    height: 32px;
    border-radius: 10px;
  }

  .phone-panel {
    position: fixed;
    z-index: 90;
    left: 56px;
    bottom: 12px;
    display: flex;
    flex-direction: column;
    width: min(280px, calc(100vw - 16px));
    min-height: min(451.1875px, 70vh);
    margin: 0;
  }

  .phone-panel.bare {
    left: 4px;
  }

  .phone-panel .fm-group {
    display: flex;
    flex: 1;
    flex-direction: column;
  }

  .phone-tabs {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 2px;
    margin: 2px 4px 8px;
    padding: 2px;
    border-radius: var(--sh-r-row);
    background: var(--sh-hover);
    box-shadow: inset 0 0 0 1px var(--ui-divider);
  }

  .phone-tab {
    min-height: 28px;
    padding: 0 10px;
    border: 0;
    border-radius: calc(var(--sh-r-row) - 2px);
    background: transparent;
    color: var(--ui-text-3);
    font: inherit;
    font-size: var(--sh-t13);
    font-weight: 500;
    outline: none;
    cursor: pointer;
    transition: background var(--ui-dur-fast) ease, color var(--ui-dur-fast) ease;
  }

  .phone-tab:hover {
    color: var(--ui-text);
  }

  .phone-tab.active {
    background: var(--sh-raised);
    color: var(--ui-text);
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.28);
  }

  .phone-tab:focus-visible {
    box-shadow: 0 0 0 1.5px rgb(255 255 255 / 0.35);
  }

  .phone-who {
    margin: 0 12px 8px;
    color: var(--ui-muted);
    text-align: center;
  }

  .phone-empty {
    display: grid;
    flex: 1;
    align-content: center;
    justify-items: center;
    gap: 6px;
    padding: 28px var(--sh-row-pad) 24px;
    text-align: center;
  }

  .phone-empty-icon {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    margin-bottom: 4px;
    border-radius: 12px;
    background: var(--sh-hover);
    color: var(--ui-text-3);
    box-shadow: inset 0 0 0 1px var(--ui-divider);
  }

  .phone-empty-title {
    margin: 0;
    color: var(--ui-text);
    font-size: var(--sh-t14);
    font-weight: 500;
  }

  .face-note {
    margin: 0;
    color: var(--ui-text-3);
    font-size: var(--sh-t13);
    line-height: 1.4;
  }

  .qr {
    display: grid;
    width: 100%;
    justify-items: center;
    gap: 8px;
    margin: auto 0;
  }

  .qr.off {
    place-items: center;
    width: 188px;
    height: 188px;
    margin: auto;
    border-radius: 16px;
    background: var(--ui-input);
    color: var(--ui-text-3);
    text-align: center;
  }

  .qr svg {
    width: 168px;
    height: 168px;
    padding: 10px;
    border-radius: var(--ui-radius-sm);
    background: #fff;
    fill: #0a0a0a;
  }

  .qr figcaption {
    color: var(--ui-text-3);
    font-size: 14px;
  }

  .phone-actions {
    display: flex;
    flex-direction: column;
    gap: var(--sh-gap);
    padding: 6px 4px 4px;
  }

  .phone-cta {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    box-sizing: border-box;
    width: 100%;
    min-height: var(--sh-h38);
    padding: 0 var(--sh-row-pad);
    border: 0;
    border-radius: var(--sh-r-row);
    font: inherit;
    font-size: var(--sh-t14);
    font-weight: 500;
    outline: none;
    cursor: pointer;
    transition: background var(--ui-dur-fast) ease, transform var(--ui-dur-fast) ease;
  }

  .phone-cta:focus-visible {
    box-shadow: 0 0 0 1.5px rgb(255 255 255 / 0.35);
  }

  .phone-cta:active {
    transform: scale(0.99);
  }

  .phone-cta :global(svg) {
    flex: none;
    width: var(--sh-icon-s);
    height: var(--sh-icon-s);
  }

  .phone-cta:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .phone-cta.primary {
    background: var(--sh-warm);
    color: #fff;
  }

  .phone-cta.primary:hover {
    background: var(--sh-warm-hover);
  }

  .phone-cta.secondary {
    background: var(--sh-hover);
    color: var(--ui-text);
    box-shadow: inset 0 0 0 1px var(--ui-divider);
  }

  .phone-cta.secondary:hover {
    background: var(--sh-raised);
  }

  .phone-cta.secondary.copied :global(svg) {
    color: #30d158;
  }
</style>
