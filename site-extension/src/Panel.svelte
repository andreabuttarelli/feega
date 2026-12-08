<script lang="ts">
  import { onMount } from 'svelte';
  import CmsSite from '@feega/cms-ui/CmsSite.svelte';
  import { Layout, type SitePort } from '@feega/cms-ui/port';
  import { extensionPort } from './extension-port';
  import { Ask, type AccountReply, type SitesReply } from './protocol';
  import { Stage } from './panel-stage';
  import { goTo, inject, onRouteChange, targetTab } from './tabs';

  const ask = <T,>(request: object): Promise<T> => chrome.runtime.sendMessage(request);

  let stage = $state(Stage.Loading);
  let email = $state<string | null>(null);
  let origin = $state('');
  let route = $state('/');
  let problem = $state('');
  let port = $state<SitePort | null>(null);

  async function signIn() {
    problem = '';
    const reply = await ask<{ ok: boolean; error?: string }>({ ask: Ask.SignIn });
    reply.ok ? await start() : (problem = reply.error ?? 'Sign-in failed');
  }

  async function start() {
    stage = Stage.Loading;
    const account = await ask<AccountReply>({ ask: Ask.Account });
    email = account.email;
    const tab = await targetTab(new URLSearchParams(location.search).get('tab'));
    const url = new URL(tab.url);
    origin = url.origin;
    route = url.pathname;
    if (!email && !(await keyed())) {
      stage = Stage.SignedOut;
      return;
    }
    const sites = await ask<SitesReply>({ ask: Ask.Sites });
    if (!sites.ok) {
      problem = sites.error;
      stage = Stage.Failed;
      return;
    }
    if (!sites.sites.some((site) => site.origin === origin)) {
      stage = Stage.NotRegistered;
      return;
    }
    await inject(tab.id);
    port = extensionPort({
      origin,
      askBackground: ask,
      askTab: (request) => chrome.tabs.sendMessage(tab.id, request),
      navigate: (target) => goTo(tab.id, target),
      onPick: (handler) => {
        const listener = (message: { ask?: string; id?: string }, sender: { tab?: { id?: number } }) => message.ask === Ask.Pick && sender.tab?.id === tab.id && handler(message.id!);
        chrome.runtime.onMessage.addListener(listener);

        return () => chrome.runtime.onMessage.removeListener(listener);
      },
      onNavigated: (handler) => onRouteChange(tab.id, origin, handler)
    });
    stage = Stage.Ready;
  }

  async function keyed(): Promise<boolean> {
    const stored = (await chrome.storage.local.get('feega-site-editor'))['feega-site-editor'];

    return Boolean(stored?.key);
  }

  async function signOut() {
    await ask({ ask: Ask.SignOut });
    port = null;
    await start();
  }

  onMount(() => void start());
</script>

<div class="panel">
  <header>
    <strong>Feega</strong>
    <span class="who" data-testid="account">{email ?? ''}</span>
    {#if email}<button type="button" class="quiet" onclick={signOut}>Sign out</button>{/if}
  </header>

  {#if stage === Stage.Loading}
    <p class="note">Loading</p>
  {:else if stage === Stage.SignedOut}
    <div class="gate">
      <h1>Edit your site</h1>
      <p>Sign in with the account your agency invited.</p>
      <button type="button" class="primary" data-testid="sign-in" onclick={signIn}>Sign in</button>
      {#if problem}<p class="error">{problem}</p>{/if}
    </div>
  {:else if stage === Stage.NotRegistered}
    <div class="gate" data-testid="not-registered">
      <h1>Not your site yet</h1>
      <p>{origin} is not registered for your team. Ask your agency to add it in Feega.</p>
    </div>
  {:else if stage === Stage.Failed}
    <div class="gate"><p class="error" data-testid="failed">{problem}</p></div>
  {:else if port}
    <div class="site"><CmsSite {port} layout={Layout.Narrow} {route} /></div>
  {/if}
</div>

<style>
  .panel {
    display: flex;
    flex-direction: column;
    height: 100vh;
    background: #fff;
    color: var(--ui-text);
    font-family: system-ui, sans-serif;
  }

  header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 14px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .who {
    flex: 1;
    overflow: hidden;
    color: var(--ui-text-3);
    font-size: 12px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .site {
    flex: 1;
    min-height: 0;
  }

  .gate,
  .note {
    padding: 24px 18px;
  }

  h1 {
    margin: 0 0 6px;
    font-size: 18px;
  }

  .primary,
  .quiet {
    border: 0;
    border-radius: 999px;
    font: inherit;
    cursor: pointer;
  }

  .primary {
    padding: 8px 18px;
    background: var(--ui-accent);
    color: #fff;
    font-weight: 600;
  }

  .quiet {
    padding: 4px 10px;
    background: var(--ui-divider);
    color: var(--ui-text);
    font-size: 12px;
  }

  .error {
    color: #d63a3a;
  }
</style>
