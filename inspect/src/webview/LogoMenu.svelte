<script lang="ts">
  import type { Snippet } from 'svelte';
  import KeyRound from '@lucide/svelte/icons/key-round';
  import FolderOpen from '@lucide/svelte/icons/folder-open';
  import X from '@lucide/svelte/icons/x';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import BookOpen from '@lucide/svelte/icons/book-open';
  import Bug from '@lucide/svelte/icons/bug';
  import Check from '@lucide/svelte/icons/check';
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
  import { groupedSettings, helpLinks, LINKS, type ReportFacts, type SettingKey, type SettingRow, type SettingValue, type Settings as SettingsMap } from '../settings';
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
    values: SettingsMap | null;
    onsetting: (key: SettingKey, value: SettingValue) => unknown;
    onsettings?: () => void;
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

  let { signIn, account, onaccount, facts, values, onsetting, onsettings, commands, oncommand, onplugins, onconnect, onlink, updates, project, place = LogoPlace.Rail, summon = 0, bare = false, rows = [], pages = {} }: Props = $props();

  let open = $state(false);
  let page = $state<LogoPage>(LogoPage.Root);
  let groupName = $state('');
  let choiceKey = $state('');

  const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform);
  const keysOf = (keys: string) => (isMac ? keys : keys.replace('⇧', 'Shift+').replace('⌘', 'Ctrl+'));
  const groups = groupedSettings();
  const help = $derived(helpLinks(facts));
  const group = $derived(groups.find((one) => one.group === groupName));
  const choiceRow = $derived(groups.flatMap((one) => one.rows).find((row) => row.key === choiceKey));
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

  function valueOf(row: SettingRow): SettingValue {
    return values?.[row.key] ?? row.fallback;
  }

  function wordsOf(row: SettingRow): string {
    const value = valueOf(row);
    if (typeof row.fallback === 'boolean') {
      return value ? 'on' : 'off';
    }
    return row.choices?.find((choice) => choice.value === value)?.label ?? String(value);
  }

  function pick(row: SettingRow) {
    if (typeof row.fallback === 'boolean') {
      onsetting(row.key, !valueOf(row));
      return;
    }
    if (row.choices) {
      choiceKey = row.key;
      show(LogoPage.Choice);
    }
  }

  function back() {
    page = page === LogoPage.Choice ? LogoPage.Group : page === LogoPage.Group ? LogoPage.Settings : LogoPage.Root;
  }

  function typing(event: KeyboardEvent) {
    if (event.key !== 'Escape') {
      event.stopPropagation();
    }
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
  <svg width="17" height="17" viewBox="0 0 16 16" aria-hidden="true"><circle cx="5" cy="5" r="3.2" fill="#ff5a1f" /><circle cx="11" cy="5" r="3.2" fill="#ff8a3d" /><circle cx="5" cy="11" r="3.2" fill="#ff8a3d" /><circle cx="11" cy="11" r="3.2" fill="#ff5a1f" /></svg>
</button>

{#if open}
  <div class="fmenu logomenu {place}" role="menu" data-testid="logo-menu" bind:this={menuEl} data-page={page}>
    {#if page === LogoPage.Root}
      <div class="fm-group">
        <button type="button" class="fm-row" role="menuitem" data-testid="open-settings" onclick={() => (onsettings ? run(onsettings) : show(LogoPage.Settings))}><Settings size={20} /><span class="fm-name">settings</span>{#if !onsettings}<ChevronRight size={16} />{/if}</button>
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
        <span>{page === LogoPage.Group ? groupName.toLowerCase() : page === LogoPage.Choice ? (choiceRow?.label ?? '').toLowerCase() : page}</span>
      </div>
      <div class="fm-scroll">
        {@render pages[page]?.()}
        {#if page === LogoPage.Settings}
          <div class="fm-group">
            <div class="fm-row" data-testid="menu-version"><span class="fm-name">version</span><span class="fm-value">{facts?.version ?? ''}</span></div>
            {#each groups as one (one.group)}
              <button type="button" class="fm-row" role="menuitem" onclick={() => ((groupName = one.group), show(LogoPage.Group))}><span class="fm-name">{one.group.toLowerCase()}</span><ChevronRight size={16} /></button>
            {/each}
          </div>
        {:else if page === LogoPage.Group}
          <div class="fm-group">
            {#each group?.rows ?? [] as row (row.key)}
              {#if typeof row.fallback === 'string' && !row.choices}
                <label class="fm-row" title={row.hint}><span class="fm-name">{row.label}</span><input class="fm-field" type="text" value={String(valueOf(row))} placeholder="auto" onkeydown={typing} onchange={(event) => onsetting(row.key, (event.currentTarget as HTMLInputElement).value)} /></label>
              {:else}
                <button type="button" class="fm-row" role="menuitem" title={row.hint} onclick={() => pick(row)}><span class="fm-name">{row.label}</span><span class="fm-value">{wordsOf(row)}</span>{#if row.choices}<ChevronRight size={16} />{/if}</button>
              {/if}
            {/each}
          </div>
        {:else if page === LogoPage.Choice}
          <div class="fm-group">
            {#each choiceRow?.choices ?? [] as choice (choice.value)}
              <button type="button" class="fm-row" role="menuitemradio" aria-checked={valueOf(choiceRow!) === choice.value} onclick={() => (onsetting(choiceRow!.key, choice.value), back())}><span class="fm-name">{choice.label}</span>{#if valueOf(choiceRow!) === choice.value}<Check size={18} />{/if}</button>
            {/each}
          </div>
        {:else if page === LogoPage.Account}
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
            {#each shortcutRows(onsettings ? HostShell.Desktop : HostShell.Browser) as row (row.name)}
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

  .fm-field {
    width: 50%;
    min-width: 0;
    height: var(--sh-h36);
    padding: 0 12px;
    border: 0;
    border-radius: 12px;
    background: var(--sh-hover);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--sh-t15);
    outline: none;
  }
</style>
