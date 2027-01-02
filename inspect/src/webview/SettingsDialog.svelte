<script lang="ts">
  import { onMount, tick } from 'svelte';
  import Search from '@lucide/svelte/icons/search';
  import X from '@lucide/svelte/icons/x';
  import { CompactChoice as CompactKind } from '../host/ai/auto-compact';
  import { Place } from '../host/settings-safe/snapshot';
  import { ToHost, type HostMessage } from '../messages';
  import { Control, controlOf, type SettingKey, type SettingRow, type SettingValue, type Settings } from '../settings';
  import { ai } from './ai-state.svelte';
  import CompactChoice from './CompactChoice.svelte';
  import { DialogSize } from './dialog';
  import Dialog from './Dialog.svelte';
  import type { DesktopPreferences, PreferencesBridge } from './host';
  import type { ShortcutRow } from './logo-menu';
  import { pending } from './pending';
  import { backups } from './settings-state.svelte';
  import { rowsFound, rowsOf, Topic, TOPICS, type TopicAction } from './settings-topics';
  import { chooseSetting, view } from './view-actions.svelte';
  import { MoveSetting } from './view-manners';

  type Props = {
    start?: Topic;
    values: Settings | null;
    hidden: SettingKey[];
    actions: Partial<Record<Topic, TopicAction[]>>;
    shortcuts: ShortcutRow[];
    preferences?: PreferencesBridge;
    onsetting: (key: SettingKey, value: SettingValue) => unknown;
    tohost: (message: HostMessage) => void;
    onclose: () => void;
  };

  type Switched = Exclude<keyof DesktopPreferences, 'editorPort'>;

  const AUTO_PORT = 0;
  const PORT_MIN = 1024;
  const PORT_MAX = 65535;
  const PLACE_LABEL: Record<Place, string> = { [Place.Project]: 'Project', [Place.Home]: 'Backup folder' };
  const MOVES: { value: MoveSetting; label: string }[] = [
    { value: MoveSetting.Always, label: 'Always' },
    { value: MoveSetting.Asked, label: 'When I ask' },
    { value: MoveSetting.Never, label: 'Never' }
  ];
  const DESKTOP_ROWS: { key: Switched; label: string; hint: string }[] = [
    { key: 'reopenOnLaunch', label: 'Open last projects on launch', hint: 'Reopen the folders that were open when you quit.' },
    { key: 'automaticUpdates', label: 'Automatic updates', hint: 'Check for a new version on launch and every few hours.' },
    { key: 'cloud', label: 'Feega Cloud (beta)', hint: 'Share and comment through Feega Cloud. Applies to projects opened from now on.' }
  ];

  let { start = Topic.Window, values, hidden, actions, shortcuts, preferences, onsetting, tohost, onclose }: Props = $props();

  let picked = $state<Topic | null>(null);
  let query = $state('');
  let desktop = $state<DesktopPreferences | null>(null);
  let page = $state<HTMLElement>();

  const topic = $derived(picked ?? start);
  const searching = $derived(query.trim() !== '');
  const agents = $derived(ai.agents.filter((agent) => agent.installed));
  const filled = (one: Topic) => one === Topic.Backups || one === Topic.Shortcuts || rowsOf(one, hidden).length > 0 || (actions[one]?.length ?? 0) > 0 || (one === Topic.Desktop && desktop !== null);
  const topics = $derived(Object.values(Topic).filter(filled));
  const rows = $derived(searching ? rowsFound(query, hidden) : rowsOf(topic, hidden));

  onMount(() => {
    tohost({ kind: ToHost.SettingsList });
    void preferences?.read().then((read) => (desktop = read));
  });

  const valueOf = (row: SettingRow): SettingValue => values?.[row.key] ?? row.fallback;
  const timeOf = (at: number) => new Date(at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const fieldOf = (event: Event) => event.currentTarget as HTMLInputElement;

  function show(next: Topic) {
    picked = next;
    query = '';
    void tick().then(() => page?.scrollTo(0, 0));
  }

  function act(action: TopicAction) {
    action.stays || onclose();
    action.run?.();
  }

  async function prefer(change: Partial<DesktopPreferences>) {
    desktop = (await preferences?.write(change)) ?? desktop;
  }

  function escape() {
    searching ? (query = '') : onclose();
  }
</script>

{#snippet line(id: string, label: string, hint: string | undefined, control: import('svelte').Snippet)}
  <div class="line" data-testid="settings-row" data-row={id}>
    <div class="words"><span class="label" id="set-{id}">{label}</span>{#if hint}<span class="hint">{hint}</span>{/if}</div>
    <div class="control">{@render control()}</div>
  </div>
{/snippet}

{#snippet toggle(label: string, on: boolean, change: (on: boolean) => unknown)}
  <span class="switch"><input type="checkbox" role="switch" checked={on} aria-label={label} use:pending={(event) => change(fieldOf(event).checked)} /><span class="track"></span></span>
{/snippet}

{#snippet setting(row: SettingRow)}
  {#snippet control()}
    {#if controlOf(row) === Control.Switch}
      {@render toggle(row.label, Boolean(valueOf(row)), (on) => onsetting(row.key, on))}
    {:else if row.choices}
      <select value={String(valueOf(row))} aria-label={row.label} use:pending={(event) => onsetting(row.key, fieldOf(event).value)}>
        {#each row.choices as choice (choice.value)}<option value={choice.value}>{choice.label}</option>{/each}
      </select>
    {:else}
      <input type="text" value={String(valueOf(row))} placeholder="auto" aria-label={row.label} use:pending={(event) => onsetting(row.key, fieldOf(event).value.trim())} />
    {/if}
  {/snippet}
  {@render line(row.key, row.label, row.hint, control)}
{/snippet}

{#snippet actionRow(action: TopicAction)}
  {#snippet control()}
    {#if action.button && action.run}<button type="button" class="button" aria-label="{action.button}: {action.label}" onclick={() => act(action)}>{action.button}</button>{/if}
  {/snippet}
  {@render line(action.id, action.label, action.hint, control)}
{/snippet}

{#snippet agentRows()}
  {#if view.live}
    {#snippet moves()}
      <select value={view.setting} aria-label="Your agent may move my view" onchange={(event) => chooseSetting(event.currentTarget.value as MoveSetting)}>
        {#each MOVES as move (move.value)}<option value={move.value}>{move.label}</option>{/each}
      </select>
    {/snippet}
    {@render line('move-view', 'Your agent may move my view', 'Whether an agent can switch the page or tab you look at.', moves)}
  {/if}
  {#if agents.length}
    <h3>Helpers may use</h3>
    {#each agents as agent (agent.id)}
      {#snippet helper()}{@render toggle(`${agent.label} for helpers`, agent.helpers !== false, (allowed) => tohost({ kind: ToHost.AiHelper, provider: agent.id, allowed }))}{/snippet}
      {@render line(`helper-${agent.id}`, agent.label, agent.billing === 'by use' ? 'Billed by use.' : undefined, helper)}
    {/each}
    <h3>Compact long chats at</h3>
    <p class="hint">Applies the next time an agent starts. Chats already running keep their limit.</p>
    {#snippet everyone()}<CompactChoice setting={ai.compact.all} limit={ai.usage?.size ?? null} supported={true} who="the agent" testid="settings-compact-all" onchange={(next) => tohost({ kind: ToHost.AiCompact, target: { scope: 'all' }, setting: next })} />{/snippet}
    {@render line('compact-all', 'All agents', undefined, everyone)}
    {#each agents as agent (agent.id)}
      {#snippet compact()}<CompactChoice setting={ai.compact.providers[agent.id] ?? { kind: CompactKind.Agent }} limit={ai.usage?.size ?? null} supported={agent.compacts === true} who={agent.label} testid="settings-compact-{agent.id}" onchange={(next) => tohost({ kind: ToHost.AiCompact, target: { scope: 'provider', provider: agent.id }, setting: next })} />{/snippet}
      {@render line(`compact-${agent.id}`, agent.label, undefined, compact)}
    {/each}
  {/if}
{/snippet}

{#snippet desktopRows(now: DesktopPreferences)}
  {#snippet port()}<input type="number" min={PORT_MIN} max={PORT_MAX} placeholder="auto" aria-label="Editor port" value={now.editorPort === AUTO_PORT ? '' : now.editorPort} use:pending={(event) => prefer({ editorPort: Number(fieldOf(event).value) || AUTO_PORT })} />{/snippet}
  {@render line('editor-port', 'Editor port', 'Port of the first project. Others take the next free one.', port)}
  {#each DESKTOP_ROWS as row (row.key)}
    {#snippet control()}{@render toggle(row.label, now[row.key], (on) => prefer({ [row.key]: on }))}{/snippet}
    {@render line(row.key, row.label, row.hint, control)}
  {/each}
{/snippet}

{#snippet backupRows()}
  <p class="hint">Feega keeps copies of your project settings. Restoring one replaces the current settings.</p>
  {#each backups.snapshots as snapshot (snapshot.id)}
    {#snippet restore()}<button type="button" class="button" aria-label="Restore {timeOf(snapshot.at)}" onclick={() => tohost({ kind: ToHost.SettingsRestore, id: snapshot.id })}>Restore</button>{/snippet}
    {@render line(snapshot.id, timeOf(snapshot.at), `${snapshot.reason} · ${snapshot.files} files · ${PLACE_LABEL[snapshot.place]}`, restore)}
  {:else}
    <p class="none">No backups yet.</p>
  {/each}
{/snippet}

{#snippet shortcutRows()}
  {#each shortcuts as row (row.keys)}
    {#snippet keys()}<kbd>{row.keys}</kbd>{/snippet}
    {@render line(row.keys, row.name, undefined, keys)}
  {/each}
{/snippet}

<Dialog label="Settings" testid="settings-dialog" size={DialogSize.Wide} onescape={escape} {onclose}>
  <div class="panel">
    <nav aria-label="Settings topics">
      <label class="search"><Search size={14} /><input type="search" placeholder="Search settings" aria-label="Search settings" data-testid="settings-search" bind:value={query} /></label>
      <div class="topics">
        {#each topics as one (one)}
          {@const Icon = TOPICS[one].icon}
          <button type="button" class="topic" class:on={!searching && topic === one} aria-current={!searching && topic === one ? 'page' : undefined} data-testid="settings-topic-{one}" onclick={() => show(one)}><Icon size={16} /><span>{TOPICS[one].label}</span></button>
        {/each}
      </div>
    </nav>
    <section aria-labelledby="settings-title">
      <header>
        <h2 id="settings-title" data-testid="settings-title">{searching ? 'Search results' : TOPICS[topic].label}</h2>
        <button type="button" class="close" aria-label="Close settings" data-testid="settings-close" onclick={onclose}><X size={16} /></button>
      </header>
      <div class="page" data-testid="settings-page" bind:this={page}>
        {#each rows as row (row.key)}{@render setting(row)}{/each}
        {#if searching}
          {#if rows.length === 0}<p class="none">No setting matches "{query.trim()}".</p>{/if}
        {:else}
          {#each actions[topic] ?? [] as action (action.id)}{@render actionRow(action)}{/each}
          {#if topic === Topic.Agents}{@render agentRows()}{/if}
          {#if topic === Topic.Desktop && desktop}{@render desktopRows(desktop)}{/if}
          {#if topic === Topic.Backups}{@render backupRows()}{/if}
          {#if topic === Topic.Shortcuts}{@render shortcutRows()}{/if}
        {/if}
      </div>
    </section>
  </div>
</Dialog>

<style>
  .panel {
    display: grid;
    grid-template-columns: 220px minmax(0, 1fr);
    height: min(640px, calc(100vh - 64px));
    min-height: 0;
  }

  nav {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-height: 0;
    padding: 16px 12px;
    border-right: 1px solid var(--ui-divider);
  }

  .search {
    display: flex;
    flex: none;
    align-items: center;
    gap: 8px;
    height: 32px;
    padding: 0 10px;
    border-radius: 8px;
    background: var(--ui-input);
    color: var(--ui-text-2);
  }

  .search:focus-within {
    box-shadow: 0 0 0 1.5px var(--ui-accent);
  }

  .search input {
    flex: 1;
    min-width: 0;
    padding: 0;
    border: 0;
    outline: none;
    background: none;
    color: var(--ui-text);
    font: inherit;
    appearance: none;
  }

  .search input:focus-visible {
    outline: none;
    box-shadow: none;
  }

  .topics {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-height: 0;
    overflow-y: auto;
  }

  .topic {
    display: flex;
    flex: none;
    align-items: center;
    gap: 10px;
    height: 32px;
    padding: 0 10px;
    border: 0;
    border-radius: 8px;
    outline: none;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    text-align: left;
    white-space: nowrap;
    cursor: pointer;
  }

  .topic:hover,
  .topic.on {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  section {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }

  header {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: space-between;
    padding: 16px 16px 8px 24px;
  }

  h2 {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
  }

  h3 {
    margin: 20px 0 4px;
    font-size: inherit;
    font-weight: 600;
  }

  .close {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: 8px;
    outline: none;
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .close:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .page {
    flex: 1;
    min-height: 0;
    padding: 0 24px 24px;
    overflow-y: scroll;
  }

  .line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 24px;
    min-height: 48px;
    padding: 10px 0;
    box-sizing: border-box;
    border-bottom: 1px solid var(--ui-divider);
  }

  .line:last-child {
    border-bottom: 0;
  }

  .words {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }

  .label {
    overflow-wrap: anywhere;
  }

  .hint,
  .none {
    margin: 0;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    line-height: 1.45;
  }

  .none {
    padding: 16px 0;
  }

  .control {
    flex: none;
    min-width: 0;
    max-width: 50%;
  }

  .control :global(select),
  .control :global(input:not([type='checkbox'])),
  .button {
    box-sizing: border-box;
    max-width: 100%;
    height: 30px;
    padding: 0 10px;
    border: 0;
    border-radius: 8px;
    outline: none;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  .control :global(input:not([type='checkbox'])) {
    width: 200px;
  }

  .button {
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
  }

  .button:hover {
    filter: brightness(1.2);
  }

  .topic:focus-visible,
  .close:focus-visible,
  .button:focus-visible,
  .control :global(select:focus-visible),
  .control :global(input:focus-visible),
  .switch input:focus-visible + .track {
    box-shadow: 0 0 0 1.5px var(--ui-accent);
  }

  .switch {
    position: relative;
    display: block;
    width: 36px;
    height: 22px;
  }

  .switch input {
    position: absolute;
    inset: 0;
    z-index: 1;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }

  .track {
    display: block;
    height: 100%;
    border-radius: 11px;
    background: color-mix(in srgb, var(--ui-text) 24%, transparent);
    transition: background 120ms;
  }

  .track::after {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: #fff;
    content: '';
    transition: transform 120ms;
  }

  .switch input:checked + .track {
    background: var(--ui-accent);
  }

  .switch input:checked + .track::after {
    transform: translateX(14px);
  }

  kbd {
    color: var(--ui-text-2);
    font: inherit;
  }

  @media (prefers-reduced-motion: reduce) {
    .track,
    .track::after {
      transition: none;
    }
  }

  @media (max-width: 600px) {
    .panel {
      grid-template: auto minmax(0, 1fr) / minmax(0, 1fr);
      height: calc(100dvh - 32px);
    }

    nav {
      padding: 12px 12px 8px;
      border-right: 0;
      border-bottom: 1px solid var(--ui-divider);
    }

    .search {
      height: 44px;
    }

    .topics {
      flex-direction: row;
      overflow-x: auto;
      scrollbar-width: none;
    }

    header {
      padding: 8px 8px 0 16px;
    }

    .close {
      width: 44px;
    }

    .page {
      padding: 0 16px 16px;
    }

    .line {
      gap: 16px;
    }

    .control :global(select),
    .control :global(input:not([type='checkbox'])) {
      height: 44px;
    }

    .control :global(input:not([type='checkbox'])) {
      width: 100%;
    }
  }
</style>
