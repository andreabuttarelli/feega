<script lang="ts">
  import { onMount } from 'svelte';
  import { _ } from 'svelte-i18n';
  import { apiCall } from '$lib/api/client';
  import { Alert, type KeysAlert } from '$lib/cloud/client/keys-alert';
  import KeysDialog from '$lib/cloud/ui/KeysDialog.svelte';
  import { sandboxPathOf } from '$lib/projects/paths';

  type Listed = { key: string };
  type Status = { app?: { env?: string[] } | null };

  const HTTP_OK = 200;
  const MANAGE_ALERT: KeysAlert = { kind: Alert.Notice, names: [], stopping: [], title: "this site's keys", message: 'What this site needs to connect to its services.' };

  let { data } = $props();

  let stored = $state<string[]>([]);
  let needed = $state<string[]>([]);
  let loaded = $state(false);

  const statusOf = (): Promise<Status | null> => fetch(`/api/cloud/sandbox/status?project=${data.project}`).then((reply) => (reply.ok ? (reply.json() as Promise<Status>) : null), () => null);

  async function load() {
    const [listed, status] = await Promise.all([apiCall<{ vars?: Listed[] }>(`/api/v1/projects/${data.project}/env`), statusOf()]);
    stored = listed.status === HTTP_OK ? (listed.body.vars ?? []).map((one) => one.key) : [];
    needed = status?.app?.env ?? [];
    loaded = true;
  }

  function leave() {
    if (window.opener) {
      window.close();
      return;
    }

    location.assign(sandboxPathOf(data.project));
  }

  async function saved(restarted: boolean) {
    if (restarted) {
      leave();
      return;
    }

    await load();
  }

  onMount(() => {
    if (data.editor) {
      void load();
    }
  });
</script>

<svelte:head><title>{$_('app.env.title')} · {data.name} · Feega</title></svelte:head>

{#if !data.editor}
  <p class="view-only" data-testid="env-view-only">Only owners and admins can see this site's keys.</p>
{:else if loaded}
  <KeysDialog alert={MANAGE_ALERT} project={data.project} projectName={data.name} starting={false} asked={false} manage={{ stored, needed }} onsaved={saved} onclose={leave} onask={leave} />
{/if}

<style>
  .view-only {
    margin: 64px auto;
    max-width: 420px;
    color: var(--ink-soft, #a8a49c);
    text-align: center;
  }
</style>
