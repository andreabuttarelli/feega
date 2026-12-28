<script lang="ts">
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import Hourglass from '@lucide/svelte/icons/hourglass';
  import Lock from '@lucide/svelte/icons/lock';
  import Send from '@lucide/svelte/icons/send';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import { Sign, signOf, type Brief, type CardKind } from '../../../../packages/swipe-model/src';

  type Props = { ask: string; line?: string; brief?: Brief; kind: CardKind; askId?: string; lineId?: string };

  let { ask, line, brief, kind, askId, lineId }: Props = $props();

  const MARK = { [Sign.Undoable]: Undo2, [Sign.Held]: Hourglass, [Sign.Leaves]: Send, [Sign.Permanent]: Lock };
  const WARM: Sign[] = [Sign.Leaves, Sign.Permanent];

  const sign = $derived(signOf(kind));
  const Mark = $derived(MARK[sign]);
  const yes = $derived(brief?.onYes ?? line);
</script>

<div class="words">
  <h3 data-testid={askId}>{brief?.asks ?? ask}</h3>
  {#if yes}
    <p class="yes" data-testid={lineId}><ArrowRight size={14} /><span>{yes}</span></p>
  {/if}
  {#if brief}
    <p class="risk" class:warm={WARM.includes(sign)} data-testid="swipe-risk"><Mark size={14} /><span>{brief.consequences}</span></p>
  {/if}
</div>

<style>
  .words {
    display: grid;
    gap: 8px;
    min-width: 0;
  }

  h3 {
    margin: 0;
    color: #fff;
    font-size: 22px;
    font-weight: 600;
    letter-spacing: -0.035em;
    line-height: 1.18;
    overflow-wrap: anywhere;
  }

  p {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin: 0;
    font-size: 13px;
    line-height: 18px;
  }

  p :global(svg) {
    flex: none;
    margin-top: 2px;
  }

  .yes {
    color: #e6e6e6;
  }

  .risk {
    color: #a6a6a6;
  }

  .warm {
    color: #ff8a3d;
  }
</style>
