<script lang="ts">
  import type { Item } from '../../../packages/boards/src/model';

  type Props = { item: Item; editing: boolean; onwrite: (content: string) => void; onleave: () => void };

  let { item }: Props = $props();
</script>

<div class="component" data-testid="board-component" data-source={item.source}></div>

<style>
  .component {
    width: 100%;
    height: 100%;
  }
</style>
