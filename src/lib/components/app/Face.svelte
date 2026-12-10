<script lang="ts">
  type Props = { name: string; url: string | null };

  let { name, url }: Props = $props();

  const initial = $derived(name.trim()[0] ?? '?');
</script>

<span class="face" data-testid="face">
  {#if url}
    <img src={url} alt="" referrerpolicy="no-referrer" />
  {:else}
    {initial}
  {/if}
</span>

<style>
  .face {
    display: grid;
    flex: none;
    place-items: center;
    overflow: hidden;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: var(--sx-accent, var(--ui-input));
    color: #000;
    font-size: 12px;
    font-weight: 600;
    text-transform: uppercase;
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
</style>
