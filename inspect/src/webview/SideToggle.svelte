<script lang="ts">
  import PanelLeft from '@lucide/svelte/icons/panel-left';
  import PanelRight from '@lucide/svelte/icons/panel-right';
  import { Side } from './side-toggle';

  type Props = { side: Side; on: boolean; title: string; testid: string; label?: string; disabled?: boolean; onclick: () => void };

  let { side, on, title, testid, label, disabled = false, onclick }: Props = $props();
</script>

<button type="button" class="icon side-toggle" class:on {disabled} {title} aria-label={label} data-testid={testid} {onclick}>
  {#if side === Side.Left}<PanelLeft size={15} />{:else}<PanelRight size={15} />{/if}
</button>
