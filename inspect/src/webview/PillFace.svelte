<script lang="ts">
  import type { Snippet } from 'svelte';
  import FeegoMark from './FeegoMark.svelte';
  import { Life } from './glance';

  const HOLD_MS = 350;
  const MARK_PX = 44;

  type Props = { open: boolean; label: string; life?: Life; onpress: () => void; onhold?: () => void; onrelease?: () => void; children?: Snippet };

  let { open, label, life = Life.Alive, onpress, onhold, onrelease, children }: Props = $props();

  let timer: ReturnType<typeof setTimeout> | undefined;
  let held = false;

  function down() {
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
    clearTimeout(timer);
    held && onrelease?.();
  }

  function click() {
    if (!held) {
      onpress();
    }
    held = false;
  }
</script>

<button type="button" class="face" class:open aria-label={label} aria-expanded={open} data-testid="ai-more" onpointerdown={down} onpointerup={up} onpointercancel={up} onclick={click}><FeegoMark size={MARK_PX} {life} />{@render children?.()}</button>
