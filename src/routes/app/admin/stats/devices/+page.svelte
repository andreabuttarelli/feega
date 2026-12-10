<script lang="ts">
  import { enhance } from '$app/forms';
  import type { InternalDevice } from '$lib/admin/internal-devices';

  let { data, form }: { data: { devices: InternalDevice[] | null }; form?: { error?: string } | null } = $props();

  const UNAVAILABLE = 'The internal devices list needs the database update that is not applied yet.';
  const ID_PLACEHOLDER = '32 hex characters';
  const numbers = new Intl.NumberFormat('en-US');
  const dayOf = (iso: string) => iso.slice(0, 10);
</script>

<h2>Internal devices</h2>
<p class="note">Events from these devices, and from npm scanner bots (installs that are all linux, npx, no terminal and never detected a project), are left out of the admin numbers by default: retention, installs, devices and countries. Switch a page to Included to see them.</p>

{#if data.devices}
  <div class="scroll"><table data-testid="internal-devices">
    <thead><tr><th>Label</th><th>Device id</th><th>Events</th><th>Added</th><th></th></tr></thead>
    <tbody>
      {#each data.devices as device (device.deviceId)}
        <tr>
          <td>{device.label}</td>
          <td class="name">{device.deviceId}</td>
          <td>{numbers.format(device.events)}</td>
          <td>{dayOf(device.addedAt)}</td>
          <td>
            <form method="post" action="?/remove" use:enhance>
              <input type="hidden" name="device_id" value={device.deviceId} />
              <button type="submit" class="plain" aria-label="Remove {device.label}">Remove</button>
            </form>
          </td>
        </tr>
      {:else}
        <tr><td colspan="5">No internal devices yet.</td></tr>
      {/each}
    </tbody>
  </table></div>

  <h2>Add a device</h2>
  <form method="post" action="?/add" class="device-form" use:enhance>
    <label class="filter">
      <span class="filter-label">Label</span>
      <input name="label" maxlength="60" required placeholder="Andrea, MacBook" />
    </label>
    <label class="filter">
      <span class="filter-label">Device id</span>
      <input name="device_id" required pattern="[0-9a-fA-F]{'{32}'}" placeholder={ID_PLACEHOLDER} spellcheck="false" autocomplete="off" />
    </label>
    <button type="submit" class="primary">Add device</button>
  </form>
  {#if form?.error}
    <p class="note error" role="alert">{form.error}</p>
  {/if}

  <h2>Find your device id</h2>
  <p class="note">Run <code>npx feega device-id</code> on the computer. It prints the id that usage events carry: a salted hash of the machine id, the same in the VS Code extension, npx feega and the desktop app. The raw machine id never leaves the computer.</p>
{:else}
  <p class="note unavailable" data-testid="devices-unavailable">{UNAVAILABLE}</p>
  <h2>Find your device id</h2>
  <p class="note">Run <code>npx feega device-id</code> on the computer, and keep the id: it goes in this list once the database update is applied.</p>
{/if}
