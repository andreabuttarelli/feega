<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { version } from '$app/environment';
  import { browserStorage, clearedForBuild } from './client/stale-storage';
  import '../../../desktop/src/renderer/fonts.css';
  import tokens from '../../../desktop/src/renderer/tokens.css?inline';
  import tabBar from '../../../inspect/src/webview/tab-bar.css?inline';
  import desktop from '../../../desktop/src/renderer/style.css?inline';
  import cloud from './client/cloud.css?inline';
  import { mountShell } from './client/root';
  import { shadowCss } from './client/shadow-css';
  import { SHELL_MARKUP } from './client/shell-markup';
  import { CloudAccess, VmPhase } from './access';
  import TeamBanner from './TeamBanner.svelte';

  let { access, editors, teamBanner = null }: { access: CloudAccess; editors: number; teamBanner?: { editors: number } | null } = $props();
  let isolated = $state(true);
  let host: HTMLElement | undefined = $state();

  onMount(() => {
    if (access !== CloudAccess.Open) {
      return;
    }
    if (!crossOriginIsolated) {
      isolated = false;
      return;
    }

    mountShell(host as HTMLElement, shadowCss(tokens, tabBar, desktop, cloud), SHELL_MARKUP);
    void clearedForBuild(browserStorage(), version)
      .then(() => import('./client/app'))
      .then(() => import('./client/shell'));
  });
</script>

<svelte:head>
  <title>Feega Cloud</title>
</svelte:head>

{#if teamBanner && access === CloudAccess.Open}
  <TeamBanner editors={teamBanner.editors} />
{/if}

{#if access !== CloudAccess.Open}
  <main class="cloud-gate" data-testid="cloud-seats-required">
    <h1>Feega Cloud needs seats</h1>
    <p>Your team has {editors} editors. Feega Cloud is free for one editor. From two, the team subscribes for every editor. Viewers are always free.</p>
    <p>Ask the owner of your team to subscribe.</p>
  </main>
{:else if !isolated}
  <main class="cloud-gate">
    <p data-testid="cloud-vm-phase">{VmPhase.NotIsolated}</p>
    <a href={`${$page.url.pathname}${$page.url.search}`} data-sveltekit-reload>Reload</a>
  </main>
{:else}
  <div class="cloud-host" bind:this={host}></div>
{/if}

<style>
  .cloud-gate {
    display: grid;
    gap: 12px;
    place-content: center;
    min-height: 100vh;
    text-align: center;
  }
</style>
