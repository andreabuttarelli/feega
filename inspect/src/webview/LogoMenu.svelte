<script lang="ts">
  import { mark } from '../../../packages/home-ui/src/mark';
  import type { Snippet } from 'svelte';
  import KeyRound from '@lucide/svelte/icons/key-round';
  import FolderOpen from '@lucide/svelte/icons/folder-open';
  import X from '@lucide/svelte/icons/x';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import BookOpen from '@lucide/svelte/icons/book-open';
  import Bug from '@lucide/svelte/icons/bug';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import CircleHelp from '@lucide/svelte/icons/circle-question-mark';
  import CircleUser from '@lucide/svelte/icons/circle-user-round';
  import CreditCard from '@lucide/svelte/icons/credit-card';
  import Keyboard from '@lucide/svelte/icons/keyboard';
  import MessageText from '@lucide/svelte/icons/message-square-text';
  import Plug from '@lucide/svelte/icons/plug';
  import Puzzle from '@lucide/svelte/icons/puzzle';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import Settings from '@lucide/svelte/icons/settings';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import type { Contributed } from '@feega/plugin-api/host';
  import { AccountState, ToHost } from '../messages';
  import { helpLinks, LINKS, type ReportFacts } from '../settings';
  import { isGuestAccount, roleOfAccount, type AccountView } from './visitor-account';
  import { LogoPage, LogoPlace, PLAN_URL, HostShell, shortcutRows } from './logo-menu';

  import { holdOpen } from './open-panels';
  import MenuRows from './MenuRows.svelte';
  import type { MenuGroup } from './menu-rows';

  type Updates = { ready: boolean; act: () => void };

  type AppSignIn = { status: string; synced: boolean; ask: () => void; rows: Snippet };

  type Props = {
    signIn?: AppSignIn;
    account: AccountView;
    onaccount: (kind: ToHost.SignIn | ToHost.CancelSignIn | ToHost.SignOut) => void;
    facts: ReportFacts | null;
    shell: HostShell;
    onsettings: () => void;
    commands: Contributed[];
    oncommand: (plugin: string, command: string) => void;
    onplugins: () => void;
    onconnect: () => void;
    onlink: (url: string) => void;
    updates?: Updates;
    project?: { reveal: () => void; close: () => void };
    place?: LogoPlace;
    summon?: number;
    bare?: boolean;
    rows?: MenuGroup[];
    pages?: Partial<Record<LogoPage, Snippet>>;
  };

  let { signIn, account, onaccount, facts, shell, onsettings, commands, oncommand, onplugins, onconnect, onlink, updates, project, place = LogoPlace.Rail, summon = 0, bare = false, rows = [], pages = {} }: Props = $props();

  let open = $state(false);
  let page = $state<LogoPage>(LogoPage.Root);

  const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform);
  const keysOf = (keys: string) => (isMac ? keys : keys.replace('⇧', 'Shift+').replace('⌘', 'Ctrl+'));
  const help = $derived(helpLinks(facts));
  const signedIn = $derived(account.state === AccountState.SignedIn);
  const accountValue = $derived(signedIn ? (account.email ?? 'signed in') : account.state === AccountState.Waiting ? 'waiting for the browser' : isGuestAccount(account) ? 'guest' : 'sign in');
  const updatesValue = $derived(updates?.ready ? 'ready, restart' : 'check now');

  function show(next: LogoPage) {
    page = next;
  }

  export function openAt(next: LogoPage) {
    page = next;
    open = true;
  }

  export function close() {
    open = false;
    page = LogoPage.Root;
  }

  function run(action: () => unknown) {
    close();
    action();
  }

  function toggle() {
    open ? close() : (open = true);
  }

  function back() {
    page = LogoPage.Root;
  }

  $effect(() => {
    summon > 0 && (open = true);
  });

  let menuEl = $state<HTMLElement | null>(null);
  let markEl = $state<HTMLElement | null>(null);

  function stepBack(): boolean {
    const inside = page !== LogoPage.Root;
    inside && back();

    return inside;
  }

  $effect(() => {
    if (!open) {
      return;
    }

    return holdOpen({ close, back: stepBack, inside: () => menuEl, ignore: () => [markEl] });
  });
</script>

<button type="button" class="mark" class:bare aria-label="Feega menu" aria-haspopup="menu" aria-expanded={open} data-testid="logo-button" bind:this={markEl} onclick={toggle}>
  {@html mark(28)}
</button>

{#if open}
  <div class="fmenu logomenu {place}" role="menu" data-testid="logo-menu" bind:this={menuEl} data-page={page}>
    {#if page === LogoPage.Root}
      <div class="fm-group">
        <button type="button" class="fm-row" role="menuitem" data-testid="open-settings" onclick={() => run(onsettings)}><Settings size={20} /><span class="fm-name">settings</span></button>
        {#if updates}<button type="button" class="fm-row" role="menuitem" data-testid="menu-updates" onclick={() => run(updates.act)}><RefreshCw size={20} /><span class="fm-name">updates</span><span class="fm-value">{updatesValue}</span></button>{/if}
{#if place === LogoPlace.Header}<button type="button" class="fm-row" role="menuitem" data-testid="menu-account" onclick={() => show(LogoPage.Account)}><CircleUser size={20} /><span class="fm-name">account</span><span class="fm-value">{accountValue}</span><ChevronRight size={16} /></button>{/if}
        <button type="button" class="fm-row" role="menuitem" data-testid="menu-plan" onclick={() => run(() => onlink(PLAN_URL))}><CreditCard size={20} /><span class="fm-name">plan</span></button>
      </div>
      {#if project}
        <div class="fm-group">
          <button type="button" class="fm-row" role="menuitem" data-testid="menu-reveal" onclick={() => run(project.reveal)}><FolderOpen size={20} /><span class="fm-name">show the folder</span></button>
          <button type="button" class="fm-row" role="menuitem" data-testid="menu-close-project" onclick={() => run(project.close)}><X size={20} /><span class="fm-name">close this project</span></button>
        </div>
      {/if}
      <div class="fm-group">
        <button type="button" class="fm-row" role="menuitem" data-testid="connect-agent" onclick={() => run(onconnect)}><Plug size={20} /><span class="fm-name">connect your agent</span></button>
        {#if signIn}<button type="button" class="fm-row" role="menuitem" data-testid="menu-app-sign-in" onclick={() => (signIn.synced ? show(LogoPage.SignIn) : run(signIn.ask))}><KeyRound size={20} /><span class="fm-name">app sign-in</span><span class="fm-value">{signIn.status}</span>{#if signIn.synced}<ChevronRight size={16} />{/if}</button>{/if}
        <button type="button" class="fm-row" role="menuitem" data-testid="menu-plugins" onclick={() => show(LogoPage.Plugins)}><Puzzle size={20} /><span class="fm-name">plugins</span><ChevronRight size={16} /></button>
      </div>
      <MenuRows groups={rows} onclose={close} />
      <div class="fm-group">
        <button type="button" class="fm-row" role="menuitem" data-testid="menu-news" onclick={() => run(() => onlink(LINKS.changelog))}><Sparkles size={20} /><span class="fm-name">what's new</span></button>
        <button type="button" class="fm-row" role="menuitem" data-testid="menu-help" onclick={() => run(() => onlink(LINKS.docs))}><CircleHelp size={20} /><span class="fm-name">help</span></button>
        <button type="button" class="fm-row" role="menuitem" data-testid="menu-shortcuts" onclick={() => show(LogoPage.Shortcuts)}><Keyboard size={20} /><span class="fm-name">shortcuts</span><ChevronRight size={16} /></button>
        <button type="button" class="fm-row" role="menuitem" data-testid="menu-feedback" onclick={() => show(LogoPage.Feedback)}><MessageText size={20} /><span class="fm-name">tell us something</span><ChevronRight size={16} /></button>
      </div>
    {:else}
      <div class="fm-head">
        <button type="button" class="fm-back" aria-label="Back" onclick={back}><ArrowLeft size={18} /></button>
        <span>{page}</span>
      </div>
      <div class="fm-scroll">
        {@render pages[page]?.()}
        {#if page === LogoPage.Account}
          <div class="fm-group">
            {#if signedIn}
              <div class="fm-row" data-testid="account-email"><CircleUser size={20} /><span class="fm-name">{account.email}</span>{#if roleOfAccount(account)}<span class="fm-value" data-testid="account-role">{roleOfAccount(account)}</span>{/if}</div>
              <button type="button" class="fm-row" role="menuitem" data-testid="sign-out" onclick={() => run(() => onaccount(ToHost.SignOut))}><span class="fm-name">sign out</span></button>
            {:else if account.state === AccountState.Waiting}
              <div class="fm-row"><span class="fm-name">waiting for the browser</span></div>
              <button type="button" class="fm-row" role="menuitem" data-testid="cancel-sign-in" onclick={() => run(() => onaccount(ToHost.CancelSignIn))}><span class="fm-name">cancel</span></button>
            {:else}
              <button type="button" class="fm-row" role="menuitem" data-testid="sign-in" onclick={() => run(() => onaccount(ToHost.SignIn))}><span class="fm-name">sign in</span><span class="fm-value">optional</span></button>
            {/if}
          </div>
        {:else if page === LogoPage.SignIn}
          <div class="fm-group">{@render signIn?.rows()}</div>
        {:else if page === LogoPage.Plugins}
          <div class="fm-group">
            {#each commands as command (command.plugin + command.entry.id)}
              <button type="button" class="fm-row" role="menuitem" data-testid="plugin-command" onclick={() => run(() => oncommand(command.plugin, command.entry.id))}><span class="fm-name">{command.entry.title}</span></button>
            {/each}
            <button type="button" class="fm-row" role="menuitem" data-testid="open-plugins" onclick={() => run(onplugins)}><span class="fm-name">browse plugins</span></button>
          </div>
        {:else if page === LogoPage.Shortcuts}
          <div class="fm-group">
            {#each shortcutRows(shell) as row (row.name)}
              <div class="fm-row"><span class="fm-name">{row.name}</span><span class="fm-value">{keysOf(row.keys)}</span></div>
            {/each}
          </div>
        {:else if page === LogoPage.Feedback}
          <div class="fm-group">
            {#each help as link (link.label)}
              <button type="button" class="fm-row" role="menuitem" onclick={() => run(() => onlink(link.url))}>{#if link.label === 'Report a problem'}<Bug size={20} />{:else if link.label === 'Documentation'}<BookOpen size={20} />{:else}<MessageText size={20} />{/if}<span class="fm-name">{link.label.toLowerCase()}</span></button>
            {/each}
          </div>
        {/if}
      </div>
    {/if}
  </div>
{/if}

<style>
  .mark {
    display: grid;
    place-items: center;
    width: var(--sh-h36);
    height: var(--sh-h36);
    padding: 0;
    border: 0;
    border-radius: 11px;
    background: none;
    outline: none;
    cursor: pointer;
  }

  .mark.bare {
    display: none;
  }

  .mark:focus-visible {
    box-shadow: 0 0 0 1.5px rgb(255 255 255 / 0.35);
  }

  .logomenu.header {
    top: 60px;
    left: 12px;
  }

  .logomenu {
    position: fixed;
    z-index: 80;
    top: var(--logo-top, 14px);
    left: 56px;
    width: 340px;
    max-height: calc(100vh - 56px);
    box-sizing: border-box;
    padding: 8px;
    overflow: auto;
    border-radius: var(--sh-r-menu);
    background: var(--sh-card);
    box-shadow: var(--sh-shadow);
  }
</style>
