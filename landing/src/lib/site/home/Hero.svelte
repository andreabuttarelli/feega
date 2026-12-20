<script lang="ts">
  import { lower } from '../lower';
  import InstallCta from '../InstallCta.svelte';
  import { HERO_HEADLINE } from '../home';
  import UseCases from './UseCases.svelte';
  import { LEAD_AGENTS, type AgentChip } from './works-with';
  import PixelField from './PixelField.svelte';
  import WorksWith from './WorksWith.svelte';

  import { HeadlineSize, StackRows } from './headline-size';
  import type { Snippet } from 'svelte';

  let { headline = HERO_HEADLINE, size = HeadlineSize.Display, lead, art, title, stack = StackRows.Show }: { headline?: string; size?: HeadlineSize; lead?: Snippet; art?: Snippet; title?: Snippet; stack?: StackRows } = $props();
</script>

<svelte:head>
  <link rel="preload" href="/site/fonts/instrument-serif-latin.woff2" as="font" type="font/woff2" crossorigin="anonymous" />
</svelte:head>

{#snippet agents(list: readonly AgentChip[], joiner: string)}{#each list as c, i}{#if i > 0}{i === list.length - 1 ? ` ${joiner} ` : ', '}{/if}<span class="chip"><span class="icon">{@html c.icon}</span><b>{c.name}</b></span>{/each}{/snippet}

<section class="hero" id="hero">
  <h1 class="site-display" class:compact={size === HeadlineSize.Compact} class:sans={title} data-agent-id="hero-title">{#if title}{@render title()}{:else}{lower(headline)}{/if}</h1>

  <p class="lead" data-agent-id="hero-lead">
    {#if lead}
      {@render lead()}
    {:else}
      design your real product, not a copy of it. map its flows, watch ai users try them, and let your agent build what you decide, with
      {@render agents(LEAD_AGENTS, 'or')}.
      every change lands straight in the code.
    {/if}
  </p>

  <InstallCta id="hero-install" place="hero" />


  {#if art}
    <div class="art">{@render art()}</div>
  {:else}
    <div class="bleed"><PixelField /><div class="inset"><UseCases /></div></div>
  {/if}

  {#if stack === StackRows.Show}
    <WorksWith />
  {/if}
</section>

<style>
  .hero {
    display: flex;
    flex-direction: column;
    align-items: center;
    max-width: 430px;
    margin: 0 auto;
    padding: 180px 20px 0;
    position: relative;
    text-align: center;
  }





  h1 {
    font-size: clamp(56px, 18vw, 84px);
    line-height: 0.95;
    text-wrap: balance;
  }

  .lead {
    margin-top: 22px;
    line-height: 1.9;
    color: rgba(255, 255, 255, 0.8);
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 1px 6px;
    border-radius: var(--ui-radius-md, 6px);
    background: rgba(255, 255, 255, 0.1);
    color: #fff;
    text-decoration: none;
    vertical-align: middle;
    line-height: 1.4;
  }

  .chip:hover {
    background: rgba(255, 255, 255, 0.18);
  }

  .chip .icon {
    display: inline-flex;
    width: 18px;
    height: 18px;
  }

  .chip :global(svg) {
    width: 18px;
    height: 18px;
  }

  .hero > :global(.install) {
    margin-top: 28px;
  }


  .bleed {
    position: relative;
    width: 100%;
    max-width: var(--site-max);
    margin: 64px auto 0;
    background: #0d0d0d;
    border-radius: 20px;
    overflow: hidden;
  }

  .inset {
    position: relative;
    padding: 24px;
  }

  @media (max-width: 809.98px) {
    .inset {
      padding: 12px;
    }
  }

  .art {
    width: 100%;
    max-width: var(--site-max);
    margin: 36px auto 0;
    border-radius: var(--ui-radius-lg, 10px);
    border: 1px solid rgba(255, 255, 255, 0.1);
    overflow: hidden;
  }

  .art :global(img) {
    display: block;
    width: 100%;
    height: auto;
  }

  h1.sans {
    font-family: var(--sx-font);
    font-weight: 600;
    letter-spacing: -0.05em;
    line-height: 1;
  }

  h1.compact {
    font-size: clamp(36px, 9vw, 52px);
    line-height: 1;
  }

  @media (min-width: 1200px) {
    .hero {
      max-width: var(--site-max);
      padding: 150px 20px 0;
    }

    h1 {
      font-size: 80px;
      line-height: 64px;
    }

    h1.compact {
      font-size: 60px;
      line-height: 60px;
      max-width: 1000px;
    }

    .lead {
      width: 640px;
      font-size: 16px;
    }
  }

  @media (min-width: 810px) and (max-width: 1199.98px) {
    .hero {
      max-width: none;
      padding: 150px 24px 0;
    }

    h1 {
      font-size: 80px;
      line-height: 64px;
    }

    h1.compact {
      font-size: 52px;
      line-height: 54px;
    }

    .lead {
      width: 600px;
      font-size: 16px;
    }
  }


  @media (max-width: 809.98px) {
    .lead {
      font-size: 16px;
    }
  }
</style>
