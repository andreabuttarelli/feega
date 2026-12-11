<script lang="ts">
  type Props = { src: string; resolve: (src: string) => Promise<string | null> };

  let { src, resolve }: Props = $props();

  let url = $state<string | null>(null);

  $effect(() => {
    const wanted = src;
    url = null;
    void resolve(wanted).then((found) => wanted === src && (url = found));
  });
</script>

{#if url}<img src={url} alt="" />{/if}

<style>
  img {
    width: 40px;
    height: 40px;
    object-fit: cover;
    border-radius: var(--ui-radius-sm);
  }
</style>
