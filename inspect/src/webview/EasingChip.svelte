<script lang="ts">
  import { beside } from './beside';
  import { Popover } from 'bits-ui';
  import { easingLabel } from '@feega/live-edit/motion-easing';
  import EasingEditor from './EasingEditor.svelte';
  import { curvePath } from './motion-curves';

  type Props = { value: string; title: string; testid: string; onpreview: (easing: string) => void; oncommit: (easing: string) => void };

  let { value, title, testid, onpreview, oncommit }: Props = $props();

  const THUMB_W = 28;
  const THUMB_H = 14;
  const THUMB_SAMPLES = 14;
</script>

<Popover.Root>
  <Popover.Trigger class="anim-chip" aria-label={`${title}: ${easingLabel(value)}`} data-testid={testid}>
    <svg width={THUMB_W} height={THUMB_H} viewBox={`0 0 ${THUMB_W} ${THUMB_H}`} aria-hidden="true"><path d={curvePath(value, THUMB_W, THUMB_H - 4, THUMB_SAMPLES)} transform="translate(0 2)" /></svg>
    <span>{easingLabel(value)}</span>
  </Popover.Trigger>
  <Popover.Portal>
    <Popover.Content class="anim-popover" {...beside()} sideOffset={8} collisionPadding={8} data-testid={`${testid}-popover`}>
      <header class="pop-head"><span>{title}</span></header>
      <EasingEditor label={title} {value} {onpreview} {oncommit} />
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>

<style>
  :global(.anim-chip) {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 24px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  :global(.anim-chip) svg path {
    fill: none;
    stroke: #ffb020;
    stroke-width: 1.5;
  }

  :global(.anim-popover) {
    z-index: 30;
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 232px;
    max-height: 80vh;
    padding: 12px;
    overflow: auto;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 12px 32px rgb(0 0 0 / 0.28);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  :global(.anim-popover) .pop-head {
    font-size: var(--ui-text-xs);
    font-weight: 600;
  }
</style>
