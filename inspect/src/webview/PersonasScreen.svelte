<script lang="ts">
  import { DialogSize } from './dialog';
  import Dialog from './Dialog.svelte';
  import PersonasPanel from './PersonasPanel.svelte';
  import { personasShared } from './personas-view.svelte';

  type Props = { view?: typeof personasShared; onask?: (prompt: string) => void };

  let { view = personasShared, onask }: Props = $props();
</script>

{#if view.open}
  <Dialog label="Personas" testid="personas-screen" size={DialogSize.Large} onescape={view.close} onclose={view.close}>
    <PersonasPanel {view} {onask} />
  </Dialog>
{/if}
