<script lang="ts">
  let { line = null }: { line?: string | null } = $props();
</script>

<div class="wait" data-testid="stage-wait">
  {#if line !== null}
    <div class="cards" aria-hidden="true"><i class="desktop"></i><i class="phone"></i></div>
    <p role="status" data-testid="stage-wait-line">{line}</p>
  {/if}
</div>

<style>
  .wait {
    position: absolute;
    inset: 0;
    z-index: 21;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--sh-pad-l);
    background-color: var(--canvas-bg, var(--ui-canvas-bg));
    background-image: radial-gradient(circle, var(--canvas-dot, color-mix(in srgb, var(--ui-text) 14%, transparent)) 1px, transparent 1px);
    background-size: 24px 24px;
  }

  .cards {
    display: flex;
    align-items: flex-start;
    gap: 24px;
    width: 72%;
  }

  i {
    border-radius: 8px;
    background: linear-gradient(100deg, var(--sh-card) 40%, var(--sh-hover) 50%, var(--sh-card) 60%) 0 0 / 300% 100%;
    animation: calm 2.4s linear infinite;
  }

  .desktop {
    flex: 3.2;
    aspect-ratio: 1.6;
  }

  .phone {
    flex: 0.9;
    aspect-ratio: 0.46;
  }

  p {
    margin: 0;
    color: var(--ui-text-3);
    font-size: var(--sh-t13);
  }

  @keyframes calm {
    from {
      background-position: 100% 0;
    }
    to {
      background-position: 0 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    i {
      animation: none;
    }
  }
</style>
