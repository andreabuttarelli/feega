<script lang="ts">
  import type { Snippet } from 'svelte';
  import Plus from '@lucide/svelte/icons/plus';
  import { PillDraw } from './composer-end';
  import FeegoMark from './FeegoMark.svelte';
  import { Life } from './glance';

  const HOLD_MS = 350;
  const MARK_PX = 44;
  const PLUS_PX = 16;

  type Props = { open: boolean; label: string; draws?: PillDraw; life?: Life; onpress: () => void; onhold?: () => void; onrelease?: () => void; voice?: { press: (y: number) => void; move: (y: number) => void; release: () => void; tap: () => void }; children?: Snippet };

  let { open, label, draws = PillDraw.Mark, life = Life.Alive, onpress, onhold, onrelease, voice, children }: Props = $props();

  let timer: ReturnType<typeof setTimeout> | undefined;
  let held = false;

  function down(e: PointerEvent) {
    voice?.press(e.clientY);
    held = false;
    if (!onhold) {
      return;
    }
    timer = setTimeout(() => {
      held = true;
      onhold();
    }, HOLD_MS);
  }

  function up() {
    voice?.release();
    clearTimeout(timer);
    held && onrelease?.();
  }

  function click() {
    if (voice) {
      voice.tap();
      return;
    }
    if (!held) {
      onpress();
    }
    held = false;
  }
</script>

<button type="button" class="face" class:open class:plus={draws === PillDraw.Plus} aria-label={label} aria-expanded={open} data-testid="ai-more" onpointerdown={down} onpointermove={(e) => voice?.move(e.clientY)} onpointerup={up} onpointercancel={up} onclick={click}>{#if draws === PillDraw.Plus}<Plus size={PLUS_PX} />{:else}<FeegoMark size={MARK_PX} {life} />{/if}{@render children?.()}</button>
