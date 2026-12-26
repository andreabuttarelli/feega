<script lang="ts">
  import type { Snippet } from 'svelte';
  import CircleUser from '@lucide/svelte/icons/circle-user-round';
  import Smartphone from '@lucide/svelte/icons/smartphone';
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
  import { IPHONE_LINK } from './iphone-link';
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
    logo: Snippet<[LogoPlace]>;
  };

  const MENU_ACTS: Array<{ act: DeskAct; label: string }> = [
    { act: DeskAct.CloseProject, label: 'close' },
    { act: DeskAct.OpenBrowser, label: 'open in browser' },
    { act: DeskAct.ShowFolder, label: 'show the folder' }
  ];

  let { projects, account, team, usage = null, onact, waiting, onsignin, oncancel, onsignout, oninvite, logo }: Props = $props();

  let menu = $state<{ key: string; x: number; y: number } | null>(null);
  let face = $state(false);
  let adding = $state(false);
  let phone = $state(false);
  let copied = $state(false);
  let phoneButton = $state<HTMLButtonElement | null>(null);

  const joinLink = showsPhoneMenu(bridge) ? IPHONE_LINK : null;
  const joinQr = joinLink ? qrOf(joinLink) : null;

  function togglePhone() {
    face = false;
    menu = null;
    phone = !phone;
  }

  function closePhone() {
    phone = false;
    phoneButton?.focus();
  }

  function copyJoin() {
    copyToClipboard(joinLink ?? '');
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
              {letters[at]}{#if dot !== TileDot.None}<span class="dot {dot}" data-testid="tile-dot" data-dot={dot}></span>{/if}
            </button>
          </RailTip>
        {/each}
        {#if bridge}<RailTip label="Open another project"><button type="button" class="add" aria-label="Open another project" aria-expanded={adding} data-testid="rail-add" onclick={add}>+</button></RailTip>{/if}
      </div>
      <div class="bottom">
        {#if usage !== null}<RailTip label={usage === null ? 'Usage' : `Usage ${usage}%`}><svg class="ring" viewBox="0 0 20 20" fill="none" stroke-width="2.6" aria-hidden="true" data-testid="rail-usage"><circle cx="10" cy="10" r="7.5" stroke="#262626" /><circle cx="10" cy="10" r="7.5" stroke="#a09b92" pathLength="100" stroke-dasharray={ringArc(usage)} transform="rotate(-90 10 10)" stroke-linecap="round" /></svg></RailTip>{/if}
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
        <div class="fm-row" data-testid="face-email"><span class="fm-name">{account}</span></div>
        {#if team}<div class="fm-row" data-testid="face-team"><span class="fm-name">team</span><span class="fm-value">{team}</span></div>{/if}
        {#if oninvite}<button type="button" class="fm-row" role="menuitem" data-testid="face-invite" onclick={() => pick(oninvite)}><span class="fm-name">invite people</span></button>{/if}
        <button type="button" class="fm-row" role="menuitem" data-testid="face-signout" onclick={() => pick(onsignout)}><span class="fm-name">sign out</span></button>
      {:else if waiting}
        <p class="face-note" role="status" data-testid="face-waiting">waiting for the browser</p>
        <button type="button" class="fm-row" role="menuitem" data-testid="face-signin" onclick={onsignin}><span class="fm-name">open the page again</span></button>
        <button type="button" class="fm-row" role="menuitem" data-testid="face-cancel" onclick={oncancel}><span class="fm-name">cancel</span></button>
      {:else}
        <button type="button" class="fm-row" role="menuitem" data-testid="face-signin" onclick={onsignin}><span class="fm-name">sign in</span></button>
        <p class="face-note">Feega works without it</p>
      {/if}
    </div>
  </div>
{/if}

{#if phone && joinLink && joinQr}
  <div class="face-panel phone-panel fmenu" role="menu" data-testid="phone-panel">
    <div class="fm-group">
      <div class="fm-row"><span class="fm-name">Feega on your iPhone</span></div>
      <p class="face-note phone-note">TestFlight beta</p>
      <figure class="qr" data-testid="phone-qr">
        <svg viewBox="0 0 {joinQr.size} {joinQr.size}" shape-rendering="crispEdges" role="img" aria-label="QR code of the iPhone link"><path d={joinQr.path} /></svg>
        <figcaption>Scan with your iPhone camera</figcaption>
      </figure>
      <button type="button" class="fm-row" role="menuitem" data-testid="phone-open" onclick={() => (toHost({ kind: ToHost.External, url: joinLink }), closePhone())}><span class="fm-name">open the link</span></button>
      <button type="button" class="fm-row" role="menuitem" data-testid="phone-copy" onclick={copyJoin}><span class="fm-name">{copied ? 'copied' : 'copy the link'}</span></button>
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
  .rail {
    flex: none;
    width: var(--rail-now, 0px);
    overflow: hidden;
    background: var(--ui-bg, #0e0e0e);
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
    width: 36px;
    height: 36px;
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
    border: 2px solid #0e0e0e;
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
    gap: 6px;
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

  .face-note {
    margin: 4px 14px 10px;
    color: var(--ui-text-3);
    font-size: 14px;
  }

  .me.phone {
    width: 32px;
    height: 32px;
    border-radius: 10px;
  }

  .phone-note {
    margin: 0 0 6px;
    padding: 0 var(--sh-row-pad);
  }

  .qr {
    display: grid;
    width: 100%;
    justify-items: center;
    gap: 8px;
    margin: 4px 0 8px;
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

  .tile-menu {
    position: fixed;
    z-index: 90;
    width: 220px;
    margin: 0;
  }
</style>
