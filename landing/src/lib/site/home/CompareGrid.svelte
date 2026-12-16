<script lang="ts">
  import Dither from './Dither.svelte';
  import { COMPARE_CARDS } from './compare-cards';

  const FEEGA_MARK = '/site/favicon.svg';
</script>

<section class="compare-grid site-wide" aria-labelledby="compare-grid-title">
  <h2 id="compare-grid-title">compare Feega</h2>

  <ul>
    {#each COMPARE_CARDS as card (card.href)}
      <li>
        <a href={card.href}>
          <span class="glow" aria-hidden="true">
            <Dither scene={card.backdrop} />
            <span class="logos">
              <span class="disc"><img src={FEEGA_MARK} alt="" width="28" height="28" /></span>
              <span class="disc">
                {@html card.logo}
              </span>
            </span>
          </span>
          <span class="title">{card.title}</span>
          <span class="arrow" aria-hidden="true">→</span>
        </a>
      </li>
    {/each}
  </ul>
</section>

<style>
  .compare-grid {
    padding: var(--site-section) 20px;
    color: var(--site-ink);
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
    min-width: 0;
  }

  a {
    display: grid;
    grid-template-columns: 1fr auto;
    grid-template-rows: 150px auto;
    align-items: center;
    width: 100%;
    min-width: 0;
    overflow: hidden;
    border-radius: 16px;
    background: #111;
    color: inherit;
    text-decoration: none;
  }

  a:focus-visible {
    outline: 2px solid #ff5100;
    outline-offset: 3px;
  }

  .glow {
    grid-column: 1 / -1;
    display: grid;
    place-items: center;
    height: 100%;
    position: relative;
    overflow: hidden;
    background: #0b0b0b;
  }

  .logos {
    position: relative;
    display: flex;
  }

  .disc :global(svg) {
    width: 28px;
    height: 28px;
  }

  .disc {
    display: grid;
    place-items: center;
    width: 56px;
    height: 56px;
    border-radius: 50%;
    background: #fff;
    color: #111;
    font-size: 22px;
    font-weight: 600;
  }

  .disc + .disc {
    margin-left: -6px;
  }

  .title {
    padding: 18px 0 18px 20px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 18px;
    letter-spacing: -0.02em;
  }

  .arrow {
    padding-right: 20px;
    font-size: 18px;
    transition: transform 160ms ease;
  }

  a:hover .arrow {
    transform: translateX(4px);
  }

  @media (min-width: 640px) {
    ul {
      grid-template-columns: repeat(2, 1fr);
    }
  }

  @media (min-width: 1100px) {
    .compare-grid {
      padding-left: 0;
      padding-right: 0;
    }

    ul {
      grid-template-columns: repeat(4, 1fr);
    }
  }
</style>
