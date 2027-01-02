<script lang="ts">
  import { _ } from 'svelte-i18n';
  import PageTitle from '$lib/components/PageTitle.svelte';
  import CopyCommand from '$lib/components/app/CopyCommand.svelte';
  import { CATALOG } from '$lib/download/catalog';
  import { Device, deviceOf, isPhone, offersFor } from '$lib/download/offers';

  let { data } = $props();

  const device = deviceOf(navigator.userAgent, navigator.maxTouchPoints);
  const { main, rest } = offersFor(device);
  const top = main ? CATALOG[main] : null;
</script>

<svelte:head><title>{$_('app.get.title')} · Feega</title></svelte:head>

<div class="page" data-testid="download-home">
  <header>
    <PageTitle text={$_('app.get.title')} />
  </header>

  {#if top}
    <section class="pick" data-testid={`offer-${main}`}>
      <div>
        <h2>{top.name}</h2>
        <p>{$_(top.specKey)}</p>
      </div>
      <div class="actions">
        <a class="go" href={top.links[0].href} data-testid="download-main">{$_(top.actionKey)}</a>
        {#each top.links.slice(1) as other (other.href)}
          <a class="link" href={other.href}>{$_(other.labelKey)}</a>
        {/each}
      </div>
    </section>
  {/if}

  {#if device === Device.Android}
    <p class="note" data-testid="android-soon">{$_('app.get.androidSoon')}</p>
  {/if}
  {#if isPhone(device)}
    <p class="note" data-testid="get-on-computer">{$_('app.get.computer')}</p>
  {/if}

  <ul class="list">
    {#each rest as offer (offer)}
      {@const card = CATALOG[offer]}
      <li data-testid={`offer-${offer}`}>
        <div class="what">
          <h3>{card.name}</h3>
          <p>{$_(card.specKey)}</p>
        </div>
        <div class="actions">
          {#each card.links as item (item.href)}
            <a class="pill" href={item.href}>{$_(item.labelKey)}</a>
          {/each}
          {#if card.command}<CopyCommand command={card.command} />{/if}
        </div>
      </li>
    {/each}
  </ul>

  <p class="then" data-testid="then-sign-in">
    <span>{$_('app.get.then')}</span>
    {$_('app.get.signIn')}
    <small>{data.profile.email}</small>
  </p>
</div>

<style>
  .page {
    max-width: 720px;
    margin: 0 auto;
  }

  header {
    margin-bottom: 32px;
  }

  h2,
  h3,
  p {
    margin: 0;
  }

  .note {
    margin-top: 20px;
    font-size: 17px;
    line-height: 1.4;
    color: var(--sx-ink-2);
  }

  .pick {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    padding: 28px 24px;
    border-radius: var(--sx-radius-xl);
    background: var(--fd-card);
  }

  h2 {
    font-size: 34px;
    font-weight: var(--sx-w-body);
    letter-spacing: var(--sx-track-title);
    line-height: 1;
  }

  .pick p,
  .what p {
    margin-top: 6px;
    font-size: 14px;
    color: var(--sx-ink-3);
  }

  .go {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 52px;
    padding: 0 28px;
    border-radius: 999px;
    background: var(--sx-accent);
    color: #fff;
    font-size: 17px;
    font-weight: 600;
    text-decoration: none;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
  }

  .link {
    padding: 0 10px;
    color: var(--sx-ink-2);
    font-size: 15px;
  }

  .list {
    display: grid;
    grid-auto-rows: 1fr;
    gap: 2px;
    margin: 16px 0 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    min-height: 72px;
    padding: 12px 16px 12px 24px;
    border-radius: var(--sx-radius-xl);
    background: var(--fd-card);
  }

  .what {
    min-width: 0;
  }

  h3 {
    font-size: 17px;
    font-weight: 600;
    letter-spacing: -0.02em;
  }

  .pill {
    display: inline-flex;
    align-items: center;
    height: 36px;
    padding: 0 14px;
    border-radius: 999px;
    background: var(--sx-pill);
    color: #fff;
    font-size: 14px;
    text-decoration: none;
    white-space: nowrap;
  }

  .pill:hover {
    background: var(--sx-grey-2);
  }

  a:focus-visible {
    outline: 2px solid var(--sx-accent);
    outline-offset: 2px;
  }

  .then {
    margin-top: 32px;
    font-size: 20px;
    letter-spacing: -0.02em;
    line-height: 1.4;
  }

  .then span {
    display: block;
    font-family: var(--sx-mono);
    font-size: var(--sx-fs-mono);
    color: var(--sx-ink-3);
  }

  .then small {
    display: block;
    font-size: 14px;
    color: var(--sx-ink-3);
  }

  @media (max-width: 767.98px) {
    .pick .actions,
    .go {
      width: 100%;
    }

    .pick .actions {
      justify-content: center;
    }

    li {
      flex-direction: column;
      align-items: flex-start;
      gap: 12px;
      padding: 16px 20px;
    }

    .what p {
      margin-top: 2px;
    }

    .list {
      grid-auto-rows: auto;
    }

    .actions {
      justify-content: flex-start;
    }
  }
</style>
