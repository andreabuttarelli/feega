<script lang="ts">
  import { onMount } from 'svelte';
  import { ToHost, type ChangeRow } from '../messages';
  import { Place } from '../host/settings-safe/snapshot';
  import { toHost } from './host';
  import PhoneDevices from './PhoneDevices.svelte';
  import ViewSetting from './ViewSetting.svelte';
  import { view } from './view-actions.svelte';
  import { backups } from './settings-state.svelte';

  let { rows }: { rows: ChangeRow[] } = $props();

  let listing = $state(false);

  onMount(() => toHost({ kind: ToHost.SettingsList }));

  const PLACE_LABEL: Record<Place, string> = { [Place.Project]: 'Project', [Place.Home]: 'Backup folder' };
  const files = $derived([...new Set(rows.flatMap((row) => row.files))]);
  const timeOf = (at: number) => new Date(at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  function toggle() {
    listing = !listing;
    listing && toHost({ kind: ToHost.SettingsList });
  }
</script>

<section class="settings" data-testid="feega-settings">
  {#if backups.unsafe}
    <div class="notice" data-testid="settings-notice">
      <p>Commit your Feega settings so they're safe.</p>
      <button type="button" class="link" data-testid="settings-notice-dismiss" onclick={() => toHost({ kind: ToHost.SettingsNoticeDismiss })}>Dismiss</button>
    </div>
  {/if}
  {#if files.length}
    <div data-testid="settings-changed">
      <h4>Feega settings</h4>
      <p class="hint">Discard never touches these.</p>
      <ul>
        {#each files as file (file)}<li>{file}</li>{/each}
      </ul>
    </div>
  {/if}
  <PhoneDevices />
  {#if view.live}<ViewSetting />{/if}
  <button type="button" class="link" data-testid="settings-restore-open" aria-expanded={listing} onclick={toggle}>Restore Feega settings</button>
  {#if listing}
    <ul class="snapshots" data-testid="settings-snapshots">
      {#each backups.snapshots as snapshot (snapshot.id)}
        <li>
          <span>{timeOf(snapshot.at)} · {snapshot.reason} · {snapshot.files} files · {PLACE_LABEL[snapshot.place]}</span>
          <button type="button" class="link" data-testid="settings-restore-go" onclick={() => toHost({ kind: ToHost.SettingsRestore, id: snapshot.id })}>Restore</button>
        </li>
      {:else}
        <li class="none">No backups yet.</li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .settings {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 12px;
    border-top: 1px solid var(--ui-divider);
    font-size: var(--ui-text-xs);
    color: var(--ui-text-2);
  }

  h4,
  p {
    margin: 0;
  }

  h4 {
    color: var(--ui-fg);
    font-size: var(--ui-text-xs);
    font-weight: 600;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    padding: 2px 0;
  }

  .notice {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    align-items: center;
  }

  .link {
    align-self: flex-start;
    padding: 2px 0;
    border: 0;
    background: none;
    color: var(--ui-fg);
    font: inherit;
    cursor: pointer;
  }
</style>
