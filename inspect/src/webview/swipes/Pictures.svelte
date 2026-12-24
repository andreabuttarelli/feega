<script lang="ts">
  import { PictureSide } from '../../host/proposals/pictures';
  import { Shot, framed, pictures } from './swipe-deck.svelte';

  type Props = { id: string };

  let { id }: Props = $props();

  const SIDES = [PictureSide.Before, PictureSide.After];
  const LOADING_LINE = 'getting a picture of the change';

  let chosen = $state<PictureSide | null>(null);

  const entry = $derived(pictures[id]);
  const srcOf = (side: PictureSide): string | null => {
    const pic = entry?.[side];
    if (pic?.state !== Shot.Ready) {
      return null;
    }

    return framed[id]?.[side] ?? `data:image/png;base64,${pic.png}`;
  };
  const ready = $derived(SIDES.filter((side) => srcOf(side) !== null));
  const showing = $derived(chosen && ready.includes(chosen) ? chosen : (ready.includes(PictureSide.After) ? PictureSide.After : (ready[0] ?? null)));
  const loading = $derived(SIDES.some((side) => entry?.[side]?.state === Shot.Loading));
</script>

{#if showing}
  <figure class="pic" data-testid="swipe-picture">
    <img src={srcOf(showing)} alt={showing} />
    {#if ready.length > 1}
      <div class="switch" role="group" aria-label="Before or after">
        {#each SIDES as side (side)}
          <button type="button" class:on={showing === side} onclick={() => (chosen = side)}>{side}</button>
        {/each}
      </div>
    {:else}
      <span class="only">{showing}</span>
    {/if}
  </figure>
{:else if loading}
  <p class="loading" data-testid="swipe-loading">{LOADING_LINE}</p>
{/if}

<style>
  .pic {
    position: relative;
    flex: none;
    margin: 0;
    overflow: hidden;
    border-radius: 14px;
    background: #1f1f1f;
  }

  img {
    display: block;
    width: 100%;
    height: 100%;
    max-height: 260px;
    object-fit: contain;
    object-position: top;
    background: #fff;
  }

  .switch {
    position: absolute;
    top: 8px;
    left: 8px;
    display: flex;
    padding: 3px;
    border-radius: 999px;
    background: rgb(0 0 0 / 0.65);
  }

  .switch button,
  .only {
    padding: 3px 11px;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: #b9b4aa;
    font: inherit;
    font-size: 12px;
    cursor: pointer;
  }

  .switch .on {
    background: #f1efe9;
    color: var(--sh-bg);
  }

  .only {
    position: absolute;
    top: 8px;
    left: 8px;
    background: rgb(0 0 0 / 0.65);
    cursor: default;
  }

  .loading {
    margin: 0;
    color: #8b877f;
    font-size: 13px;
    animation: pulse 1.2s ease-in-out infinite;
  }

  @keyframes pulse {
    50% {
      opacity: 0.45;
    }
  }
</style>
