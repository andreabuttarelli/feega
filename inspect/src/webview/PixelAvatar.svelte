<script lang="ts">
  import { AVATAR_SIZE, avatarOf } from './pixel-avatar';

  type Props = { seed: string; size?: number; label?: string };

  let { seed, size = 22, label = '' }: Props = $props();

  const cells = $derived(avatarOf(seed));
</script>

<svg class="pixel-avatar" data-testid="pixel-avatar" data-seed={seed} width={size} height={size} viewBox={`0 0 ${AVATAR_SIZE} ${AVATAR_SIZE}`} shape-rendering="crispEdges" style="shape-rendering: crispEdges" role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : 'true'}>
  {#each cells as cell (`${cell.x}:${cell.y}`)}<rect x={cell.x} y={cell.y} width="1" height="1" fill={cell.color} />{/each}
</svg>

<style>
  .pixel-avatar {
    display: block;
    flex: none;
    border-radius: 3px;
  }
</style>
