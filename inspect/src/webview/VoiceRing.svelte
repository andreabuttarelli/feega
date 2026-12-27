<script lang="ts">
  type Props = { level: number; active: boolean; intro?: boolean; oncontinue?: () => void };

  let { level, active, intro = false, oncontinue }: Props = $props();

  const INTRO_LINE = 'Feega listens on this computer to hear you. Nothing is recorded or sent anywhere.';
  const RING_GROWTH = 0.5;
</script>

{#if active}
  <span class="ring" style:--level={Math.min(1, Math.max(0, level))} style:--growth={RING_GROWTH} aria-hidden="true" data-testid="voice-ring"></span>
{/if}

{#if intro}
  <section class="intro" role="dialog" aria-label="Talking to Feega" data-testid="voice-intro">
    <p>{INTRO_LINE}</p>
    <button type="button" onclick={oncontinue} data-testid="voice-intro-continue">Continue</button>
  </section>
{/if}

<style>
  .ring {
    position: absolute;
    inset: -4px;
    border-radius: var(--ui-radius-full);
    border: 2px solid var(--ui-accent);
    transform: scale(calc(1 + var(--level) * var(--growth)));
    opacity: calc(0.35 + var(--level) * 0.65);
    transition:
      transform 90ms linear,
      opacity 90ms linear;
    pointer-events: none;
  }

  .intro {
    position: absolute;
    left: 0;
    bottom: calc(100% + 8px);
    z-index: 40;
    box-sizing: border-box;
    width: 280px;
    padding: 12px;
    border-radius: var(--ui-radius-lg, 12px);
    background: var(--ui-panel);
    color: var(--ui-text);
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.35);
    font-size: var(--ui-text-sm);
  }

  p {
    margin: 0 0 10px;
  }

  button {
    height: var(--ui-hit);
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-md);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font: inherit;
    cursor: pointer;
  }

  @media (prefers-reduced-motion: reduce) {
    .ring {
      transition: none;
    }
  }
</style>
