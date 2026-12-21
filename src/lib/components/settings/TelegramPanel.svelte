<script lang="ts">
  import { onMount } from 'svelte';
  import { Panel } from '$lib/components/ui/panel';
  import { Button } from '$lib/components/ui/button';
  import { readJson, sendJson } from '$lib/dashboard/api';

  const API = '/api/v1/me/telegram';

  let connected = $state<boolean | null>(null);
  let configured = $state(false);
  let link = $state<string | null>(null);
  let busy = $state(false);

  onMount(async () => {
    const status = await readJson<{ connected: boolean; configured: boolean }>(API);
    connected = status.connected;
    configured = status.configured;
  });

  async function connect() {
    busy = true;
    const sent = await sendJson(API, 'POST');
    link = sent.ok ? String(sent.body.url) : null;
    busy = false;
  }

  async function disconnect() {
    busy = true;
    const sent = await sendJson(API, 'DELETE');
    connected = sent.ok ? false : connected;
    busy = false;
  }
</script>

{#if connected !== null && configured}
  <Panel title="Telegram" description="Chat with your agents and apply proposals from Telegram.">
    <div class="flex flex-col gap-3 px-5 pb-4">
      {#if connected}
        <Button variant="secondary" size="sm" type="button" disabled={busy} onclick={disconnect} data-testid="telegram-disconnect">Disconnect Telegram</Button>
      {:else if link}
        <a class="text-[0.8125rem] underline" href={link} target="_blank" rel="noreferrer" data-testid="telegram-link">Open Telegram to finish connecting</a>
        <p class="m-0 text-[0.8125rem] text-muted-foreground">The link works once and expires in 10 minutes.</p>
      {:else}
        <Button variant="secondary" size="sm" type="button" disabled={busy} onclick={connect} data-testid="telegram-connect">Connect Telegram</Button>
      {/if}
    </div>
  </Panel>
{/if}
