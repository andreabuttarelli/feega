<script lang="ts">
  import type { Item } from '../../../packages/boards/src/model';

  type Props = { item: Item; editing: boolean; onwrite: (content: string) => void; onleave: () => void };

  let { item }: Props = $props();
</script>

<div class="frame" data-testid="board-frame" data-source={item.source}></div>

<style>
  .frame {
    width: 100%;
    height: 100%;
  }
</style>
