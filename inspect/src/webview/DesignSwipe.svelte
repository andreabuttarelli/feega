<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import { bring } from './design-bring.svelte';
  import { swipe } from './design-swipe.svelte';

  type Props = { pageUrl: string };

  let { pageUrl }: Props = $props();

  const at = $derived(swipe.at);
  const close = () => (swipe.at = null);

  function bringIn() {
    if (at) {
      bring.link(at.link, at.ids.length > 0 ? at.ids : undefined);
    }
    close();
  }
</script>

{#if at}
  <article class="swipe" data-testid="design-swipe">
    <header>
      <h2>{at.link.name}</h2>
      <button type="button" class="x" aria-label="Close" data-testid="design-swipe-close" onclick={close}><X size={16} /></button>
    </header>
    <div class="stage">
      <figure>
        <img src={at.picture} alt="The design" data-testid="design-swipe-design" />
        <figcaption>the design</figcaption>
      </figure>
      <figure>
        <iframe src={pageUrl} title="Your page" tabindex="-1" data-testid="design-swipe-page"></iframe>
        <figcaption>your page</figcaption>
      </figure>
    </div>
    <footer>
      <button type="button" class="later" data-testid="design-swipe-later" onclick={close}>not now</button>
      <button type="button" class="go" data-testid="design-swipe-bring" onclick={bringIn}>bring it into your code</button>
    </footer>
  </article>
{/if}

<style>
  .swipe {
    position: fixed;
    inset: 40px;
    z-index: 40;
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 20px;
    border-radius: var(--ui-radius-lg, 20px);
    background: #141414;
    box-shadow: 0 30px 80px rgba(0, 0, 0, 0.6);
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  h2 {
    margin: 0;
    font-size: 24px;
    font-weight: 500;
    letter-spacing: -0.04em;
  }

  .x {
    display: flex;
    padding: 8px;
    border: 0;
    border-radius: 999px;
    background: #242424;
    color: inherit;
    cursor: pointer;
  }

  .stage {
    display: grid;
    flex: 1;
    grid-template-columns: 1fr 1fr;
    gap: 14px;
    min-height: 0;
  }

  figure {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-height: 0;
    margin: 0;
  }

  img,
  iframe {
    flex: 1;
    min-height: 0;
    width: 100%;
    border: 0;
    border-radius: var(--ui-radius-md, 14px);
    background: #1c1c1c;
  }

  img {
    object-fit: contain;
    object-position: top;
  }

  figcaption {
    color: var(--ui-text-3);
    font-size: 13px;
  }

  footer {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
  }

  .later,
  .go {
    padding: 10px 22px;
    border: 0;
    border-radius: 999px;
    font: inherit;
    cursor: pointer;
  }

  .later {
    background: #242424;
    color: inherit;
  }

  .go {
    background: #ff5100;
    color: #fff;
  }
</style>
