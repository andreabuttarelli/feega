<script lang="ts">
  import type { Snippet } from 'svelte';
  import Blocks from '@lucide/svelte/icons/blocks';
  import Check from '@lucide/svelte/icons/check';
  import CircleUser from '@lucide/svelte/icons/circle-user-round';
  import Copy from '@lucide/svelte/icons/copy';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import LogIn from '@lucide/svelte/icons/log-in';
  import LogOut from '@lucide/svelte/icons/log-out';
  import Smartphone from '@lucide/svelte/icons/smartphone';
  import UserPlus from '@lucide/svelte/icons/user-plus';
  import Users from '@lucide/svelte/icons/users';
  import X from '@lucide/svelte/icons/x';
  import { Tooltip } from 'bits-ui';
  import PersonFace from './PersonFace.svelte';
  import { LogoPlace } from './logo-menu';
  import RailTip from './RailTip.svelte';
  import ProjectDropdown from './ProjectDropdown.svelte';
  import { bridge, desk } from './desk-state.svelte';
  import { copyToClipboard } from './external';
  import { toHost } from './host';
  import { ToHost } from '../messages';
  import { COPIED_MS, showsPhoneMenu } from './phone-menu';
  import { qrOf } from './share-qr';
  import { IPHONE_APP_LINK } from '../../../packages/share-protocol/src/phone-link';
  import { CODE_LIFE_MS } from './phone-view';
  import { railConnected, railLinkOf, type Pairing } from './rail-phone';
  import { SWITCH_WORDS } from './share-panel';
  import { DeskAct, TileDot, abbreviations, dotOf, inRail, ringArc, stateWords, type MenuProject } from './project-menu';

  type Props = {
    projects: MenuProject[];
    account: string | null;
    team: string | null;
    usage?: number | null;
    onact: (act: DeskAct, key?: string) => void;
    waiting: boolean;
    onsignin: () => void;
    oncancel: () => void;
    onsignout: () => void;
    oninvite: (() => void) | null;
    onconnect: (() => void) | null;
    pairing: Pairing | null;
    onpair: () => void;
    logo: Snippet<[LogoPlace]>;
  };

  const ANDROID_APP_URL = '';
  const MENU_ACTS: Array<{ act: DeskAct; label: string }> = [
    { act: DeskAct.CloseProject, label: 'close' },
    { act: DeskAct.OpenBrowser, label: 'open in browser' },
    { act: DeskAct.ShowFolder, label: 'show the folder' }
  ];

  let { projects, account, team, usage = null, onact, waiting, onsignin, oncancel, onsignout, oninvite, onconnect, pairing, onpair, logo }: Props = $props();

  let menu = $state<{ key: string; x: number; y: number } | null>(null);
  let face = $state(false);
  let adding = $state(false);
  let phone = $state(false);
  let phoneTab = $state<'ios' | 'android'>('ios');
  let copied = $state(false);
  let phoneButton = $state<HTMLButtonElement | null>(null);

  const hasPhoneMenu = showsPhoneMenu(bridge);
  const joinLink = $derived(hasPhoneMenu ? railLinkOf(pairing) : null);
  const joinQr = $derived(joinLink ? qrOf(joinLink) : null);
  let phonesBefore = $state<number | null>(null);
  const connected = $derived(phoneTab === 'ios' && railConnected(pairing, phonesBefore));
  const androidQr = ANDROID_APP_URL ? qrOf(ANDROID_APP_URL) : null;
  const activeLink = $derived(phoneTab === 'ios' ? joinLink : ANDROID_APP_URL || null);
  const activeQr = $derived(phoneTab === 'ios' ? joinQr : androidQr);

  function togglePhone() {
    face = false;
    menu = null;
    phone = !phone;
    phonesBefore = null;

    if (phone && pairing) {
      onpair();
    }
  }

  $effect(() => {
    if (phone && pairing?.link && phonesBefore === null) {
      phonesBefore = pairing.phones.length;
    }
  });

  $effect(() => {
    if (!phone || !pairing?.link) {
      return;
    }

    const renewal = setTimeout(onpair, CODE_LIFE_MS);

    return () => clearTimeout(renewal);
  });

  function closePhone() {
    phone = false;
    phoneButton?.focus();
  }

  function copyJoin() {
    copyToClipboard(activeLink ?? '');
    copied = true;
    setTimeout(() => (copied = false), COPIED_MS);
  }

  function shortcut(event: KeyboardEvent) {
    if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'o') {
      event.preventDefault();
      add();
    }
  }

  const add = () => (bridge?.foldersOnly ? onact(DeskAct.PickFolder) : (adding = !adding));

  const open = $derived(inRail(projects));
  const letters = $derived(abbreviations(open.map((project) => project.name)));

  function context(event: MouseEvent, key: string) {
    event.preventDefault();
    phone = false;
    menu = { key, x: event.clientX, y: event.clientY };
  }

  function pick(action: () => void) {
    face = false;
    action();
  }

  function choose(act: DeskAct) {
    const key = menu?.key;
    menu = null;
    onact(act, key);
  }
</script>

<svelte:window onpointerdown={(event) => {
  const target = event.target as HTMLElement;
  menu && !target.closest('[data-testid=tile-menu]') && (menu = null);
  phone && !target.closest('[data-testid=phone-panel], [data-testid=rail-phone]') && (phone = false);
  face && !target.closest('[data-testid=face-panel], [data-testid=rail-account]') && (face = false);
}} onkeydown={(event) => (event.key === 'Escape' && (phone && closePhone(), (menu = null), (face = false)), shortcut(event))} />

<Tooltip.Provider delayDuration={400}>
  <nav class="rail" aria-label="Projects" data-testid="side-rail">
    <div class="inner">
      <div class="logo" data-testid="rail-logo"><RailTip label="Feega menu">{@render logo(LogoPlace.Rail)}</RailTip></div>
      <div class="tiles" data-testid="rail-projects">
        {#each open as project, at (project.key)}
          {@const dot = dotOf(project)}
          <RailTip label={`${project.name}, ${stateWords(project)}`}>
            <button type="button" class="tile" class:on={project.current} aria-label={project.name} aria-pressed={project.current} data-testid="rail-project" oncontextmenu={(event) => context(event, project.key)} onclick={() => onact(DeskAct.Switch, project.key)}>
              {#if project.icon}<img class="own" src={project.icon} alt="" />{:else}{letters[at]}{/if}{#if dot !== TileDot.None}<span class="dot {dot}" data-testid="tile-dot" data-dot={dot}></span>{/if}
            </button>
          </RailTip>
        {/each}
        {#if bridge}<RailTip label="Open another project"><button type="button" class="add" aria-label="Open another project" aria-expanded={adding} data-testid="rail-add" onclick={add}>+</button></RailTip>{/if}
      </div>
      <div class="bottom">
        {#if usage !== null}<RailTip label={usage === null ? 'Usage' : `Usage ${usage}%`}><svg class="ring" viewBox="0 0 20 20" fill="none" stroke-width="2.6" aria-hidden="true" data-testid="rail-usage"><circle cx="10" cy="10" r="7.5" stroke="#262626" /><circle cx="10" cy="10" r="7.5" stroke="#a09b92" pathLength="100" stroke-dasharray={ringArc(usage)} transform="rotate(-90 10 10)" stroke-linecap="round" /></svg></RailTip>{/if}
        {#if onconnect}<RailTip label="Connect apps"><button type="button" class="me" aria-label="Connect apps" data-testid="rail-connectors" onclick={() => ((phone = false), (face = false), onconnect())}><Blocks size={18} /></button></RailTip>{/if}
        {#if joinLink}<RailTip label="Feega on your iPhone"><button type="button" class="me phone" bind:this={phoneButton} aria-label="Feega on your iPhone" aria-haspopup="menu" data-testid="rail-phone" aria-expanded={phone} onclick={togglePhone}><Smartphone size={18} /></button></RailTip>{/if}
        <RailTip label={account ?? 'Sign in'}><button type="button" class="me" class:quiet={!account} aria-label="Account" data-testid="rail-account" aria-expanded={face} onclick={() => ((phone = false), (face = !face))}>{#if account}<PersonFace name={account} />{:else}<CircleUser size={20} />{/if}</button></RailTip>
      </div>
    </div>
  </nav>
</Tooltip.Provider>

{#if adding && bridge && desk.state}<ProjectDropdown desk={bridge} snapshot={desk.state} onclose={() => (adding = false)} />{/if}

{#if face}
  <div class="face-panel fmenu" role="menu" data-testid="face-panel">
    <div class="fm-group">
      {#if account}
        <div class="face-account" data-testid="face-email">
          <PersonFace name={account} />
          <span class="fm-name">{account}</span>
        </div>
        {#if team}<div class="fm-row face-meta" data-testid="face-team"><Users size={15} /><span class="fm-name">team</span><span class="fm-value">{team}</span></div>{/if}
        <div class="face-sep" aria-hidden="true"></div>
        {#if oninvite}<button type="button" class="fm-row face-action" role="menuitem" data-testid="face-invite" onclick={() => pick(oninvite)}><UserPlus size={15} /><span class="fm-name">invite people</span></button>{/if}
        <button type="button" class="fm-row face-action" role="menuitem" data-testid="face-signout" onclick={() => pick(onsignout)}><LogOut size={15} /><span class="fm-name">sign out</span></button>
      {:else if waiting}
        <div class="face-intro">
          <p class="face-note" role="status" data-testid="face-waiting">waiting for the browser</p>
        </div>
        <div class="phone-actions">
          <button type="button" class="phone-cta primary" role="menuitem" data-testid="face-signin" onclick={onsignin}><ExternalLink size={15} /><span>open the page again</span></button>
          <button type="button" class="phone-cta secondary" role="menuitem" data-testid="face-cancel" onclick={oncancel}><X size={15} /><span>cancel</span></button>
        </div>
      {:else}
        <div class="face-intro">
          <p class="face-title">Account</p>
          <p class="face-note">Feega works without it</p>
        </div>
        <div class="phone-actions">
          <button type="button" class="phone-cta primary" role="menuitem" data-testid="face-signin" onclick={onsignin}><LogIn size={15} /><span>sign in</span></button>
        </div>
      {/if}
    </div>
  </div>
{/if}

{#if phone && joinLink && joinQr}
  <div class="face-panel phone-panel fmenu" role="menu" data-testid="phone-panel">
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
          <button type="button" class="phone-cta primary" role="menuitem" data-testid="phone-open" onclick={() => (toHost({ kind: ToHost.External, url: activeLink }), closePhone())}><ExternalLink size={15} /><span>open the link</span></button>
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

{#if menu}
  <div class="tile-menu fmenu" role="menu" data-testid="tile-menu" style:left="{menu.x}px" style:top="{menu.y}px" style:width="220px">
    <div class="fm-group">
      {#each MENU_ACTS as row (row.act)}
        <button type="button" class="fm-row" role="menuitem" onclick={() => choose(row.act)}><span class="fm-name">{row.label}</span></button>
      {/each}
    </div>
  </div>
{/if}

<style>
  .own {
    width: 20px;
    height: 20px;
    border-radius: 6px;
    object-fit: contain;
  }

  .rail {
    flex: none;
    width: var(--rail-now, 0px);
    overflow: hidden;
    background: var(--ui-bg, #080808);
  }

  .inner {
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 52px;
    height: 100%;
    box-sizing: border-box;
    padding: 16px 0 12px;
    --logo-top: 16px;
  }

  .logo {
    display: grid;
    place-items: center;
    width: var(--sh-h36, 36px);
    height: var(--sh-h36, 36px);
    margin-bottom: 6px;
  }

  .tiles {
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    width: 100%;
    min-height: 0;
    overflow-y: auto;
    scrollbar-width: none;
  }

  .tile,
  .add {
    position: relative;
    display: grid;
    flex: none;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: 10px;
    background: none;
    color: #8b877f;
    font: inherit;
    font-size: 14.5px;
    font-weight: 500;
    outline: none;
    cursor: pointer;
  }

  .tile:hover {
    color: #f1efe9;
  }

  .tile.on {
    background: #262626;
    color: #f1efe9;
  }

  .tile:focus-visible,
  .add:focus-visible,
  .me:focus-visible {
    box-shadow: 0 0 0 1.5px rgb(255 255 255 / 0.35);
  }

  .add {
    color: #6b675f;
    font-size: 20px;
    font-weight: 300;
  }

  .add:hover {
    color: #f1efe9;
  }

  .dot {
    position: absolute;
    top: -1px;
    right: -1px;
    width: 8px;
    height: 8px;
    box-sizing: content-box;
    border: 2px solid #080808;
    border-radius: 50%;
  }

  .dot.working {
    background: #1f5eff;
  }

  .dot.decide {
    background: #ff5100;
  }

  .dot.failed {
    background: #ff3b30;
  }

  .bottom {
    display: grid;
    place-items: center;
    gap: 16px;
  }

  .ring {
    width: 20px;
    height: 20px;
  }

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

  .me :global(.face) {
    width: 26px;
    height: 26px;
    background: #262626;
    font-size: 12px;
    font-weight: 500;
  }

  .face-panel {
    position: fixed;
    z-index: 90;
    left: 56px;
    bottom: 12px;
    width: 280px;
    margin: 0;
  }

  .face-intro {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 6px var(--sh-row-pad) 4px;
  }

  .face-title {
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

  .face-account {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: var(--sh-h38);
    padding: 6px var(--sh-row-pad);
    color: var(--ui-text);
    font-size: var(--sh-t14);
    font-weight: 500;
  }

  .face-account :global(.face) {
    flex: none;
    width: 26px;
    height: 26px;
    background: var(--sh-raised);
    font-size: 12px;
    font-weight: 500;
  }

  .face-meta,
  .face-action {
    min-height: var(--sh-h38);
    font-size: var(--sh-t14);
  }

  .face-meta :global(svg),
  .face-action :global(svg) {
    flex: none;
    width: var(--sh-icon-s);
    height: var(--sh-icon-s);
    color: var(--ui-text-2);
  }

  .face-action {
    transition: background var(--ui-dur-fast) ease;
  }

  .face-action:hover {
    background: var(--sh-hover);
  }

  .face-sep {
    height: 1px;
    margin: 4px var(--sh-row-pad);
    background: var(--ui-divider);
  }

  .me.phone {
    width: 32px;
    height: 32px;
    border-radius: 10px;
  }

  .phone-panel {
    display: flex;
    flex-direction: column;
    min-height: min(451.1875px, 70vh);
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

  .tile-menu {
    position: fixed;
    z-index: 90;
    width: 220px;
    margin: 0;
  }
</style>
