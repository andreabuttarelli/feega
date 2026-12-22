<script lang="ts"></script>

<span class="working-dot" data-testid="working-dot" role="img" aria-label="Working"></span>

<style>
  .working-dot {
    display: inline-block;
    flex: none;
    width: var(--working-dot-size, 7px);
    height: var(--working-dot-size, 7px);
    border-radius: var(--ui-radius-full, 50%);
    background: var(--ui-success, #30d158);
    animation: blink 1.2s ease-in-out infinite;
  }

  @keyframes blink {
    50% {
      opacity: 0.3;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .working-dot {
      animation: none;
    }
  }
</style>
