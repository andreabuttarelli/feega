<script lang="ts">
  import CommandField from '../CommandField.svelte';
  import Dither from './Dither.svelte';
  import { DOWNLOAD_CARDS, GridPlacement, REQUIREMENTS_LABEL, REQUIREMENT_LINKS } from './download-cards';

  let { placement = GridPlacement.Home }: { placement?: GridPlacement } = $props();
</script>

<section class="downloads" class:site-wide={placement === GridPlacement.Home} class:page={placement === GridPlacement.Page} aria-labelledby={placement === GridPlacement.Home ? 'downloads-title' : undefined} aria-label={placement === GridPlacement.Page ? 'Download Feega' : undefined}>
  {#if placement === GridPlacement.Home}
    <h2 id="downloads-title">download Feega</h2>
  {/if}

  <ul>
    {#each DOWNLOAD_CARDS as card (card.name)}
      <li>
        <div class="top">
          <Dither scene={card.scene} />
          <span class="icon" aria-hidden="true">{@html card.icon}</span>
          <span class="pill">{card.badge}</span>
        </div>

        <div class="body">
          <h3>{card.name}</h3>
          <p class="spec">{card.spec}</p>

          {#if card.command}
            <CommandField command={card.command} />
          {/if}

          <div class="links">
            {#each card.links as link (link.href)}
              <a href={link.href} target={link.href.startsWith('http') ? '_blank' : undefined} rel={link.href.startsWith('http') ? 'noopener' : undefined}>{link.label} <span aria-hidden="true">{link.arrow}</span></a>
            {/each}
          </div>
        </div>
      </li>
    {/each}
  </ul>

  <p class="foot">
    {REQUIREMENTS_LABEL}
    {#each REQUIREMENT_LINKS as link, i (link.href)}{i > 0 ? ', ' : ' '}<a href={link.href}>{link.label}</a>{/each}
  </p>
</section>

<style>
  .downloads {
    padding: var(--site-section) 20px;
    color: var(--site-ink);
  }

  .downloads.page {
    padding: 40px 0 0;
  }

  h2 {
    margin: 0 0 48px;
    font-size: clamp(34px, 4vw, 48px);
    line-height: 1.04;
    letter-spacing: -0.04em;
    font-weight: 400;
  }

  ul {
    display: grid;
    grid-template-columns: 1fr;
    gap: 16px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex-direction: column;
    min-width: 0;
    overflow: hidden;
    border-radius: 16px;
    background: #111;
  }

  .top {
    position: relative;
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    height: 170px;
    padding: 20px;
    overflow: hidden;
    background: #0b0b0b;
  }

  .icon,
  .pill {
    position: relative;
  }

  .icon {
    display: grid;
    place-items: center;
    width: 64px;
    height: 64px;
    border-radius: 50%;
    background: #fff;
    color: #111;
  }

  .icon :global(svg) {
    width: 32px;
    height: 32px;
  }

  .pill {
    padding: 4px 12px;
    border-radius: 999px;
    background: #111;
    font-size: 13px;
    letter-spacing: -0.01em;
  }

  .body {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 12px;
    padding: 20px;
  }

  h3 {
    margin: 0;
    font-size: 32px;
    line-height: 1;
    letter-spacing: -0.04em;
    font-weight: 500;
  }

  .spec {
    margin: 0;
    font-size: 15px;
    color: color-mix(in srgb, var(--site-ink) 65%, transparent);
  }

  .links {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 20px;
    margin-top: auto;
    padding-top: 8px;
  }

  .links a,
  .foot a {
    color: var(--site-ink);
    text-decoration: underline;
    text-underline-offset: 4px;
  }

  .links a:hover,
  .foot a:hover {
    color: #ff5100;
  }

  .foot {
    margin: 32px 0 0;
    font-size: 15px;
    color: color-mix(in srgb, var(--site-ink) 65%, transparent);
  }

  @media (min-width: 810px) {
    ul {
      grid-template-columns: repeat(6, 1fr);
    }

    li {
      grid-column: span 2;
    }

    li:nth-child(n + 4) {
      grid-column: span 3;
    }
  }

  @media (min-width: 1200px) {
    .downloads {
      padding-inline: 0;
    }
  }
</style>
