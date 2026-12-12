<script lang="ts">
  import { animalBook } from './animal-book.svelte';
  import { Idle, SPRITE_GRID, characterOf } from './pixel-animals';

  type Props = { seed: string; size?: number; label?: string; idle?: Idle; index?: number };

  let { seed, size = 22, label = '', idle = Idle.Off, index }: Props = $props();

  const character = $derived(characterOf(seed, index ?? animalBook.indexOf(seed)));
  const radius = $derived(size * 0.22);
  const BOB_PX = 2;
  const animated = $derived(idle === Idle.On);
</script>

<svg class="persona-avatar" class:idle={animated} width={size} height={size} viewBox={`0 0 ${SPRITE_GRID} ${SPRITE_GRID}`} role={label ? 'img' : 'presentation'} aria-label={label || undefined} data-testid="persona-avatar" data-animal={character.animal} style:border-radius="{radius}px" style:background={character.background} style:--bob="{BOB_PX / (size / SPRITE_GRID)}px" shape-rendering="crispEdges">
  <g class="bob">
    <g class="frame base">{#each character.frames.base as pixel (`${pixel.x}:${pixel.y}`)}<rect x={pixel.x} y={pixel.y} width="1" height="1" fill={pixel.fill} />{/each}</g>
    {#if animated}
      <g class="frame blink">{#each character.frames.blink as pixel (`${pixel.x}:${pixel.y}`)}<rect x={pixel.x} y={pixel.y} width="1" height="1" fill={pixel.fill} />{/each}</g>
      <g class="frame flap">{#each character.frames.flap as pixel (`${pixel.x}:${pixel.y}`)}<rect x={pixel.x} y={pixel.y} width="1" height="1" fill={pixel.fill} />{/each}</g>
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
  .flap {
    visibility: hidden;
  }

  .idle .bob {
    animation: bob 1.6s steps(1, end) infinite;
  }

  .idle .base {
    animation: base 3.2s steps(1, end) infinite;
  }

  .idle .blink {
    animation: blink 3.2s steps(1, end) infinite;
  }

  .idle .flap {
    animation: flap 3.2s steps(1, end) infinite;
  }

  @keyframes bob {
    0% {
      transform: translateY(0);
    }
    50% {
      transform: translateY(var(--bob));
    }
  }

  @keyframes base {
    0% {
      visibility: visible;
    }
    18% {
      visibility: hidden;
    }
    26% {
      visibility: visible;
    }
    32% {
      visibility: hidden;
    }
    40% {
      visibility: visible;
    }
    62% {
      visibility: hidden;
    }
    76% {
      visibility: visible;
    }
  }

  @keyframes blink {
    0%,
    100% {
      visibility: hidden;
    }
    18% {
      visibility: visible;
    }
    26% {
      visibility: hidden;
    }
    32% {
      visibility: visible;
    }
    40% {
      visibility: hidden;
    }
  }

  @keyframes flap {
    0%,
    100% {
      visibility: hidden;
    }
    62% {
      visibility: visible;
    }
    76% {
      visibility: hidden;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .idle .bob,
    .idle .base,
    .idle .blink,
    .idle .flap {
      animation: none;
    }

    .idle .base {
      visibility: visible;
    }
  }
</style>
