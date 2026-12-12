<script lang="ts">
  import { Idle, SPRITE_GRID, characterOf } from './pixel-animals';

  type Props = { seed: string; size?: number; label?: string; idle?: Idle };

  let { seed, size = 22, label = '', idle = Idle.Off }: Props = $props();

  const character = $derived(characterOf(seed));
  const radius = $derived(size * 0.22);
  const animated = $derived(idle === Idle.On);
</script>

<svg class="persona-avatar" class:idle={animated} width={size} height={size} viewBox={`0 0 ${SPRITE_GRID} ${SPRITE_GRID}`} role={label ? 'img' : 'presentation'} aria-label={label || undefined} data-testid="persona-avatar" data-animal={character.animal} style:border-radius="{radius}px" style:background={character.background} shape-rendering="crispEdges">
  <g class="bob">
    <g class="frame base">{#each character.frames.base as pixel (`${pixel.x}:${pixel.y}`)}<rect x={pixel.x} y={pixel.y} width="1" height="1" fill={pixel.fill} />{/each}</g>
    {#if animated}
      <g class="frame blink">{#each character.frames.blink as pixel (`${pixel.x}:${pixel.y}`)}<rect x={pixel.x} y={pixel.y} width="1" height="1" fill={pixel.fill} />{/each}</g>
      <g class="frame twitch">{#each character.frames.twitch as pixel (`${pixel.x}:${pixel.y}`)}<rect x={pixel.x} y={pixel.y} width="1" height="1" fill={pixel.fill} />{/each}</g>
    {/if}
  </g>
</svg>

<style>
  .persona-avatar {
    flex: none;
    display: block;
    overflow: hidden;
  }

  .blink,
  .twitch {
    visibility: hidden;
  }

  .idle .bob {
    animation: bob 2.4s steps(1, end) infinite;
  }

  .idle .base {
    animation: base 4.8s steps(1, end) infinite;
  }

  .idle .blink {
    animation: blink 4.8s steps(1, end) infinite;
  }

  .idle .twitch {
    animation: twitch 4.8s steps(1, end) infinite;
  }

  @keyframes bob {
    0% {
      transform: translateY(0);
    }
    50% {
      transform: translateY(0.25px);
    }
  }

  @keyframes base {
    0% {
      visibility: visible;
    }
    38% {
      visibility: hidden;
    }
    42% {
      visibility: visible;
    }
    70% {
      visibility: hidden;
    }
    78% {
      visibility: visible;
    }
  }

  @keyframes blink {
    0%,
    100% {
      visibility: hidden;
    }
    38% {
      visibility: visible;
    }
    42% {
      visibility: hidden;
    }
  }

  @keyframes twitch {
    0%,
    100% {
      visibility: hidden;
    }
    70% {
      visibility: visible;
    }
    78% {
      visibility: hidden;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .idle .bob,
    .idle .base,
    .idle .blink,
    .idle .twitch {
      animation: none;
    }
  }
</style>
