<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import Copy from '@lucide/svelte/icons/copy';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import Smartphone from '@lucide/svelte/icons/smartphone';
  import { LogoPlace } from './logo-menu';
  import RailTip from './RailTip.svelte';
  import { copyToClipboard } from './external';
  import { toHost } from './host';
  import { ToHost } from '../messages';
  import { COPIED_MS } from './phone-menu';
  import { qrOf } from './share-qr';
  import { CODE_LIFE_MS } from './phone-view';
  import { railConnected, railLinkOf, type Pairing } from './rail-phone';
  import { SWITCH_WORDS } from './share-panel';

  const ANDROID_APP_URL = '';
  const PANEL_WIDTH_PX = 280;
  const PANEL_EDGE_PX = 8;
  const HEADER_GAP_PX = 6;
  const HEADER_TOP_FALLBACK_PX = 44;

  type Props = {
    pairing: Pairing | null;
    onpair: () => void;
    place?: LogoPlace;
    summon?: number;
    bare?: boolean;
    onopen?: () => void;
  };

  let { pairing, onpair, place = LogoPlace.Rail, summon = 0, bare = false, onopen }: Props = $props();

  let open = $state(false);
  let phoneTab = $state<'ios' | 'android'>('ios');
  let copied = $state(false);
  let phoneButton = $state<HTMLButtonElement | null>(null);
  let phonesBefore = $state<number | null>(null);
  let lastSummon = 0;
  let headerPos = $state<{ top: number; left: number } | null>(null);

  const joinLink = $derived(railLinkOf(pairing));
  const joinQr = $derived(qrOf(joinLink));
  const connected = $derived(phoneTab === 'ios' && railConnected(pairing, phonesBefore));
  const androidQr = ANDROID_APP_URL ? qrOf(ANDROID_APP_URL) : null;
  const activeLink = $derived(phoneTab === 'ios' ? joinLink : ANDROID_APP_URL || null);
  const activeQr = $derived(phoneTab === 'ios' ? joinQr : androidQr);

  function placeHeader() {
    if (place !== LogoPlace.Header || !phoneButton) {
      headerPos = null;
      return;
    }

    const rect = phoneButton.getBoundingClientRect();
    const maxLeft = Math.max(PANEL_EDGE_PX, window.innerWidth - PANEL_WIDTH_PX - PANEL_EDGE_PX);
    const left = Math.max(PANEL_EDGE_PX, Math.min(rect.left, maxLeft));
    const top = rect.bottom > 0 ? rect.bottom + HEADER_GAP_PX : HEADER_TOP_FALLBACK_PX;
    headerPos = { top, left };
  }

  function toggle() {
    const next = !open;
    if (next) {
      onopen?.();
      placeHeader();
    }

    open = next;
    phonesBefore = null;

    if (open && pairing) {
      onpair();
    }
  }

  export function close() {
    open = false;
  }

  function copyJoin() {
    copyToClipboard(activeLink ?? '');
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
  {#if place === LogoPlace.Rail}
    <RailTip label="Feega on your iPhone">
      <button type="button" class="me phone" bind:this={phoneButton} aria-label="Feega on your iPhone" aria-haspopup="menu" data-testid="rail-phone" aria-expanded={open} onclick={toggle}><Smartphone size={18} /></button>
    </RailTip>
  {:else}
    <button type="button" class="me phone header" bind:this={phoneButton} aria-label="Feega on your iPhone" title="Feega on your iPhone" aria-haspopup="menu" data-testid="rail-phone" aria-expanded={open} onclick={toggle}><Smartphone size={18} /></button>
  {/if}
{/if}

{#if open && joinLink && joinQr}
  <div class="phone-panel fmenu" class:header={place === LogoPlace.Header} class:bare role="menu" data-testid="phone-panel" style:top={place === LogoPlace.Header && headerPos ? `${headerPos.top}px` : undefined} style:left={place === LogoPlace.Header && headerPos ? `${headerPos.left}px` : undefined}>
    <div class="fm-group">
      <div class="phone-tabs" role="tablist" aria-label="Platform" data-testid="phone-tabs">
        <button type="button" role="tab" class="phone-tab" class:active={phoneTab === 'ios'} aria-selected={phoneTab === 'ios'} data-testid="phone-tab-ios" onclick={() => ((phoneTab = 'ios'), (copied = false))}>iOS</button>
        <button type="button" role="tab" class="phone-tab" class:active={phoneTab === 'android'} aria-selected={phoneTab === 'android'} data-testid="phone-tab-android" onclick={() => ((phoneTab = 'android'), (copied = false))}>Android</button>
      </div>
      {#if connected}
        <div class="phone-empty" data-testid="phone-connected">
          <div class="phone-empty-icon" aria-hidden="true"><Check size={20} /></div>
          <p class="phone-empty-title">iPhone connected</p>
        </div>
      {:else if activeLink && activeQr}
        <div class="fm-row"><span class="fm-name">{phoneTab === 'ios' ? 'Feega on your iPhone' : 'Feega on Android'}</span></div>
        <figure class="qr" data-testid="phone-qr">
          <svg viewBox="0 0 {activeQr.size} {activeQr.size}" shape-rendering="crispEdges" role="img" aria-label={phoneTab === 'ios' ? 'QR code of the iPhone link' : 'QR code of the Android link'}><path d={activeQr.path} /></svg>
          <figcaption>{phoneTab === 'ios' ? 'Scan with your iPhone camera' : 'Scan with your Android camera'}</figcaption>
        </figure>
        {#if phoneTab === 'ios'}<p class="phone-who">{SWITCH_WORDS.phone}</p>{/if}
        <div class="phone-actions">
          <button type="button" class="phone-cta primary" role="menuitem" data-testid="phone-open" onclick={() => (toHost({ kind: ToHost.External, url: activeLink }), close())}><ExternalLink size={15} /><span>open the link</span></button>
          <button type="button" class="phone-cta secondary" class:copied role="menuitem" data-testid="phone-copy" onclick={copyJoin}>{#if copied}<Check size={15} />{:else}<Copy size={15} />{/if}<span>{copied ? 'copied' : 'copy the link'}</span></button>
        </div>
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

  .me.phone.header {
    flex: none;
    width: var(--sh-h32, 32px);
    height: var(--sh-h32, 32px);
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

  .phone-panel.header {
    bottom: auto;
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
