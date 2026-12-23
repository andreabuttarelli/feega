<script lang="ts">
  import { _ } from 'svelte-i18n';
  import { LINK_KIND_EXPLAINER, LINK_KIND_NAME, LinkKind } from '$lib/cloud/link-kind';
  import { isOpenable, isRunning, LinkAccess, LinkFilter, LinkRelation, LinkStatus, matches, sharePathOf, type Link } from '$lib/cloud/links';

  const COPIED_MS = 1500;
  const FILTERS = [
    { id: LinkFilter.All, label: 'app.links.all' },
    { id: LinkFilter.Hosted, label: 'app.links.shared' },
    { id: LinkFilter.Opened, label: 'app.links.opened' }
  ];

  let { links }: { links: Link[] } = $props();

  let filter = $state(LinkFilter.All);
  let copiedId = $state<string | null>(null);

  const shown = $derived(links.filter((link) => matches(link, filter)));

  function statusLabel(link: Link): string {
    if (link.access === LinkAccess.Unavailable) {
      return 'app.links.unavailable';
    }

    return `app.links.${link.status}`;
  }

  function when(iso: string): string {
    return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  async function copy(id: string) {
    await navigator.clipboard.writeText(`${location.origin}${sharePathOf(id)}`);
    copiedId = id;
    setTimeout(() => (copiedId = null), COPIED_MS);
  }
</script>

<section class="links" data-testid="links">
  {#if links.length}
    <header>
      <nav>
        {#each FILTERS as item (item.id)}
          <button type="button" class:active={filter === item.id} onclick={() => (filter = item.id)}>{$_(item.label)}</button>
        {/each}
      </nav>
    </header>
  {/if}

  <p class="kinds" data-testid="link-kinds"><strong>{LINK_KIND_NAME[LinkKind.Live]}</strong> {LINK_KIND_EXPLAINER[LinkKind.Live]}<br /><strong>{LINK_KIND_NAME[LinkKind.Cloud]}</strong> {LINK_KIND_EXPLAINER[LinkKind.Cloud]}</p>

  {#if !links.length}
    <p class="empty" data-testid="links-empty">{$_('app.links.empty')}</p>
  {:else}
    <ul>
      {#each shown as link (link.id)}
        <li data-testid="link-row" data-status={link.status} data-access={link.access}>
          <div class="info">
            <span class="name">{link.name} <span class="kind" data-testid="link-kind" data-kind={link.kind} title={LINK_KIND_EXPLAINER[link.kind]}>{LINK_KIND_NAME[link.kind]}</span></span>
            <span class="meta">
              {#if link.relation === LinkRelation.Opened && link.hostName}{$_('app.links.by', { values: { name: link.hostName } })} · {/if}
              {#if link.role}{$_(`app.links.role.${link.role}`)} · {/if}
              {$_(`app.links.visibility.${link.visibility}`)} · {when(link.startedAt)}
            </span>
          </div>
          <span class="status" class:live={link.status === LinkStatus.Live && isOpenable(link)}>{$_(statusLabel(link))}</span>
          <div class="actions">
            {#if link.relation === LinkRelation.Hosted && isRunning(link)}
              <button type="button" class="fd-pill compact" onclick={() => copy(link.id)}>{copiedId === link.id ? $_('app.links.copied') : $_('app.links.copy')}</button>
            {/if}
            {#if isOpenable(link)}
              <a class="fd-pill compact" href={sharePathOf(link.id)}>{$_(link.status === LinkStatus.Offline ? 'app.links.openSnapshot' : 'app.links.open')}</a>
            {/if}
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .kinds {
    margin: 0 0 var(--sx-s5);
    font-size: 14px;
    line-height: 1.6;
    color: var(--sx-ink-2);
  }

  .kind {
    margin-left: var(--sx-s2);
    padding: 3px 9px;
    border-radius: var(--sx-radius-md);
    background: var(--sx-pill);
    font-size: 13px;
    color: #fff;
    text-transform: lowercase;
  }

  .links {
    width: 100%;
    color: #fff;
  }

  header {
    margin-bottom: var(--sx-s4);
  }

  nav {
    display: flex;
    gap: var(--sx-s1);
  }

  nav button {
    height: 34px;
    padding: 0 14px;
    border: 0;
    border-radius: 999px;
    background: none;
    font: inherit;
    color: var(--sx-ink-2);
    text-transform: lowercase;
    cursor: pointer;
  }

  nav button:hover {
    background: var(--sx-hover);
    color: #fff;
  }

  nav button.active {
    background: var(--sx-pill);
    color: #fff;
  }

  nav button:focus-visible {
    outline: 2px solid var(--sx-accent);
    outline-offset: 2px;
  }

  ul {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    border: 1px solid var(--sx-line);
    border-radius: var(--sx-radius-xl);
    background: var(--fd-card);
    list-style: none;
    overflow: hidden;
  }

  li {
    display: flex;
    align-items: center;
    gap: var(--sx-s3);
    padding: 18px 26px;
  }

  li + li {
    border-top: 1px solid var(--sx-line);
  }

  li[data-status='ended'] .name,
  li[data-status='expired'] .name,
  li[data-access='unavailable'] .name {
    color: var(--sx-ink-3);
  }

  .info {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }

  .name {
    overflow: hidden;
    font-size: 18px;
    letter-spacing: -0.02em;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .meta {
    overflow: hidden;
    font-size: 13px;
    color: var(--sx-ink-3);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .status {
    min-width: 64px;
    text-align: right;
    font-family: var(--sx-mono);
    font-size: 12px;
    color: var(--sx-ink-3);
  }

  .status.live {
    color: #3ecf6e;
  }

  .actions {
    display: flex;
    justify-content: flex-end;
    min-width: 160px;
    gap: var(--sx-s2);
  }

  .empty {
    margin: 0;
    padding: 36px;
    border: 1px solid var(--sx-line);
    border-radius: var(--sx-radius-xl);
    background: var(--fd-card);
    font-size: 17px;
    line-height: 1.5;
    color: var(--sx-ink-2);
  }

  @media (max-width: 767px) {
    li {
      flex-wrap: wrap;
      padding: 16px 18px;
    }

    .info {
      flex-basis: 100%;
    }

    .status {
      min-width: 0;
    }

    .actions {
      flex: 1;
      flex-wrap: wrap;
      min-width: 0;
    }
  }
</style>
