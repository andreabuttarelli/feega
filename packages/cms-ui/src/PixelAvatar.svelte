<script lang="ts">
  import { AVATAR_GRID, AVATAR_PAD, avatarOf } from './pixel-avatar';

  type Props = { seed: string; size?: number; label?: string };

  let { seed, size = 28, label = '' }: Props = $props();

  const avatar = $derived(avatarOf(seed));
  const radius = $derived(size * 0.28);
</script>

<svg class="pixel-avatar" width={size} height={size} viewBox={`${-AVATAR_PAD} ${-AVATAR_PAD} ${AVATAR_GRID + 2 * AVATAR_PAD} ${AVATAR_GRID + 2 * AVATAR_PAD}`} role={label ? 'img' : 'presentation'} aria-label={label || undefined} data-testid="pixel-avatar" style:border-radius="{radius}px" style:background={avatar.background} shape-rendering="crispEdges">
  {#each avatar.cells as row, y (y)}
    {#each row as on, x (x)}
      {#if on}<rect {x} {y} width="1" height="1" fill={avatar.color} />{/if}
    {/each}
  {/each}
</svg>

<style>
  .pixel-avatar {
    flex: none;
    display: block;
    overflow: hidden;
  }
</style>
