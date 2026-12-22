<script lang="ts">
  import { onMount } from 'svelte';

  type Phone = { id: string; name: string; lastUsedAt: number | null };

  const STATE_URL = '/phone-pairing/state';
  const REMOVE_URL = '/phone-pairing/remove';

  let phones = $state<Phone[]>([]);

  const lastUse = (at: number | null) => (at ? new Date(at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'never');

  async function load() {
    try {
      phones = (await (await fetch(STATE_URL)).json()).devices ?? [];
    } catch {
      phones = [];
    }
  }

  async function remove(id: string) {
    try {
      phones = (await (await fetch(REMOVE_URL, { method: 'POST', body: JSON.stringify({ id }) })).json()).devices ?? phones;
    } catch {
      await load();
    }
  }

  onMount(load);
</script>

{#if phones.length}
  <div data-testid="phone-devices">
    <h4>Paired phones</h4>
    <ul>
      {#each phones as phone (phone.id)}
        <li>
          <span>{phone.name} · last used {lastUse(phone.lastUsedAt)}</span>
          <button type="button" class="link" data-testid="phone-remove" onclick={() => remove(phone.id)}>Remove</button>
        </li>
      {/each}
    </ul>
  </div>
{/if}

<style>
  h4 {
    margin: 0;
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

  .link {
    padding: 2px 0;
    border: 0;
    background: none;
    color: var(--ui-fg);
    font: inherit;
    cursor: pointer;
  }
</style>
