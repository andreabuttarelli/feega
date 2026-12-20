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
    gap: 16px;
    max-width: 60ch;
    margin-bottom: 32px;
  }

  .head.center {
    margin-inline: auto;
    text-align: center;
  }

  h2 {
    margin: 0;
    font-family: var(--sx-font);
    font-weight: 600;
    letter-spacing: -0.05em;
    line-height: 1;
    color: #fff;
    font-size: 34px;
    text-wrap: balance;
  }

  p {
    margin: 0;
    font-size: 17px;
    line-height: 1.3;
    letter-spacing: -0.02em;
    color: rgba(255, 255, 255, 0.55);
  }

  @media (min-width: 900px) {
    h2 {
      font-size: 46px;
    }

    p {
      font-size: 18px;
    }
  }
</style>
