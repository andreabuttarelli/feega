<script lang="ts"></script>

<div class="ended" role="alertdialog" aria-labelledby="ended-title" data-testid="session-ended">
  <div class="card">
    <h2 id="ended-title">This session ended</h2>
    <a class="open" href="/" target="_top" data-testid="session-ended-link">See what was shared</a>
  </div>
</div>

<style>
  .ended {
    position: fixed;
    inset: 0;
    z-index: 1000;
    display: grid;
    place-items: center;
    background: color-mix(in srgb, var(--ui-panel) 82%, transparent);
  }

  .card {
    display: grid;
    gap: var(--ui-space-4);
    justify-items: center;
    padding: var(--ui-space-4);
    background: var(--ui-panel);
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-md);
    color: var(--ui-text);
  }

  h2 {
    margin: 0;
    font-size: var(--ui-text-sm);
    font-weight: 600;
  }

  .open {
    padding: var(--ui-space-2) var(--ui-space-4);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    border-radius: var(--ui-radius-sm);
    font-size: var(--ui-text-xs);
    text-decoration: none;
  }
</style>
