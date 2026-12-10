<script lang="ts">
  let { name, image }: { name: string; image?: string } = $props();

  const initial = $derived(name.trim()[0]?.toUpperCase() ?? '?');
</script>

<span class="face" aria-hidden="true">
  {#if image}<img src={image} alt="" referrerpolicy="no-referrer" />{:else}{initial}{/if}
</span>

<style>
  .face {
    display: grid;
    flex: none;
    place-items: center;
    overflow: hidden;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: var(--ui-input);
    color: var(--ui-text);
    font-size: 10px;
    font-weight: 600;
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
</style>
