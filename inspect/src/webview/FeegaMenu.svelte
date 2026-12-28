<script lang="ts">
  import { holdOpen } from './open-panels';
  import { pending } from './pending';
  import { DropdownMenu } from 'bits-ui';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Check from '@lucide/svelte/icons/check';
  import CircleUser from '@lucide/svelte/icons/circle-user-round';
  import type { Contributed } from '@feega/plugin-api/host';
  import SupportList from './SupportList.svelte';
  import { SHORTCUTS } from './shortcuts-list';
  import type { WhatsNew } from '../host/whats-new';
  import { isGuestAccount, roleOfAccount, type AccountView } from './visitor-account';
  import { AccountState, type CloudAction, type CloudState, ToHost } from '../messages';
  import { cloudRowsOf, refusalHintOf } from './cloud-menu';
  import type { Team } from '../host/teams';
  import { teamMenuOf } from './team-view';
  import { githubRowOf } from './github-view';
  import type { GithubMenu } from '../host/github-account';
  import type { SupportItem } from '../support';
  import { groupedSettings, helpLinks, type ReportFacts, type SettingKey, type SettingValue, type Settings } from '../settings';

  const PLAN_URL = 'https://oh.feega.app/app/settings/billing';

  let { comments = null, oncomments = () => undefined, onconnect = () => undefined, onsettings, commands = [], oncommand = () => undefined, onplugins = () => undefined, values, facts, account, support = [], teams = [], onteam = () => undefined, onmanage = () => undefined, onaccount, onsupport = () => undefined, onsetting, onlink, cloud = null, oncloud = () => undefined, github = null, ongithub = () => undefined, branch = null, onbranch = () => undefined, notes = null, onprojectsignin, onmemory }: { onmemory?: () => void; onprojectsignin?: () => void; notes?: { whatsNew: WhatsNew | null; update: string | null; updateHow: string | null } | null; comments?: { unread: string } | null; oncomments?: () => void; branch?: string | null; onbranch?: () => void; onconnect?: () => void; github?: GithubMenu | null; ongithub?: () => void; cloud?: CloudState | null; oncloud?: (action: CloudAction) => void; onsettings?: () => void; commands?: Contributed[]; oncommand?: (plugin: string, command: string) => void; onplugins?: () => void; values: Settings | null; facts: ReportFacts | null; account: AccountView; support?: SupportItem[]; teams?: Team[]; onteam?: (id: string) => void; onmanage?: () => void; onaccount: (kind: ToHost.SignIn | ToHost.CancelSignIn | ToHost.SignOut) => void; onsupport?: (item: SupportItem) => void; onsetting: (key: SettingKey, value: SettingValue) => unknown; onlink: (url: string) => void } = $props();

  const help = $derived(helpLinks(facts));
  const whatsNewLink = $derived(help.find((link) => link.label === "What's new") ?? help[0]);
  const helpRows = $derived(help.filter((link) => link.label !== "What's new"));
  const team = $derived(teamMenuOf(teams));
  const cloudRows = $derived(cloud ? cloudRowsOf(cloud) : []);
  const githubRow = $derived(githubRowOf(github));
  const groups = groupedSettings();
  let open = $state(false);

  $effect(() => {
    if (!open) {
      return;
    }

    return holdOpen({ close: () => (open = false) });
  });

  const typing = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') {
      e.stopPropagation();
    }
  };
</script>

{#snippet sub(label: string)}
  <DropdownMenu.SubTrigger class="dropdown-item fm-item">
    <span class="name">{label}</span>
    <ChevronRight size={12} />
  </DropdownMenu.SubTrigger>
{/snippet}

<div class="menu">
  <DropdownMenu.Root bind:open>
    <DropdownMenu.Trigger class="mark" aria-label="Feega menu" data-testid="feega-menu">
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="5" cy="5" r="3.2" fill="#ff5a1f" /><circle cx="11" cy="5" r="3.2" fill="#ff8a3d" /><circle cx="5" cy="11" r="3.2" fill="#ff8a3d" /><circle cx="11" cy="11" r="3.2" fill="#ff5a1f" /></svg>
      {#if notes?.update || notes?.whatsNew}<span class="news-dot" data-testid="menu-news-dot"></span>{/if}
    </DropdownMenu.Trigger>

    <DropdownMenu.Portal>
      <DropdownMenu.Content class="dropdown-menu fm-menu" side="right" sideOffset={8} align="end" aria-label="Feega">
        <div class="account">
          <CircleUser size={20} />
          {#if account.state === AccountState.SignedIn}
            <p class="email" data-testid="account-email">{account.email}</p>
            {#if roleOfAccount(account)}<span class="hint" data-testid="account-role">{roleOfAccount(account)}</span>{/if}
            <button type="button" class="ghost" data-testid="sign-out" onclick={() => onaccount(ToHost.SignOut)}>Sign out</button>
          {:else if account.state === AccountState.Waiting}
            <p class="hint grow">Waiting for the browser…</p>
            <button type="button" class="ghost" data-testid="cancel-sign-in" onclick={() => onaccount(ToHost.CancelSignIn)}>Cancel</button>
          {:else}
            <p class="hint grow">{isGuestAccount(account) ? 'Viewing as a guest. Sign in to edit.' : account.state === AccountState.Cancelled ? 'Sign-in cancelled or timed out.' : 'Optional. Everything works without an account.'}</p>
            <button type="button" class="sign-in" data-testid="sign-in" onclick={() => onaccount(ToHost.SignIn)}>Sign in</button>
          {/if}
        </div>

        <DropdownMenu.Separator class="dropdown-sep" />

        {#if branch}
          <DropdownMenu.Item class="dropdown-item fm-item" data-testid="menu-branch" onSelect={() => onbranch()}>
            <span class="name">Branch</span>
            <span class="branch-now" data-testid="menu-branch-name">{branch}</span>
          </DropdownMenu.Item>
          <DropdownMenu.Separator class="dropdown-sep" />
        {/if}

        {#if team}
          <p class="hint">Team</p>
          {#if team.switchable}
            <DropdownMenu.Sub>
              <DropdownMenu.SubTrigger class="dropdown-item fm-item" data-testid="team-switcher">
                <span class="name" data-testid="team-current">{team.current.name}</span>
                <ChevronRight size={12} />
              </DropdownMenu.SubTrigger>
              <DropdownMenu.SubContent class="dropdown-menu fm-menu" sideOffset={4}>
                {#each teams as option (option.id)}
                  <DropdownMenu.Item class="dropdown-item fm-item" data-testid="team-option" onSelect={() => onteam(option.id)}>
                    <span class="name">{option.name}</span>
                    {#if option.id === team.current.id}<Check size={12} />{/if}
                  </DropdownMenu.Item>
                {/each}
              </DropdownMenu.SubContent>
            </DropdownMenu.Sub>
          {:else}
            <p class="team-name" data-testid="team-current">{team.current.name}</p>
          {/if}
          <DropdownMenu.Item class="dropdown-item fm-item" data-testid="manage-team" onSelect={() => onmanage()}>Manage team</DropdownMenu.Item>
          <DropdownMenu.Separator class="dropdown-sep" />
        {/if}

        {#if cloud}
          {#if refusalHintOf(cloud)}<p class="hint" data-testid="cloud-refused">{refusalHintOf(cloud)}</p>{/if}
          {#each cloudRows as row (row.action)}
            <DropdownMenu.Item class="dropdown-item fm-item" data-testid="cloud-{row.action}" onSelect={() => oncloud(row.action)}>{row.label}</DropdownMenu.Item>
          {/each}
          <DropdownMenu.Separator class="dropdown-sep" />
        {/if}

        {#if githubRow}
          <DropdownMenu.Item class="dropdown-item fm-item" data-testid="github-account" onSelect={() => ongithub()}>{githubRow}</DropdownMenu.Item>
          <DropdownMenu.Separator class="dropdown-sep" />
        {/if}

        {#if comments}
          <DropdownMenu.Item class="dropdown-item fm-item" data-testid="menu-comments" onSelect={() => oncomments()}>Comments{#if comments.unread}<span class="badge inline" data-testid="comments-badge">{comments.unread}</span>{/if}</DropdownMenu.Item>
        {/if}

        <DropdownMenu.Sub>
          {@render sub('Settings')}
          <DropdownMenu.SubContent class="dropdown-menu fm-menu" sideOffset={4}>
            {#if onsettings}<DropdownMenu.Item class="dropdown-item fm-item" data-testid="open-settings" onSelect={() => onsettings()}>All settings</DropdownMenu.Item>{/if}
              {#each groups as { group, rows } (group)}
                <DropdownMenu.Sub>
                  {@render sub(group)}
                  <DropdownMenu.SubContent class="dropdown-menu fm-menu fm-settings" sideOffset={4}>
                    {#each rows as row (row.key)}
                      {@const value = values?.[row.key] ?? row.fallback}
                      <label class="setting" title={row.hint}>
                        <span class="name" title={row.label}>{row.label}</span>
                        {#if typeof row.fallback === 'boolean'}
                          <span class="switch">
                            <input type="checkbox" role="switch" checked={Boolean(value)} aria-label={row.label} onkeydown={typing} use:pending={(e) => onsetting(row.key, (e.currentTarget as HTMLInputElement).checked)} />
                            <span class="track"></span>
                          </span>
                        {:else if row.choices}
                          <select value={String(value)} onkeydown={typing} use:pending={(e) => onsetting(row.key, (e.currentTarget as HTMLInputElement).value)}>
                            {#each row.choices as choice (choice.value)}<option value={choice.value}>{choice.label}</option>{/each}
                          </select>
                        {:else}
                          <input type="text" value={String(value)} placeholder="auto" onkeydown={typing} use:pending={(e) => onsetting(row.key, (e.currentTarget as HTMLInputElement).value)} />
                        {/if}
                      </label>
                    {/each}
                  </DropdownMenu.SubContent>
                </DropdownMenu.Sub>
              {/each}
            {#if onmemory}<DropdownMenu.Item class="dropdown-item fm-item" data-testid="menu-memory" onSelect={() => onmemory()}>Goals and memory</DropdownMenu.Item>{/if}
            {#if onprojectsignin}<DropdownMenu.Item class="dropdown-item fm-item" data-testid="menu-project-sign-in" onSelect={() => onprojectsignin()}>Sign in to the project</DropdownMenu.Item>{/if}
          </DropdownMenu.SubContent>
        </DropdownMenu.Sub>

        {#if notes?.update || notes?.whatsNew}
          <DropdownMenu.Sub>
            {@render sub("What's new")}
            <DropdownMenu.SubContent class="dropdown-menu fm-menu" sideOffset={4}>
              {#if notes.update}
                <p class="hint" data-testid="notice-update">Feega {notes.update} is out</p>
                {#if notes.updateHow}<p class="hint">{notes.updateHow}</p>{/if}
              {/if}
              {#if notes.whatsNew}
                <p class="hint" data-testid="notice-whats-new">New in Feega {notes.whatsNew.version}</p>
                {#each notes.whatsNew.highlights as line (line)}<p class="hint">{line}</p>{/each}
              {/if}
            </DropdownMenu.SubContent>
          </DropdownMenu.Sub>
        {:else}
          <DropdownMenu.Item class="dropdown-item fm-item" data-testid="whats-new" onSelect={() => onlink(whatsNewLink.url)}>What's new</DropdownMenu.Item>
        {/if}

        <DropdownMenu.Sub>
          {@render sub('Help')}
          <DropdownMenu.SubContent class="dropdown-menu fm-menu" sideOffset={4}>
            {#each helpRows as link (link.label)}
              <DropdownMenu.Item class="dropdown-item fm-item" onSelect={() => onlink(link.url)}>{link.label}</DropdownMenu.Item>
            {/each}
            <DropdownMenu.Sub>
              {@render sub('Keyboard shortcuts')}
              <DropdownMenu.SubContent class="dropdown-menu fm-menu" sideOffset={4} data-testid="shortcuts-list">
                {#each SHORTCUTS as row (row.keys)}
                  <p class="hint shortcut"><span>{row.does}</span><kbd>{row.keys}</kbd></p>
                {/each}
              </DropdownMenu.SubContent>
            </DropdownMenu.Sub>

            <DropdownMenu.Sub>
              {@render sub('Support Feega')}
              <DropdownMenu.SubContent class="dropdown-menu fm-menu fm-support" sideOffset={4}>
                <SupportList done={support} onact={onsupport} />
              </DropdownMenu.SubContent>
            </DropdownMenu.Sub>

            <p class="hint">Feega {facts?.version ?? ''}{facts ? ` · ${facts.framework} · ${facts.styling}` : ''}</p>
          </DropdownMenu.SubContent>
        </DropdownMenu.Sub>

        <DropdownMenu.Sub>
          {@render sub('Plugins')}
          <DropdownMenu.SubContent class="dropdown-menu fm-menu" sideOffset={4}>
            {#each commands as command (command.plugin + command.entry.id)}
              <DropdownMenu.Item class="dropdown-item fm-item" data-testid="plugin-command" onSelect={() => oncommand(command.plugin, command.entry.id)}>{command.entry.title}</DropdownMenu.Item>
            {/each}
            <DropdownMenu.Item class="dropdown-item fm-item" data-testid="open-plugins" onSelect={() => onplugins()}>Browse plugins</DropdownMenu.Item>
          </DropdownMenu.SubContent>
        </DropdownMenu.Sub>

        <DropdownMenu.Item class="dropdown-item fm-item" data-testid="connect-agent" onSelect={() => onconnect()}>Connect your agent</DropdownMenu.Item>
        <DropdownMenu.Item class="dropdown-item fm-item" data-testid="menu-plan" onSelect={() => onlink(PLAN_URL)}>Plan</DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>
</div>

<style>
  .news-dot {
    position: absolute;
    top: 4px;
    right: 4px;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #ff5100;
  }

  .shortcut {
    display: flex;
    justify-content: space-between;
    gap: 24px;
  }

  .shortcut kbd {
    color: var(--ui-text);
    font: inherit;
  }

  .menu {
    position: relative;
  }

  .menu :global(.mark) {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-md, 8px);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .menu :global(.mark:hover),
  .menu :global(.mark[data-state='open']) {
    background: var(--ui-input);
  }

  :global(.fm-menu) {
    width: 280px;
    max-height: calc(100vh - 48px);
    overflow-y: auto;
    outline: none;
  }

  :global(.fm-settings) {
    width: 320px;
  }

  :global(.fm-support) {
    width: 300px;
  }

  :global(.fm-item) {
    box-sizing: border-box;
    height: 32px;
    justify-content: space-between;
  }

  .account {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 40px;
    padding: 0 8px;
    color: var(--ui-text-2);
  }

  .sign-in,
  .ghost {
    flex: none;
    height: 24px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    font: inherit;
    font-size: var(--ui-text-sm);
    font-weight: 500;
    cursor: pointer;
  }

  .sign-in {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .sign-in:hover {
    filter: brightness(1.1);
  }

  .ghost {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .setting {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--ui-space-2);
    height: 32px;
    padding: 0 8px;
    font-size: var(--ui-text-sm);
  }

  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .setting select,
  .setting input[type='text'] {
    flex: none;
    box-sizing: border-box;
    width: 128px;
    height: 24px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  .setting select:focus-visible,
  .setting input[type='text']:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: 0;
  }

  .switch {
    display: flex;
    flex: none;
  }

  .switch input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .track {
    position: relative;
    flex: none;
    width: 30px;
    height: 18px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-line-strong);
    transition: background var(--ui-dur-fast);
  }

  .track::after {
    content: '';
    position: absolute;
    top: 2px;
    left: 2px;
    width: 14px;
    height: 14px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-thumb);
    transition: transform var(--ui-dur-fast);
  }

  .switch input:checked + .track {
    background: var(--ui-accent);
  }

  .switch input:checked + .track::after {
    transform: translateX(12px);
  }

  .switch input:focus-visible + .track {
    outline: 2px solid var(--ui-accent);
  }

  .email {
    flex: 1;
    min-width: 0;
    margin: 0;
    overflow: hidden;
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .team-name {
    margin: 0;
    padding: 0 8px;
    height: 32px;
    display: flex;
    align-items: center;
    overflow: hidden;
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .branch-now {
    min-width: 0;
    margin-left: auto;
    overflow: hidden;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .hint {
    margin: 2px 8px 4px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .hint.grow {
    flex: 1;
    margin: 0;
  }
</style>
