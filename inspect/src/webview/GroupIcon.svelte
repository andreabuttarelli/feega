<script lang="ts">
  import { rectsOf, type Views } from './pane-layout';

  let { views, size = 14 }: { views: Views; size?: number } = $props();

  const BOX = 14;
  const GAP = 1.5;
</script>

<svg width={size} height={size} viewBox="0 0 {BOX} {BOX}" fill="currentColor" aria-hidden="true" data-testid="group-icon">
  {#each rectsOf(views) as one (one.tab)}<rect x={one.x * BOX + GAP / 2} y={one.y * BOX + GAP / 2} width={one.w * BOX - GAP} height={one.h * BOX - GAP} rx="1.5" />{/each}
</svg>
