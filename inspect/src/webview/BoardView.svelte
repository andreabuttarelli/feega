<script lang="ts">
  import type { Item } from '../../../packages/boards/src/model';

  type Props = { item: Item; editing: boolean; onwrite: (content: string) => void; onleave: () => void };

  let { item }: Props = $props();
</script>

<div class="view" data-testid="board-view" data-source={item.source}></div>

<style>
  .view {
    width: 100%;
    height: 100%;
  }
</style>
