<script lang="ts">
  import { dock } from './swarm-dock.svelte';
  import PersonasPanel from './PersonasPanel.svelte';
  import { personasShared } from './personas-view.svelte';

  type Props = { view?: typeof personasShared; onask?: (prompt: string) => void };

  let { view = personasShared, onask }: Props = $props();
</script>

<section class="personas" data-testid="personas-screen">
  <PersonasPanel {view} {onask} onstart={() => dock.open()} />
</section>

<style>
  .personas {
    height: 100%;
    min-height: 0;
  }
</style>
