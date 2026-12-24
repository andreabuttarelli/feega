<script lang="ts">
  import { onMount } from 'svelte';
  import { browserStorage, clearedForBuild } from './client/stale-storage';
  import { buildOf, editorBundle } from './client/editor-bundle';
  import '../../../desktop/src/renderer/fonts.css';
  import tokens from '../../../packages/desktop-ui/tokens.css?inline';
  import desktop from '../../../desktop/src/renderer/style.css?inline';
  import cloud from './client/cloud.css?inline';
  import { mountShell } from './client/root';
  import { shadowCss } from './client/shadow-css';
  import { SHELL_MARKUP } from './client/shell-markup';
  import { CloudAccess } from './access';
  import { SignIn, type Access, type Account, type Refusal, type Repo } from './client/account';
  import { CLOUD_API } from './client/api-paths';
  import { ACCESS_EVENT, BootView, bootViewOf, OPENING_EVENT, PHASE_EVENT, Screen } from './client/boot-view';
  import { replaceState } from '$app/navigation';
  import { deepLinkOf, projectAddressOf } from './client/deeplink';
  import { draftInputOf, draftOfParams } from '$lib/projects/draft';
  import { CRASH_EVENT, type Explained } from './client/crash-screen';
  import { EXIT_EVENT, type DevExit } from './client/dev-exit';
  import { FAILURE_EVENT } from './client/boot-error';
  import { stepsOfPhase } from './client/opening-steps';
  import { branchChoices, openTarget, refetchOnFocus, repoOf } from './client/picker';
  import TeamBanner from './TeamBanner.svelte';
  import type { Currency } from '../../../packages/pricing/src/currency';
  import FreeCloudBanner from './FreeCloudBanner.svelte';
  import EarlyNotice from './EarlyNotice.svelte';
  import CloudGate from './ui/CloudGate.svelte';
  import RepoPicker from './ui/RepoPicker.svelte';
  import BranchPicker from './ui/BranchPicker.svelte';
  import BootStatus from './ui/BootStatus.svelte';

  type Link = { room?: string };
  type Client = { setUser: (email: string) => void; open: (input: string, link?: Link) => void; retry: (input: string, link?: Link) => void; prefetch: (input: string) => void };

  let { access, editors, teamBanner = null, freeDaysLeft = null, email = '' }: { access: CloudAccess; editors: number; teamBanner?: { editors: number; currency: Currency } | null; freeDaysLeft?: number | null; email?: string } = $props();

  const deep = typeof location === 'undefined' ? null : deepLinkOf(location.pathname, location.search);
  const draft = typeof location === 'undefined' || deep ? null : draftOfParams(new URLSearchParams(location.search));
  const reloadHref = typeof location === 'undefined' ? '' : `${location.pathname}${location.search}`;
  const client = () => (window as unknown as { feegaCloud: Client }).feegaCloud;

  let isolated = $state(true);
  let host: HTMLElement | undefined = $state();
  let screen = $state(deep || draft ? Screen.Boot : Screen.Picker);
  let account = $state<Account | null>(null);
  let repos = $state<Repo[] | null>(null);
  let installUrl = $state('');
  let needsInstall = $state(false);
  let chosen = $state<{ name: string; branch: string } | null>(null);
  let branches = $state<string[]>([]);
  let branch = $state('');
  let opened = $state(deep?.repo ?? draft?.name ?? '');
  let phase = $state('');
  let failure = $state('');
  let exit = $state<DevExit | null>(null);
  let refused = $state<Refusal | null>(null);
  let crash = $state<Explained | null>(null);
  let lastOpen: { target: string; link?: Link } | null = null;
  let clientReady: Promise<unknown> = Promise.resolve();

  const phaseSince = $derived((void phase, Date.now()));
  const opening = $derived({ steps: stepsOfPhase(phase, phaseSince), usable: false, leaveSafe: false, memoryKey: `feega-opening:${opened}` });
  const editorOn = $derived(screen === Screen.Boot && bootViewOf(phase) === BootView.Ready);
  const picking = () => screen === Screen.Picker && account?.signIn === SignIn.SignedIn;
  const shellLog = () => host?.shadowRoot?.getElementById('log')?.textContent ?? '';

  async function loadAccount() {
    const response = await fetch(CLOUD_API.me);
    account = response.ok ? await response.json() : { signIn: SignIn.Unavailable };
    if (picking()) {
      void loadRepos();
    }
  }

  async function loadRepos() {
    const response = await fetch(CLOUD_API.access);
    const found: Access = response.ok ? await response.json() : { repos: [], needsInstall: false, installUrl: '' };
    repos = found.repos;
    installUrl = found.installUrl;
    needsInstall = found.needsInstall;
  }

  async function choose(name: string, defaultBranch: string, ref = '') {
    chosen = { name, branch: defaultBranch };
    branch = ref || defaultBranch;
    branches = branchChoices(ref ? [ref] : [], defaultBranch);
    screen = Screen.Branch;
    void clientReady.then(() => client().prefetch(openTarget(name, branch, defaultBranch)));

    const response = await fetch(`${CLOUD_API.branches}?repo=${encodeURIComponent(name)}`);
    if (response.ok && chosen?.name === name) {
      branches = branchChoices(await response.json(), defaultBranch);
    }
  }

  function open(target: string, link?: Link) {
    opened = draft?.name ?? repoOf(target).repo;
    phase = '';
    failure = '';
    exit = null;
    refused = null;
    crash = null;
    lastOpen = { target, link };
    screen = Screen.Boot;
    const { ref } = repoOf(target);
    if (!deep && !draft) {
      replaceState(projectAddressOf(opened, ref), {});
    }
    const repo = opened;
    void clientReady.then(() => {
      window.dispatchEvent(new CustomEvent(OPENING_EVENT, { detail: { repo } }));
      client().open(target, link);
    });
  }

  function retry() {
    if (!lastOpen) {
      return;
    }

    const { target, link } = lastOpen;
    phase = '';
    crash = null;
    void clientReady.then(() => client().retry(target, link));
  }

  const openChosen = () => chosen && open(openTarget(chosen.name, branch, chosen.branch));

  const detailOf = <T,>(event: Event) => (event as CustomEvent<T>).detail;

  onMount(() => {
    if (access !== CloudAccess.Open) {
      return;
    }
    if (!crossOriginIsolated) {
      isolated = false;
      return;
    }

    const listeners: [string, (event: Event) => void][] = [
      [PHASE_EVENT, (event) => (phase = detailOf<string>(event))],
      [FAILURE_EVENT, (event) => (failure = detailOf<string>(event))],
      [CRASH_EVENT, (event) => (crash = detailOf<Explained>(event))],
      [EXIT_EVENT, (event) => (exit = detailOf<DevExit>(event))],
      [ACCESS_EVENT, (event) => (refused = detailOf<Refusal>(event))]
    ];
    listeners.forEach(([name, listener]) => window.addEventListener(name, listener));
    refetchOnFocus(window, picking, () => void loadRepos());

    mountShell(host as HTMLElement, shadowCss(tokens, desktop, cloud), SHELL_MARKUP);
    clientReady = editorBundle()
      .then(({ hash }) => buildOf(import.meta.env.VITE_CLOUD_ASSET_VERSION, hash))
      .catch(() => import.meta.env.VITE_CLOUD_ASSET_VERSION)
      .then((build) => clearedForBuild(browserStorage(), build))
      .then(() => import('./client/app'))
      .then(() => email && client().setUser(email))
      .then(() => import('./client/shell'));
    void loadAccount();
    if (draft) {
      open(draftInputOf(draft));
    }
    if (deep) {
      open(deep.ref ? `${deep.repo}@${deep.ref}` : deep.repo, { room: deep.room });
    }

    return () => listeners.forEach(([name, listener]) => window.removeEventListener(name, listener));
  });
</script>

<svelte:head>
  <title>Feega Cloud</title>
</svelte:head>

{#if access === CloudAccess.Open}
  <EarlyNotice />
{/if}

{#if freeDaysLeft !== null && access === CloudAccess.Open && !editorOn}
  <FreeCloudBanner days={freeDaysLeft} />
{/if}

{#if teamBanner && access === CloudAccess.Open && !editorOn}
  <TeamBanner editors={teamBanner.editors} currency={teamBanner.currency} />
{/if}

{#if access !== CloudAccess.Open || !isolated}
  <CloudGate {access} {editors} reload={reloadHref} />
{:else if !editorOn}
  {#if screen === Screen.Picker}
    <RepoPicker {account} {repos} {installUrl} {needsInstall} onchoose={choose} />
  {:else if screen === Screen.Branch && chosen}
    <BranchPicker repo={chosen} {branches} selected={branch} onselect={(next) => (branch = next)} onback={() => (screen = Screen.Picker)} onopen={openChosen} />
  {:else}
    <BootStatus {opening} repo={opened} {phase} {failure} {exit} {refused} {crash} onretry={retry} log={shellLog} />
  {/if}
{/if}

{#if access === CloudAccess.Open && isolated}
  <div class="cloud-host" class:on={editorOn} bind:this={host}></div>
{/if}

<style>
  .cloud-host {
    display: none;
    z-index: 40;
  }

  .cloud-host.on {
    display: grid;
  }
</style>
