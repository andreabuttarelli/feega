<script lang="ts">
  import { _ } from 'svelte-i18n';
  import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
  import * as DropdownMenu from '$lib/components/ui/dropdown-menu';
  import { sharePathOf } from '$lib/cloud/links';
  import { BILLING_PATH } from '$lib/billing-path';
  import { CarryReady, type ProjectCard } from '$lib/projects/card';
  import { CardAction, actionsOf } from '$lib/projects/card-actions';
  import { isLit, shownOnPhone } from '$lib/projects/phone-visible';
  import { boardsPathOf, desktopLinkOf, envPathOf, projectPathOf } from '$lib/projects/paths';
  import { presenceText } from '$lib/projects/presence-text';
  import { agoAt } from '../../../../packages/desktop-ui/src/ago';
  import { splitPresence } from '../../../../packages/home-ui/src/presence-split';
  import { tintOf as tileTintOf } from '../../../../packages/project-tint/src';
  import { initialOf, positionOf, tintOf } from '../../../../packages/home-ui/src/project-picture';

  const COPIED_MS = 1500;
  const EDITED = 'edited ';

  let { project, now = new Date() }: { project: ProjectCard; now?: Date } = $props();

  let copied = $state(false);
  let card = $state<HTMLElement | null>(null);
  let failed = $state(false);

  const browserHref = $derived(project.repo ? `${projectPathOf(project.repo)}${project.branch ? `?${new URLSearchParams({ ref: project.branch })}` : ''}` : null);
  const desktopHref = $derived(desktopLinkOf(project.repo, project.branch));
  const where = $derived([project.repo, project.branch].filter(Boolean).join(' · '));
  const actions = $derived(actionsOf(project));
  const linkAttrs = $derived(actions.primary === CardAction.OpenBrowser ? { target: '_blank', rel: 'noopener', 'data-sveltekit-reload': '' } : {});
  const shown = $derived(project.presence.find(isLit) ?? project.presence[0]);
  const desktopOnly = $derived(actions.primary === CardAction.OpenDesktop);
  const openHref = $derived(actions.primary === CardAction.OpenBrowser ? browserHref : desktopHref);
  const tile = $derived(tileTintOf(project.name));
  const offline = $derived(!shownOnPhone(project));
  const picture = $derived(failed ? null : (project.picture ?? null));
  const menuHost = $derived(card?.closest('.fd')?.querySelector<HTMLElement>('.menu-host') ?? undefined);

  async function copyLive() {
    await navigator.clipboard.writeText(`${location.origin}${sharePathOf(project.liveLinkId ?? '')}`);
    copied = true;
    setTimeout(() => (copied = false), COPIED_MS);
  }
</script>

<article class="card" class:offline data-testid="project-card" bind:this={card}>
  <div class="shot" data-testid="card-picture" data-tint={tintOf(project.id)} style:--tile-bg={tile.background} style:--tile-ink={tile.ink} style:--tile-accent={tile.accent} style:--tile-block={tile.block}>
    {#if picture}
      <img src={picture.url} alt={project.name} width="640" height="400" loading="lazy" decoding="async" style:object-position={positionOf(picture.kind)} onerror={() => (failed = true)} />
    {:else}
      <span class="initial" aria-hidden="true">{initialOf(project.name)}</span>
      <span class="title" aria-hidden="true">{project.name}</span>
      <span class="accent"></span>
      <span class="block"></span>
      <span class="block"></span>
    {/if}
  </div>

  <div class="body">
  <div class="top">
    <h2><a class="open" href={openHref} draggable="false" {...linkAttrs} title={project.name}>{project.name}</a></h2>

    {#if shown && !(desktopOnly && !isLit(shown))}
      {@const text = presenceText(shown, now)}
      {@const line = splitPresence(text)}
      <p class="presence" title={text}>
        {#if 'avatar' in shown && shown.avatar}
          <img class="presence-face" src={shown.avatar} alt="" referrerpolicy="no-referrer" />
        {:else}
          <span class="dot" class:idle={!isLit(shown)}></span>
        {/if}
        <span class="lead">{#if line.lead.startsWith(EDITED)}<span class="edited">{EDITED}</span>{line.lead.slice(EDITED.length)}{:else}{line.lead}{/if}</span><span class="tail">{line.tail}</span>
      </p>
    {:else}
      <p class="presence" data-testid="card-line"><span class="dot idle"></span>{#if !desktopOnly}<span class="edited">edited </span>{/if}{desktopOnly ? $_('app.projects.desktopOnly') : agoAt(Date.parse(project.at), now.getTime())}</p>
    {/if}

    {#if project.repo}
      <a class="boards" href={boardsPathOf(project.id)} data-testid="card-boards">{$_('app.boards.title')}</a>
    {/if}

    {#if project.ready}
      <p class="ready" data-testid="card-ready">
        {$_('app.projects.carryReady')}{#if project.ready === CarryReady.NeedsPro}. <a class="pro" href={BILLING_PATH} data-testid="card-ready-pro">{$_('app.projects.carryPro')}</a>{/if}
      </p>
    {/if}
  </div>
  </div>

  {#if where || actions.overflow.length}
  <DropdownMenu.Root>
    <DropdownMenu.Trigger class="card-more" aria-label={$_('app.projects.more')} data-testid="card-more"><EllipsisIcon size={16} /></DropdownMenu.Trigger>
    <DropdownMenu.Content align="end" class="fd-menu card-menu" portalProps={{ to: menuHost }}>
      {#if where}
        <div class="detail" data-testid="card-details">{where}</div>
        <DropdownMenu.Separator />
      {/if}
      {#each actions.overflow as action (action)}
        {#if action === CardAction.OpenDesktop}
          <DropdownMenu.Item><a class="entry" href={desktopHref}>{$_('app.projects.openDesktop')}</a></DropdownMenu.Item>
        {:else if action === CardAction.EnvVars}
          <DropdownMenu.Item><a class="entry" href={envPathOf(project.id)}>{$_('app.projects.envVars')}</a></DropdownMenu.Item>
        {:else}
          <DropdownMenu.Item onSelect={copyLive}><span class="entry">{copied ? $_('app.links.copied') : $_('app.projects.copyLive')}</span></DropdownMenu.Item>
        {/if}
      {/each}
    </DropdownMenu.Content>
  </DropdownMenu.Root>
  {/if}
</article>

<style>
  .card {
    display: flex;
    flex-direction: column;
    position: relative;
    min-width: 0;
    overflow: hidden;
    border: 1px solid var(--sx-line);
    border-radius: var(--sx-radius-xl);
    background: var(--fd-card);
    color: #fff;
    cursor: pointer;
    transition:
      border-color 150ms var(--fd-ease),
      background 150ms var(--fd-ease);
  }

  .card:hover {
    border-color: var(--sx-line-strong);
    background: var(--fd-card-hover);
  }

  .card:active {
    background: var(--fd-card);
  }

  .card:has(.open:focus-visible) {
    outline: 2px solid var(--sx-accent);
    outline-offset: 2px;
  }

  .open {
    color: inherit;
    text-decoration: none;
    outline: none;
  }

  .open::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
  }

  .shot {
    flex: none;
    display: grid;
    place-items: center;
    aspect-ratio: 16 / 10;
    overflow: hidden;
    border-bottom: 1px solid var(--sx-line);
    background: var(--fd-card-hover);
  }

  .shot img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .shot[data-tint='orange'] {
    background: color-mix(in srgb, #ff5100 16%, #0d0d0d);
    color: #ff7a33;
  }

  .shot[data-tint='blue'] {
    background: color-mix(in srgb, #004dff 22%, #0d0d0d);
    color: #7aa2ff;
  }

  .initial {
    font-size: 56px;
    font-weight: var(--sx-w-body);
    letter-spacing: var(--sx-track-title);
    line-height: 1;
  }

  .body {
    flex: 1;
    min-width: 0;
    padding: 18px 24px 22px;
  }

  .top {
    min-width: 0;
  }

  h2 {
    margin: 0;
    padding-right: 36px;
    overflow: hidden;
    font-size: 22px;
    font-weight: var(--sx-w-body);
    letter-spacing: var(--sx-track-title);
    line-height: 1.25;
    text-overflow: ellipsis;
    text-transform: lowercase;
    white-space: nowrap;
  }

  .presence {
    display: flex;
    align-items: center;
    margin: 12px 0 0;
    overflow: hidden;
    font-size: 13px;
    line-height: 1.3;
    color: var(--sx-ink-2);
    white-space: nowrap;
  }

  .ready {
    margin: 8px 0 0;
    font-size: 13px;
    line-height: 1.3;
    color: var(--sx-ink-2);
    white-space: nowrap;
  }

  .boards {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    min-height: 32px;
    margin-top: 12px;
    padding: 0 14px;
    border: 1px solid var(--sx-line-strong);
    border-radius: 999px;
    color: #fff;
    font-size: 13px;
    text-decoration: none;
  }

  .boards:hover {
    border-color: #fff;
  }

  .pro {
    position: relative;
    z-index: 1;
    color: var(--sx-accent);
    text-decoration: none;
  }

  .lead {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .tail {
    flex: 0 0 auto;
    max-width: 70%;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: pre;
  }

  .dot {
    flex: none;
    width: 7px;
    height: 7px;
    margin-right: 8px;
    border-radius: 50%;
    background: #3ecf6e;
  }

  .presence-face {
    flex: none;
    width: 16px;
    height: 16px;
    margin-right: 8px;
    border-radius: 50%;
    object-fit: cover;
  }

  .dot.idle {
    background: var(--sx-ink-3);
  }

  .entry {
    display: block;
    color: inherit;
    text-decoration: none;
    text-transform: lowercase;
  }

  :global(.card-more) {
    position: absolute;
    top: 8px;
    right: 8px;
    z-index: 1;
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border: 0;
    border-radius: 999px;
    background: rgb(13 13 13 / 0.72);
    color: #fff;
    cursor: pointer;
  }

  :global(.card-more:hover) {
    background: rgb(13 13 13 / 0.9);
  }

  :global(.card-menu) {
    min-width: 220px;
  }

  .title,
  .accent,
  .block {
    display: none;
  }

  @media (max-width: 767.98px) {
    .card {
      border: 0;
      border-radius: 0;
      background: none;
      overflow: visible;
    }

    .card:hover,
    .card:active {
      background: none;
    }

    .shot {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      justify-content: flex-start;
      aspect-ratio: 171 / 186;
      padding: 16px 14px;
      border: 0;
      gap: 8px;
      border-radius: 20px;
      text-align: left;
    }

    .shot[data-tint] {
      background: var(--tile-bg);
      color: var(--tile-ink);
    }

    .card.offline {
      display: none;
    }

    .initial {
      display: none;
    }

    .title {
      display: -webkit-box;
      overflow: hidden;
      font-size: 17px;
      font-weight: 600;
      line-height: 1.05;
      letter-spacing: -0.03em;
      -webkit-line-clamp: 4;
      -webkit-box-orient: vertical;
    }

    .accent {
      display: block;
      flex: none;
      width: 56px;
      height: 14px;
      margin-top: 4px;
      border-radius: 7px;
      background: var(--tile-accent);
    }

    .block {
      display: block;
      flex: none;
      align-self: stretch;
      height: 26px;
      border-radius: 7px;
      background: var(--tile-block);
      opacity: 0.9;
    }

    .dot.idle {
      display: none;
    }

    .body {
      padding: 10px 0 0;
    }

    h2 {
      padding-right: 44px;
      font-size: 17px;
      letter-spacing: -0.02em;
    }

    .presence {
      margin-top: 2px;
      font-size: 13.5px;
      color: #8b877f;
    }

    .edited {
      display: none;
    }

    .card > :global(.card-more) {
      top: auto;
      right: -10px;
      bottom: -4px;
      background: none;
      color: #8b877f;
    }
  }

  .detail {
    padding: 6px 8px;
    font-family: var(--sx-mono);
    font-size: 12px;
    color: var(--sx-ink-3);
    white-space: nowrap;
  }
</style>
