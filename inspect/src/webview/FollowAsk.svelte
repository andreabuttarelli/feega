<script lang="ts">
  type Props = { onfollow: () => void; onalone: () => void };

  let { onfollow, onalone }: Props = $props();
</script>

<section class="ask" data-testid="follow-ask" aria-label="Follow the agent">
  <p>Do you want to follow me while I work? The view moves with me.</p>
  <div class="choices">
    <button type="button" data-testid="follow-alone" onclick={onalone}>I'll carry on myself</button>
    <button type="button" class="allow" data-testid="follow-yes" onclick={onfollow}>Follow</button>
  </div>
</section>

<style>
  .ask {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 12px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
  }

  p {
    margin: 0;
  }

  .choices {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    justify-content: flex-end;
  }

  button {
    height: var(--ui-hit);
    padding: 0 12px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  button:hover {
    background: var(--ui-input-hover);
  }

  .allow,
  .allow:hover {
    border-color: transparent;
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }
</style>
