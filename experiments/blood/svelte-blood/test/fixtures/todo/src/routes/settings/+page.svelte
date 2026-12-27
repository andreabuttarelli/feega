<script lang="ts">
  import Card from '$lib/Card.svelte';
  import { toggleMode } from 'mode-watcher';

  let notifications = $state(true);
  let sounds = $state(false);
  let language = $state('en');
  let name = $state('');
  let saved = $state(0);
</script>

<h2>Settings</h2>
<div class="grid grid-cols-1 md:grid-cols-2 gap-4">
  <Card title="Notifications">
    <label><input type="checkbox" role="switch" bind:checked={notifications} /> Push</label>
    <label><input type="checkbox" role="switch" bind:checked={sounds} /> Sounds</label>
    {#if notifications}
      <p class="hint">You will be notified.</p>
    {/if}
  </Card>
  <Card title="Language">
    <select bind:value={language}>
      <option value="en">English</option>
      <option value="it">Italiano</option>
    </select>
    <input placeholder="Display name" bind:value={name} />
    <p>Hello {name || 'stranger'}, language {language}</p>
  </Card>
  <Card title="Appearance">
    <button class="btn" onclick={() => toggleMode()}>Toggle dark mode</button>
    <button class="btn" onclick={() => saved += 1} disabled={name === ''}>Save ({saved})</button>
  </Card>
</div>

<style>
  .hint { color: var(--muted); font-size: 13px; }
  .btn { padding: 6px 12px; border-radius: 6px; background: var(--primary); color: white; }
  .btn:hover { background: #0036b3; }
</style>
