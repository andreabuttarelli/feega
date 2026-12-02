<script lang="ts">
  import { PageId, QUOTES, type Props } from './model';

  let { page, values, focus = null }: { page: PageId; values: Record<string, Props>; focus?: string | null } = $props();

  let slide = $state(0);

  const at = (id: string) => values[id];
</script>

{#snippet button(id: string)}
  {@const p = at(id)}
  <span class="btn {p.variant} {p.size}" data-el={id}>{p.label}</span>
{/snippet}

{#snippet badge(id: string)}
  {@const p = at(id)}
  <span class="badge {p.tone}" data-el={id}>{p.text}</span>
{/snippet}

{#snippet card(id: string)}
  {@const p = at(id)}
  <div class="plan" class:featured={p.featured} data-el={id}>
    <b>{p.title}</b>
    <span class="price">{p.price}<small>/mo</small></span>
    <i></i><i></i><i></i>
    <span class="btn {p.featured ? 'primary' : 'ghost'} md">choose {p.title}</span>
  </div>
{/snippet}

{#snippet nav(p: string)}
  <header class="bar" data-el="{p}.nav">
    <span class="brand" data-el="{p}.brand"><em></em>Lumen</span>
    <nav class="links" data-el="{p}.links"><b>Product</b><b>Pricing</b><b>Blog</b></nav>
    {@render button(`${p}.cta`)}
  </header>
{/snippet}

{#if focus}
  <div class="stage" data-testid="focus-stage">
    <div class="subject">
      {#if focus.startsWith('pricing.')}{@render card(focus)}{:else if focus.endsWith('.badge') || focus.endsWith('.tag')}{@render badge(focus)}{:else}{@render button(focus)}{/if}
    </div>
  </div>
{:else}
<div class="site" data-el="{page}.root">
  {#if page === PageId.Home}
    {@render nav('home')}
    <section class="hero" data-el="home.hero">
      {@render badge('home.badge')}
      <h1 data-el="home.title">Design the page you already shipped.</h1>
      <p class="lead" data-el="home.lead">Click anything in your running app, change it, and the edit lands in your source as a clean diff.</p>
      <div class="actions" data-el="home.actions">
        {@render button('home.primary')}
        {@render button('home.ghost')}
      </div>
    </section>
    <section class="grid" data-el="home.features">
      {#each ['f1', 'f2', 'f3'] as f, i (f)}
        <article class="feat g{i}" data-el="home.{f}"><i></i><b>{['Select', 'Edit', 'Review'][i]}</b><span>{['Point at any element.', 'Change props and styles.', 'Every change is a diff.'][i]}</span></article>
      {/each}
    </section>
    <section class="slider" data-el="home.slider">
      <blockquote class="slide">{QUOTES[slide].text}<cite>{QUOTES[slide].who}</cite></blockquote>
      <div class="dots">
        {#each QUOTES as q, i (q.who)}
          <button type="button" class="dot" class:on={i === slide} aria-label="slide {i + 1}" data-demo="slide-{i}" onclick={(e) => (e.stopPropagation(), (slide = i))}></button>
        {/each}
      </div>
    </section>
  {:else if page === PageId.Pricing}
    {@render nav('pricing')}
    <section class="head" data-el="pricing.head">
      <h1 data-el="pricing.title">Simple pricing.</h1>
      <p class="lead" data-el="pricing.lead">Free for solo work. Pay when your team joins.</p>
    </section>
    <section class="plans" data-el="pricing.plans">
      {@render card('pricing.free')}
      {@render card('pricing.pro')}
      {@render card('pricing.team')}
    </section>
  {:else}
    {@render nav('post')}
    <article class="post" data-el="post.article">
      {@render badge('post.tag')}
      <h1 data-el="post.title">Ship faster by designing in the codebase.</h1>
      <p class="meta" data-el="post.meta">Andrea · 4 min read</p>
      <p class="body" data-el="post.body">Handoff is where intent goes to die. When the design tool edits the same files your agent edits, the review is a diff instead of a meeting.</p>
      <blockquote data-el="post.quote">Every change is a diff you can read.</blockquote>
    </article>
  {/if}
</div>
{/if}

<style>
  .stage {
    display: grid;
    place-items: center;
    height: 100%;
    padding-top: 48px;
    box-sizing: border-box;
    background-color: #0f0f10;
    background-image: radial-gradient(rgb(255 255 255 / 0.1) 1px, transparent 1px);
    background-size: 20px 20px;
  }

  .subject {
    display: grid;
    width: max-content;
    max-width: calc(100% - 32px);
    padding: 24px;
  }

  .subject :global(.plan) {
    width: 280px;
    max-width: 100%;
  }

  .slider {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 0 32px 48px;
  }

  .slide {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-height: 72px;
    margin: 0;
    padding: 20px;
    border: 1px solid #232325;
    border-radius: 14px;
    background: #151517;
    font-size: 18px;
    line-height: 1.35;
  }

  .slide cite {
    color: #8a8780;
    font-size: 13px;
    font-style: normal;
  }

  .dots {
    display: flex;
    gap: 8px;
  }

  .dot {
    width: 8px;
    height: 8px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: #3a3a3d;
    cursor: pointer;
  }

  .dot.on {
    background: #f0eee9;
  }

  .site {
    container-type: inline-size;
    min-height: 100%;
    background: #0f0f10;
    color: #f0eee9;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif;
    cursor: default;
  }

  .bar {
    display: flex;
    align-items: center;
    gap: 24px;
    height: 64px;
    padding: 0 32px;
    border-bottom: 1px solid #232325;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 18px;
    font-weight: 600;
  }

  .brand em {
    width: 16px;
    height: 16px;
    border-radius: 5px;
    background: linear-gradient(135deg, #ff5100, #ff8a3d);
  }

  .links {
    display: flex;
    gap: 20px;
    margin-left: auto;
    color: #b4b1ab;
    font-size: 14px;
  }

  .links b {
    font-weight: 400;
  }

  .btn {
    display: inline-flex;
    align-items: center;
    padding: 12px 20px;
    border-radius: 10px;
    font-size: 15px;
    font-weight: 500;
    white-space: nowrap;
  }

  .btn.sm {
    padding: 8px 14px;
    border-radius: 8px;
    font-size: 14px;
  }

  .btn.primary {
    background: #ff5100;
    color: #fff;
  }

  .btn.ghost {
    box-shadow: inset 0 0 0 1px #3d3d3d;
    color: #f0eee9;
  }

  .badge {
    display: inline-flex;
    align-self: flex-start;
    padding: 4px 10px;
    border-radius: 999px;
    font-size: 12px;
  }

  .badge.accent {
    background: rgb(255 81 0 / 0.16);
    color: #ff8a3d;
  }

  .badge.neutral {
    background: #232325;
    color: #b4b1ab;
  }

  .hero,
  .head,
  .post {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 18px;
    padding: 72px 32px 48px;
  }

  .head {
    padding: 56px 32px 16px;
  }

  .post {
    max-width: 720px;
    margin: 0 auto;
    padding-top: 48px;
  }

  h1 {
    margin: 0;
    max-width: 640px;
    font-size: 56px;
    line-height: 1.04;
    font-weight: 600;
    letter-spacing: -0.03em;
  }

  .head h1 {
    font-size: 48px;
  }

  .post h1 {
    font-size: 44px;
  }

  .lead,
  .body {
    margin: 0;
    max-width: 520px;
    color: #b4b1ab;
    font-size: 18px;
    line-height: 1.5;
  }

  .meta {
    margin: 0;
    color: #8a8780;
    font-size: 14px;
  }

  .body {
    font-size: 17px;
    max-width: none;
  }

  blockquote {
    margin: 0;
    padding-left: 16px;
    border-left: 2px solid #ff5100;
    font-size: 20px;
    line-height: 1.4;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    margin-top: 6px;
  }

  .grid,
  .plans {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 16px;
    padding: 0 32px 56px;
  }

  .plans {
    padding-top: 16px;
  }

  .feat {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 20px;
    border-radius: 14px;
    background: #171718;
    font-size: 14px;
    color: #b4b1ab;
  }

  .feat b {
    color: #f0eee9;
    font-size: 16px;
  }

  .feat i {
    width: 28px;
    height: 28px;
    border-radius: 8px;
    background: #ff5100;
  }

  .feat.g1 i {
    background: #ff8a3d;
  }

  .feat.g2 i {
    background: #004dff;
  }

  .plan {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
    padding: 24px;
    border-radius: 16px;
    background: #171718;
    box-shadow: inset 0 0 0 1px #232325;
  }

  .plan.featured {
    box-shadow: inset 0 0 0 1px #ff5100;
    background: rgb(255 81 0 / 0.07);
  }

  .plan .price {
    font-size: 36px;
    font-weight: 600;
    letter-spacing: -0.03em;
  }

  .plan small {
    font-size: 14px;
    font-weight: 400;
    color: #8a8780;
  }

  .plan i {
    width: 70%;
    height: 8px;
    border-radius: 4px;
    background: #232325;
  }

  .plan .btn {
    margin-top: 8px;
  }

  @container (max-width: 640px) {
    .bar {
      padding: 0 16px;
      gap: 12px;
    }

    .links {
      display: none;
    }

    .btn.sm {
      margin-left: auto;
    }

    .hero,
    .head,
    .post {
      padding: 36px 16px 28px;
    }

    h1,
    .head h1,
    .post h1 {
      font-size: 34px;
    }

    .grid,
    .plans {
      grid-template-columns: 1fr;
      padding: 0 16px 32px;
    }
  }

  .site :global([data-el]:hover:not(:has([data-el]:hover))) {
    outline: 1px solid rgb(10 132 255 / 0.6);
    outline-offset: -1px;
    cursor: pointer;
  }
</style>
