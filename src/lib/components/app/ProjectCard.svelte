<script lang="ts">
  import { _ } from 'svelte-i18n';
  import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
  import * as DropdownMenu from '$lib/components/ui/dropdown-menu';
  import { sharePathOf } from '$lib/cloud/links';
  import { PresenceKind, SandboxPhase, type Presence, type ProjectCard } from '$lib/projects/card';
  import { CardAction, actionsOf } from '$lib/projects/card-actions';
  import { desktopLinkOf, envPathOf, projectPathOf } from '$lib/projects/paths';
  import { presenceText } from '$lib/projects/presence-text';
  import { agoAt } from '../../../../packages/desktop-ui/src/ago';
  import { splitPresence } from '../../../../packages/home-ui/src/presence-split';

  const COPIED_MS = 1500;
  const isLit = (presence: Presence) => presence.kind !== PresenceKind.Idle && (presence.kind !== PresenceKind.Sandbox || presence.phase === SandboxPhase.Running);

  let { project, now = new Date() }: { project: ProjectCard; now?: Date } = $props();

  let copied = $state(false);
  let card = $state<HTMLElement | null>(null);

  const browserHref = $derived(project.repo ? `${projectPathOf(project.repo)}${project.branch ? `?${new URLSearchParams({ ref: project.branch })}` : ''}` : null);
  const desktopHref = $derived(desktopLinkOf(project.repo, project.branch));
  const where = $derived([project.repo, project.branch].filter(Boolean).join(' · '));
  const actions = $derived(actionsOf(project));
  const linkAttrs = $derived(actions.primary === CardAction.OpenBrowser ? { target: '_blank', rel: 'noopener', 'data-sveltekit-reload': '' } : {});
  const openHref = $derived(actions.primary === CardAction.OpenBrowser ? browserHref : desktopHref);
  const menuHost = $derived(card?.closest('.fd')?.querySelector<HTMLElement>('.menu-host') ?? undefined);

  async function copyLive() {
    await navigator.clipboard.writeText(`${location.origin}${sharePathOf(project.liveLinkId ?? '')}`);
    copied = true;
    setTimeout(() => (copied = false), COPIED_MS);
  }
</script>

<article class="card" data-testid="project-card" bind:this={card}>
  <div class="top">
    <h2><a class="open" href={openHref} draggable="false" {...linkAttrs} title={project.name}>{project.name}</a></h2>

    <ul class="presence">
      {#each project.presence as presence, i (i)}
        {@const text = presenceText(presence, now)}
        {@const line = splitPresence(text)}
        <li data-kind={presence.kind} title={text}>
          {#if 'avatar' in presence && presence.avatar}
            <img class="presence-face" src={presence.avatar} alt="" referrerpolicy="no-referrer" />
          {:else}
            <span class="dot" class:idle={!isLit(presence)}></span>
          {/if}
          <span class="lead">{line.lead}</span><span class="tail">{line.tail}</span>
        </li>
      {/each}
    </ul>

    {#if actions.primary === CardAction.OpenDesktop}<p class="hint">{$_('app.projects.desktopOnly')}</p>{/if}
  </div>

  <div class="meta">
    <span>{agoAt(Date.parse(project.at), now.getTime())}</span>
  </div>

  {#if where || actions.overflow.length}
  <DropdownMenu.Root>
    <DropdownMenu.Trigger class="more" aria-label={$_('app.projects.more')} data-testid="card-more"><EllipsisIcon size={16} /></DropdownMenu.Trigger>
    <DropdownMenu.Content align="end" class="fd-menu" portalProps={{ to: menuHost }}>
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
    justify-content: space-between;
    gap: 20px;
    position: relative;
    min-width: 0;
    padding: 24px;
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

  .top {
    min-width: 0;
  }

  h2 {
    margin: 0;
    padding-right: 36px;
    overflow: hidden;
    font-size: 26px;
    font-weight: var(--sx-w-body);
    letter-spacing: var(--sx-track-title);
    line-height: 1.25;
    text-overflow: ellipsis;
    text-transform: lowercase;
    white-space: nowrap;
  }

  .presence {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 12px 0 0;
    padding: 0;
    list-style: none;
    font-size: 13px;
    line-height: 1.3;
    color: var(--sx-ink-2);
  }

  .presence li {
    display: flex;
    align-items: center;
    overflow: hidden;
    white-space: nowrap;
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

  .hint {
    margin: 12px 0 0;
    font-size: 12px;
    color: var(--sx-ink-3);
  }

  :global(.more) {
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
    background: none;
    color: var(--sx-ink-3);
    cursor: pointer;
  }

  :global(.more:hover) {
    color: #fff;
  }

  .detail {
    padding: 6px 8px;
    font-family: var(--sx-mono);
    font-size: 12px;
    color: var(--sx-ink-3);
  }

  .meta {
    display: flex;
    align-items: center;
    font-size: 13px;
    color: var(--sx-ink-3);
  }
</style>
