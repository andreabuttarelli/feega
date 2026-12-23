<script lang="ts">
  import { GLANCE, Life, REST, nextGlance, type Look } from './glance';
  import { typingIn } from './selection-keys';

  type Props = { size: number; life?: Life };

  let { size, life = Life.Still }: Props = $props();

  let eyes = $state(REST);
  let hidden = $state(typeof document !== 'undefined' && document.hidden);
  let typing = $state(false);
  let dragging = $state(false);
  let calm = $state(typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);

  const running = $derived(life === Life.Alive && !hidden && !typing && !dragging && !calm);

  $effect(() => {
    if (!running) {
      return;
    }

    let timer: ReturnType<typeof setTimeout>;
    let previous: Look | null = null;

    const wait = () => {
      const next = nextGlance(previous, Math.random);
      previous = next.look;
      timer = setTimeout(() => {
        eyes = GLANCE[next.look];
        timer = setTimeout(() => {
          eyes = REST;
          wait();
        }, next.holdMs);
      }, next.pauseMs);
    };

    wait();

    return () => {
      clearTimeout(timer);
      eyes = REST;
    };
  });
</script>

<svelte:document onvisibilitychange={() => (hidden = document.hidden)} onfocusin={(e) => (typing = typingIn(e.target as HTMLElement | null))} onfocusout={() => (typing = false)} />
<svelte:window onpointerdown={() => (dragging = true)} onpointerup={() => (dragging = false)} onpointercancel={() => (dragging = false)} />

<span class="mark" style:--size="{size}px" style:--x="{eyes.x}px" style:--y="{eyes.y}px" style:--squash={eyes.squash} style:--ms="{eyes.ms}ms" aria-hidden="true"></span>

<style>
  .mark {
    position: relative;
    flex: none;
    width: var(--size);
    height: var(--size);
    border-radius: 50%;
    background: var(--phone-feego);
  }

  .mark::before,
  .mark::after {
    content: '';
    position: absolute;
    top: 36%;
    left: 35%;
    width: 12%;
    height: 20%;
    border-radius: 7px;
    background: #fff;
    transform: translate3d(var(--x, 0), var(--y, 0), 0) scaleY(var(--squash, 1));
    transition: transform var(--ms, 300ms) ease-in-out;
  }

  .mark::after {
    left: 57%;
  }

  @media (prefers-reduced-motion: reduce) {
    .mark::before,
    .mark::after {
      transition: none;
    }
  }
</style>
