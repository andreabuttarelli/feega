<script lang="ts">
  import { _ } from 'svelte-i18n';
  import AppHead from '$lib/components/app/AppHead.svelte';
  import DownloadCard from '$lib/components/app/DownloadCard.svelte';
  import ConnectClaude from '$lib/components/app/ConnectClaude.svelte';
  import ProjectCard from '$lib/components/app/ProjectCard.svelte';
  import PixelBox from '$lib/components/app/PixelBox.svelte';
  import { BILLING_PATH } from '$lib/billing-path';
  import { MACHINES_PATH } from '$lib/app/nav';
  import { TOUR_REPLAY_PATH } from '$lib/onboarding/tour';
  import { NEW_PROJECT_PATH } from '$lib/projects/paths';
  import { shownOnPhone } from '$lib/projects/phone-visible';
  import { NEW_PROJECT_FLOW_PATH } from '$lib/app-routes';
  import { PIXELS, pixelSvg } from '../../../../packages/home-ui/src/pixel';

  const FOLDER_PIXEL_SIZE = 6;
  const FOLDER = pixelSvg(PIXELS.folder, FOLDER_PIXEL_SIZE);
  const STACK_ART = pixelSvg(PIXELS.stack, FOLDER_PIXEL_SIZE);

  let { data } = $props();

  const onPhone = $derived(data.projects.filter(shownOnPhone));
</script>

<svelte:head><title>Projects · Feega</title></svelte:head>

<div class="page" data-testid="projects">
  <div class="desk">
    <AppHead title={$_('app.projects.title')} />

    {#if !data.projects.length}
      <div class="download" data-testid="download-first"><DownloadCard /></div>
    {/if}

    <div class="starts" class:secondary={!data.projects.length}>
      <a class="start new" href={NEW_PROJECT_FLOW_PATH} data-testid="start-new">
        <span class="art">{@html STACK_ART}</span>
        <span class="text">
          <span class="name">{$_('app.projects.newProject')}</span>
          <span class="hint">{$_('app.projects.newProjectHint')}</span>
        </span>
      </a>
      <a class="start open" href={NEW_PROJECT_PATH} data-sveltekit-reload data-testid="start-open">
        <span class="art">{@html FOLDER}</span>
        <span class="text">
          <span class="name">{$_('app.projects.openRepo')}</span>
          <span class="hint">{$_('app.projects.openRepoHint')}</span>
        </span>
      </a>
    </div>
  </div>

  {#if data.projects.length}
    <div class="grid">
      {#each data.projects as project (project.id)}
        <ProjectCard {project} />
      {/each}
    </div>
    {#if onPhone.length}
      <a class="phone-link" href={NEW_PROJECT_PATH} data-sveltekit-reload data-testid="phone-open-repo">{$_('app.home.openRepo')}</a>
    {/if}
  {:else}
    <div class="desk"><p class="empty" data-testid="projects-empty">{$_('app.projects.empty')}</p></div>

    <aside class="tour desk" data-testid="tour-card">
      <div class="text">
        <p class="name">{$_('app.tour.title')}</p>
        <p class="hint">{$_('app.tour.body')}</p>
      </div>
      <a class="watch" href={TOUR_REPLAY_PATH} data-sveltekit-reload>{$_('app.tour.watch')}</a>
    </aside>
  {/if}

  {#if !onPhone.length}
    <section class="phone-empty" data-testid={data.subscribed ? 'phone-empty' : 'phone-locked'}>
      <PixelBox />
      <div class="phone-text">
        <h2>{data.subscribed ? $_('app.home.emptyTitle') : $_('app.home.lockedTitle')}</h2>
        <p>{data.subscribed ? $_('app.home.emptyLead') : $_('app.home.lockedLead')}</p>
      </div>
      {#if data.subscribed}
        <a class="go" href={NEW_PROJECT_FLOW_PATH} data-testid="phone-make">{$_('app.home.makeButton')}</a>
        {#if data.projects.length}
          <a class="go quiet" href={MACHINES_PATH} data-testid="phone-own-device">{$_('app.home.useOwnDevice')}</a>
        {/if}
      {:else}
        <a class="go" href={BILLING_PATH} data-testid="phone-get-cloud">{$_('app.home.getCloud')}</a>
        <a class="go quiet" href={MACHINES_PATH} data-testid="phone-own-device">{$_('app.home.useOwnDevice')}</a>
      {/if}
    </section>
  {/if}

  <div class="desk"><ConnectClaude /></div>
</div>

<style>
  .page {
    position: relative;
    isolation: isolate;
  }

  .page > :global(*:not(.glow)) {
    position: relative;
  }

  .phone-empty,
  .phone-link {
    display: none;
  }

  .desk {
    display: contents;
  }

  @media (max-width: 767.98px) {
    .page .desk {
      display: none;
    }

    .page .grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 22px 12px;
      padding-top: 14px;
    }

    .phone-empty {
      display: block;
      padding-top: 64px;
      text-align: center;
    }

    .phone-text h2 {
      margin: 14px 0 0;
      text-wrap: balance;
      font-family: inherit;
      font-size: 34px;
      font-weight: 500;
      line-height: 1.02;
      letter-spacing: -0.045em;
    }

    .phone-text p {
      max-width: 300px;
      margin: 12px auto 24px;
      font-size: 17px;
      line-height: 1.4;
      color: var(--sx-ink-2);
    }

    .go {
      display: grid;
      place-items: center;
      min-height: 58px;
      border-radius: 29px;
      background: var(--sx-accent);
      color: #fff;
      font-size: 18px;
      font-weight: 500;
      text-decoration: none;
    }

    .go.quiet {
      min-height: 54px;
      margin-top: 10px;
      border-radius: 27px;
      background: #1f1f1f;
      font-size: 17px;
      font-weight: 400;
    }

    .phone-link {
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 44px;
      margin-top: 18px;
      color: var(--sx-ink-2);
      font-size: 15px;
      text-decoration: none;
    }
  }

  .starts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(290px, 1fr));
    gap: 14px;
    margin-bottom: 14px;
  }

  .download {
    margin-bottom: 14px;
  }

  @media (min-width: 720px) {
    .download {
      display: none;
    }
  }

  @media (max-width: 719.98px) {
    .secondary .start {
      min-height: 0;
      gap: 16px;
      padding: 16px 20px;
      opacity: 0.85;
    }

    .secondary .name {
      font-size: 20px;
    }
  }

  .start {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 40px;
    min-width: 0;
    min-height: 192px;
    padding: 24px;
    border: 1px solid var(--sx-line);
    border-radius: var(--sx-radius-xl);
    color: #fff;
    text-decoration: none;
    transition:
      background 160ms var(--fd-ease),
      border-color 160ms var(--fd-ease),
      transform 160ms var(--fd-ease);
  }

  .start:hover {
    transform: translateY(-2px);
  }

  .start:active {
    transform: translateY(0);
  }

  .start.new {
    border-color: rgb(0 77 255 / 0.35);
    background: var(--sx-tint-blue);
  }

  .start.new:hover {
    border-color: var(--sx-blue);
    background: rgb(0 77 255 / 0.18);
  }

  .start.open {
    border-color: rgb(255 81 0 / 0.35);
    background: var(--sx-tint-accent);
  }

  .start.open:hover {
    border-color: var(--sx-accent);
    background: rgb(255 81 0 / 0.14);
  }

  .art {
    display: flex;
    transition: transform 260ms var(--fd-ease);
  }

  .art :global(svg) {
    display: block;
  }

  .start:hover .art {
    transform: translateY(-3px);
  }

  .text {
    display: block;
    min-width: 0;
  }

  .name {
    display: block;
    font-size: 26px;
    font-weight: var(--sx-w-body);
    letter-spacing: var(--sx-track-title);
    line-height: 1.05;
    text-transform: lowercase;
  }

  .hint {
    display: block;
    margin-top: 10px;
    font-size: 14px;
    color: var(--sx-ink-2);
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
    gap: 14px;
  }

  .empty {
    max-width: 640px;
    margin: 0;
    font-size: 15px;
    line-height: 1.5;
    color: var(--sx-ink-2);
  }

  .tour {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    margin: 14px 0 32px;
    padding: 18px 20px;
    border-radius: 20px;
    background: var(--fd-card);
  }

  .tour .name {
    margin: 0;
    font-size: 17px;
    font-weight: 600;
    letter-spacing: -0.02em;
  }

  .watch {
    display: inline-flex;
    align-items: center;
    min-height: 40px;
    padding: 0 20px;
    border-radius: 999px;
    background: var(--sx-blue);
    color: #fff;
    font-size: 15px;
    font-weight: 600;
    letter-spacing: -0.02em;
    text-decoration: none;
    text-transform: lowercase;
  }

  .tour .hint {
    margin: 4px 0 0;
    font-size: 14px;
    color: var(--sx-ink-2);
  }
</style>
