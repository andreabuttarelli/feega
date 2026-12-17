<script lang="ts">
  import type { Snippet } from 'svelte';
  import { onMount } from 'svelte';
  import { detectOs, downloadFor, Os } from '../desktop-download';
  import InstallMenu from '../InstallMenu.svelte';
  import CommandField from '../CommandField.svelte';
  import { faqJsonLd } from '../structured-data';
  import ToolShell from '../tools/ToolShell.svelte';
  import Faq from '../alternatives/Faq.svelte';
  import PixelField from '../home/PixelField.svelte';
  import type { Meta, Question } from './surface';

  type Hero = { heading: string; lead: string; fine: string };

  type Props = {
    meta: Meta;
    hero: Hero;
    faq: readonly Question[];
    cta: { heading: string; text: string };
    command: string;
    place: string;
    top?: Snippet;
    children: Snippet;
  };

  let { meta, hero, faq, cta, command, place, top, children }: Props = $props();

  let os = $state(Os.Unknown);
  const download = $derived(downloadFor(os));

  onMount(() => {
    os = detectOs(navigator.userAgent);
  });
</script>

<svelte:head>
  <title>{meta.title}</title>
  <meta name="description" content={meta.description} />
  <meta property="og:title" content={meta.title} />
  <meta property="og:description" content={meta.description} />
  <meta name="twitter:title" content={meta.title} />
  <meta name="twitter:description" content={meta.description} />
  {@html faqJsonLd(faq)}
</svelte:head>

<ToolShell>
  <section class="hero top">
    <div class="bg" aria-hidden="true"><PixelField /></div>
    <h1 class="site-display">{hero.heading}</h1>
    <p class="lead">{hero.lead}</p>
    <p class="fine">{hero.fine}</p>
    {#if top}
      <div class="extra">{@render top()}</div>
    {/if}
  </section>

  {@render children()}

  <section class="block">
    <h2>questions</h2>
    <Faq items={faq} />
  </section>

  <section class="block hero">
    <h2>{cta.heading}</h2>
    <p class="lead">{cta.text}</p>
    <div class="cta"><InstallMenu {download} {place} /></div>
    <p class="dev">developer? run it from the terminal</p>
    <div class="command"><CommandField {command} /></div>
  </section>
</ToolShell>

<style>
  .top {
    position: relative;
    isolation: isolate;
  }

  .bg {
    position: absolute;
    top: -96px;
    left: 50%;
    z-index: -1;
    width: 100vw;
    height: 560px;
    overflow: hidden;
    transform: translateX(-50%);
  }

  .bg::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(to bottom, transparent, #000);
  }

  .extra {
    width: 100%;
    margin-top: 36px;
  }

  .cta {
    display: flex;
    justify-content: center;
    margin: 28px 0 0;
  }

  .command {
    width: 100%;
    max-width: 420px;
    margin-top: 10px;
    font-size: 14px;
  }

  .dev {
    margin: 36px 0 0;
    font-size: 14px;
    color: rgb(255 255 255 / 0.55);
  }

  h2 {
    margin: 0 0 24px;
    font-size: clamp(32px, 8vw, 48px);
    font-weight: 600;
    letter-spacing: -0.04em;
    line-height: 1;
    text-align: left;
  }

  .hero h2 {
    text-align: center;
  }

  .block :global(.faq details) {
    padding: 16px 0;
    border-bottom: 1px solid rgb(255 255 255 / 0.12);
  }

  .block :global(.faq summary) {
    cursor: pointer;
    font-size: 18px;
  }

  .block :global(.faq p) {
    margin: 10px 0 0;
    max-width: 70ch;
    color: rgb(255 255 255 / 0.65);
  }
</style>
