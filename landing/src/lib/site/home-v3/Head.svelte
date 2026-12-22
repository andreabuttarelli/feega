<script lang="ts">
  let { id, title, lead, align = 'left' }: { id: string; title: string; lead: string; align?: 'left' | 'center' } = $props();
</script>

<header class="head" class:center={align === 'center'}>
  <h2 id="{id}-title">{title}</h2>
  <p>{lead}</p>
</header>

<style>
  .head {
    display: grid;
    gap: 12px;
    max-width: 58ch;
    margin-bottom: 36px;
  }

  .head.center {
    margin-inline: auto;
    text-align: center;
  }

  h2 {
    margin: 0;
    font-weight: 400;
    font-variation-settings: 'wght' 400;
    letter-spacing: -0.04em;
    line-height: 1.04;
    color: var(--site-ink);
    font-size: clamp(32px, 8vw, 40px);
    text-wrap: balance;
  }

  p {
    margin: 0;
    font-size: 16.5px;
    line-height: 1.45;
    letter-spacing: -0.015em;
    color: color-mix(in srgb, var(--site-ink) 65%, transparent);
  }

  @media (min-width: 900px) {
    .head {
      margin-bottom: 44px;
    }

    h2 {
      font-size: clamp(38px, 4vw, 48px);
    }

    p {
      font-size: 18.5px;
    }
  }
</style>
