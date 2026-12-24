<script lang="ts">
  import { Shot, type Picture } from './swipe-deck.svelte';

  type Props = { picture: Picture | undefined; label: string };

  let { picture, label }: Props = $props();
</script>

<figure class="shot" data-testid="swipe-shot">
  {#if picture?.state === Shot.Ready}
    <img src={`data:image/png;base64,${picture.png}`} alt={label} />
  {:else if picture?.state === Shot.Missing}
    <p>picture not available</p>
  {:else}
    <p class="load">loading picture</p>
  {/if}
  <figcaption>{label}</figcaption>
</figure>

<style>
  .shot {
    position: relative;
    display: grid;
    flex: 1;
    min-width: 0;
    height: 150px;
    margin: 0;
    overflow: hidden;
    border-radius: 12px;
    background: #1f1f1f;
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top;
  }

  p {
    align-self: center;
    margin: 0;
    color: #8b877f;
    font-size: 12px;
    text-align: center;
  }

  .load {
    animation: pulse 1.2s ease-in-out infinite;
  }

  figcaption {
    position: absolute;
    top: 8px;
    left: 8px;
    padding: 2px 9px;
    border-radius: 999px;
    background: rgb(0 0 0 / 0.6);
    color: #f1efe9;
    font-size: 11px;
  }

  @keyframes pulse {
    50% {
      opacity: 0.4;
    }
  }
</style>
