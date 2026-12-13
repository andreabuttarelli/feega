<script lang="ts">
  const ORANGE = '#ff5100';
  const BLUE = '#2f6bff';
  const CELL = 4;
  const FACES: readonly (readonly string[])[] = [
    ['..BBBB..', '.BBBBBB.', 'BBBBBBBB', 'BOBBBBOB', 'BBBBBBBB', 'BBOOOOBB', '.BBBBBB.', '..BBBB..'],
    ['.OOOOOO.', 'OOOOOOOO', 'OBOOOOBO', 'OOOOOOOO', 'OOOBBOOO', 'OOOOOOOO', '.OOOOOO.', '..OOOO..'],
    ['..OBBO..', '.OOBBOO.', 'OOOOOOOO', 'OBOOOOBO', 'OOOOOOOO', 'OBOOOOBO', '.OBBBBO.', '..OOOO..']
  ];
  const COLORS: Record<string, string> = { O: ORANGE, B: BLUE };

  let { face }: { face: number } = $props();

  const cells = $derived(
    FACES[face % FACES.length].flatMap((row, y) => [...row].flatMap((c, x) => (COLORS[c] ? [{ x, y, fill: COLORS[c] }] : [])))
  );
</script>

<svg viewBox="0 0 {8 * CELL} {8 * CELL}" shape-rendering="crispEdges" aria-hidden="true">
  {#each cells as cell (`${cell.x}-${cell.y}`)}
    <rect x={cell.x * CELL} y={cell.y * CELL} width={CELL} height={CELL} fill={cell.fill} />
  {/each}
</svg>

<style>
  svg {
    width: 72px;
    height: 72px;
  }
</style>
