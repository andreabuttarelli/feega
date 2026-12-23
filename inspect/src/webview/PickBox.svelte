<svelte:options css="injected" />

<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Rect } from '../messages';
  import { MarkOrder, ON_ELEMENT, PickLook, inPage, type DrawingPage, type MarkTarget } from './in-page';

  type Props = { look: PickLook; box: Rect; page: DrawingPage | null; id: string; at: MarkTarget; place?: string; testid?: string; children?: Snippet };

  let { look, box, page, id, at, place = ON_ELEMENT, testid, children }: Props = $props();
</script>

<div class={`pick ${look}`} data-testid={testid} style={`left:${box.x}px;top:${box.y}px;width:${box.width}px;height:${box.height}px`} use:inPage={{ page, id, at, place, order: MarkOrder.Pick, fill: page?.framed === true && place === ON_ELEMENT }}>{@render children?.()}</div>

<style>
  .pick {
    position: absolute;
    outline: calc(2px / var(--zoom)) solid var(--ui-accent);
    pointer-events: none;
  }

  .pick.drop {
    min-width: calc(2px / var(--zoom));
    min-height: calc(2px / var(--zoom));
    outline: none;
    background: var(--ui-accent);
  }

  .pick.drop.box {
    background: color-mix(in srgb, var(--ui-accent) 12%, transparent);
    outline: calc(2px / var(--zoom)) solid var(--ui-accent);
    outline-offset: calc(-2px / var(--zoom));
  }

  .pick.aimed {
    outline-width: calc(1px / var(--zoom));
  }
</style>
