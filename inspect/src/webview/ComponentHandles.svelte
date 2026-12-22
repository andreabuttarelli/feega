<script lang="ts">
  import { GRIPS, type Resize } from './board-drag';
  import { GRIP_AT } from './board-grips';

  type Props = { x: number; y: number; width: number; height: number; ongrab: (grip: Resize, e: PointerEvent) => void; onhug: (grip: Resize) => void };

  let { x, y, width, height, ongrab, onhug }: Props = $props();
</script>

<div class="handles" data-testid="component-handles" style={`left:${x}px;top:${y}px;width:${width}px;height:${height}px`}>
  {#each GRIPS as grip (grip)}
    <span
      class="grip"
      role="slider"
      aria-label={`Resize ${grip}`}
      aria-valuenow={width}
      tabindex="-1"
      data-grip={grip}
      style={`left:${GRIP_AT[grip][0]}%;top:${GRIP_AT[grip][1]}%;cursor:${grip}-resize`}
      onpointerdown={(e) => ongrab(grip, e)}
      ondblclick={(e) => (e.stopPropagation(), onhug(grip))}
    ></span>
  {/each}
</div>

<style>
  .handles {
    position: absolute;
    pointer-events: none;
  }

  .grip {
    position: absolute;
    width: calc(10px / var(--zoom));
    height: calc(10px / var(--zoom));
    border: calc(1.5px / var(--zoom)) solid var(--ui-accent);
    border-radius: calc(2px / var(--zoom));
    background: #fff;
    transform: translate(-50%, -50%);
    pointer-events: auto;
  }
</style>
