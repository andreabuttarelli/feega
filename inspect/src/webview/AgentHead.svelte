<script lang="ts">
  import { ToHost, type HostMessage } from '../messages';
  import type { FeegoLook } from '../../../packages/faces/src';
  import { LIFT_PX } from './chat-drop';
  import { faceSeed } from './chat-panels';
  import { feegoFace } from './feego-face.svelte';
  import FeegoFaceMenu from './FeegoFaceMenu.svelte';
  import FeegoMark from './FeegoMark.svelte';
  import { FaceMenuPlace } from './face-menu-place';
  import { lookBook } from './look-book.svelte';
  import { openRoutines } from './routines-port';

  type Props = { chat: string | null; name: string; nameId: string; tohost: (message: HostMessage) => void };

  let { chat, name, nameId, tohost }: Props = $props();

  const MARK_PX = 20;

  const seed = $derived(chat ? faceSeed(chat) : undefined);
  const look = $derived(seed ? lookBook.lookOf(seed) : feegoFace.look);
  let from: { x: number; y: number } | null = null;

  function choose(next: FeegoLook) {
    chat === null && feegoFace.hear(next);
    tohost({ kind: ToHost.FeegoFaceSet, look: next, ...(chat && { chat }) });
  }

  function press(event: PointerEvent) {
    from = { x: event.clientX, y: event.clientY };
  }

  function release(event: MouseEvent) {
    const dragged = event.detail > 0 && from !== null && Math.hypot(event.clientX - from.x, event.clientY - from.y) >= LIFT_PX;
    from = null;
    dragged && event.stopPropagation();
  }
</script>

<span class="agent" role="presentation" onpointerdowncapture={press} onclickcapture={release}>
  <FeegoFaceMenu {look} onchoose={choose} onroutines={openRoutines} place={FaceMenuPlace.Below} label="{name}, avatar and routines">
    <FeegoMark size={MARK_PX} {seed} /><span class="name" data-testid={nameId}>{name}</span>
  </FeegoFaceMenu>
</span>

<style>
  .agent {
    display: flex;
    justify-content: center;
    min-width: 0;
  }

  .agent :global(.feego-face-trigger) {
    display: flex;
    flex: 0 1 auto;
    max-width: 100%;
    align-items: center;
    gap: 6px;
    min-width: 0;
    height: var(--sh-h28);
    padding: 0 8px;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--sh-t15);
    font-weight: 500;
  }

  .agent :global(.feego-face-trigger:hover),
  .agent :global(.feego-face-trigger[data-state='open']) {
    background: var(--ui-hover);
    color: var(--ui-text);
  }

  .agent :global(.feego-face-trigger:focus:not(:focus-visible)) {
    outline: none;
  }

  .name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
