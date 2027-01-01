<svelte:options css="injected" />

<script lang="ts">
  import { paintValue } from './css-value';
  import AgentAvatar from './AgentAvatar.svelte';
  import { Badge } from './agent-badge';
  import { IDLE_MS, spots } from './agent-spots.svelte';
  import type { AgentCursorView } from './agent-place';
  import { MarkOrder, inPage, type DrawingPage } from './in-page';

  type Props = { cursors: AgentCursorView[]; clock: number; zoomed?: boolean; page?: DrawingPage | null };

  const SCALE = 0.85;

  let { cursors, clock, zoomed = false, page = null }: Props = $props();

  let away = $state<Record<string, boolean>>({});

  function watched(node: HTMLElement, id: string) {
    if (typeof IntersectionObserver !== 'function') {
      return;
    }
    const observer = new IntersectionObserver(([entry]) => (away[id] = !entry.isIntersecting));
    observer.observe(node);

    return { destroy: () => observer.disconnect() };
  }

  const markOf = ({ id, on, color }: AgentCursorView) => ({ page: on ? page : null, id: `agent:${id}`, at: { selector: on?.selector ?? '' }, place: `left:50%;top:calc(50% + ${on?.lane ?? 0}px);transform:scale(${scale});--tone:${paintValue(color)}`, order: MarkOrder.Agent, glide: true });

  const EDGE_PX = 8;
  const SETTLE_MS = 950;

  const inside = (tag: HTMLElement, _point: unknown) => {
    let timer: ReturnType<typeof setTimeout>;
    const fit = () => {
      tag.classList.remove('flip');
      tag.classList.toggle('flip', tag.getBoundingClientRect().right > window.innerWidth - EDGE_PX);
    };
    const settle = () => {
      fit();
      clearTimeout(timer);
      timer = setTimeout(fit, SETTLE_MS);
    };
    settle();

    return { update: settle, destroy: () => clearTimeout(timer) };
  };

  const scale = $derived(zoomed ? `calc(${SCALE} / var(--zoom))` : `${SCALE}`);
</script>

<div class="agents" data-testid="agent-cursors">
  {#each cursors as cursor (cursor.id)}
    <div class="cursor" class:idle={clock - cursor.at > IDLE_MS && !spots.busy(cursor.id)} style={`transform:translate(${cursor.point.x}px,${cursor.point.y}px) scale(${scale});--tone:${paintValue(cursor.color)}`} data-testid="agent-cursor" data-agent={cursor.id} use:watched={cursor.id} use:inPage={markOf(cursor)}>
      <svg class="arrow" width="22" height="26" viewBox="0 0 22 26" aria-hidden="true"><path d="M2 2 L2 21 L7.2 16.4 L10.6 24 L14.2 22.4 L10.8 14.9 L17.6 14.6 Z" fill={cursor.color} stroke="#fff" stroke-width="1.6" stroke-linejoin="round" /></svg>
      <span class="tag" data-testid="agent-cursor-tag" use:inside={cursor.point}><AgentAvatar seed={cursor.seed} provider={cursor.provider} label={cursor.provider} size={20} badge={Badge.Hidden} busy={!away[cursor.id]} />{cursor.name}{#if cursor.label}<span class="doing">{cursor.label}</span>{/if}</span>
    </div>
  {/each}
</div>

<style>
  .agents {
    position: absolute;
    top: 0;
    left: 0;
    width: 0;
    height: 0;
    overflow: visible;
    pointer-events: none;
    z-index: 31;
  }

  .cursor {
    position: absolute;
    top: 0;
    left: 0;
    transform-origin: 0 0;
    transition:
      transform 900ms cubic-bezier(0.16, 1, 0.3, 1),
      opacity 800ms ease-out;
  }

  .cursor.idle {
    opacity: 0;
  }

  @media (prefers-reduced-motion: reduce) {
    .cursor {
      transition: none;
    }
  }

  .arrow {
    display: block;
    filter: drop-shadow(0 2px 4px #0006);
  }

  .tag {
    position: absolute;
    top: 22px;
    left: 14px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 10px 3px 3px;
    border-radius: 999px;
    background: var(--tone);
    color: #fff;
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
    box-shadow: 0 4px 14px #0005;
  }

  .tag:global(.flip) {
    right: -2px;
    left: auto;
  }

  .doing {
    font-weight: 500;
    opacity: 0.85;
  }
</style>
