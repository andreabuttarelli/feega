<script lang="ts">
  type Shot = { src: string; alt: string; width: number; height: number };

  let { back, front }: { back: Shot; front: Shot } = $props();
</script>

<div class="layers">
  <img class="back" {...back} loading="lazy" decoding="async" />
  <img class="front" {...front} loading="lazy" decoding="async" />
</div>

<style>
  .layers {
    position: relative;
    width: 100%;
    max-width: 1100px;
    padding-bottom: 12%;
  }

  img {
    display: block;
    height: auto;
    border-radius: 12px;
    box-shadow: 0 30px 80px rgba(0, 0, 0, 0.45);
    border: 1px solid rgba(255, 255, 255, 0.12);
  }

  .back {
    width: 88%;
  }

  .front {
    position: absolute;
    right: 0;
    bottom: 0;
    width: 46%;
    animation: drift 9s ease-in-out infinite;
  }

  @keyframes drift {
    50% {
      transform: translateY(-12px);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .front {
      animation: none;
    }
  }
</style>
