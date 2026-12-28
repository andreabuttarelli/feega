<script lang="ts">
  import { PictureSide } from '../../host/proposals/pictures';
  import { Shot, framed, pictures } from './swipe-deck.svelte';
  import StagePicture from './StagePicture.svelte';

  let { id, held = false }: { id: string; held?: boolean } = $props();

  const SIDES = [PictureSide.Before, PictureSide.After];
  const LOADING_LINE = 'getting a picture of the change';

  const entry = $derived(pictures[id]);
  const srcOf = (side: PictureSide): string | null => {
    const pic = entry?.[side];
    if (pic?.state !== Shot.Ready) {
      return null;
    }

    return framed[id]?.[side] ?? `data:image/png;base64,${pic.png}`;
  };
  const before = $derived(srcOf(PictureSide.Before));
  const after = $derived(srcOf(PictureSide.After));
  const loading = $derived(SIDES.some((side) => entry?.[side]?.state === Shot.Loading));
  const only = $derived(before && after ? null : after ? 'New' : before ? 'Now' : null);
</script>

{#snippet older()}<img src={before} alt="Now" draggable="false" />{/snippet}
{#snippet newer()}<img src={after ?? before} alt={after ? 'New' : 'Now'} draggable="false" />{/snippet}

{#if before || after}
  <figure data-testid="swipe-picture">
    <StagePicture now={before && after ? older : null} next={newer} {held} resetKey={id} />
    {#if only}<figcaption>{only}</figcaption>{/if}
  </figure>
{:else if loading}
  <p data-testid="swipe-loading">{LOADING_LINE}</p>
{/if}

<style>
  figure {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 6px;
    min-height: 240px;
    margin: 0;
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  figcaption {
    color: #a6a6a6;
    font-size: 13px;
    font-weight: 600;
    text-align: center;
  }

  p {
    margin: 0;
    color: #cccccc;
    font-size: 13px;
    animation: pulse 1.2s ease-in-out infinite;
  }

  @keyframes pulse {
    50% {
      opacity: 0.45;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    p {
      animation: none;
    }
  }
</style>
