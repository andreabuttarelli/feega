<script lang="ts">
  import PixelAvatar from '@feega/cms-ui/PixelAvatar.svelte';

  type Props = { seed: string; size?: number; label?: string };

  let { seed, size = 22, label = '' }: Props = $props();
</script>

<PixelAvatar {seed} {size} {label} />
