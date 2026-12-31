<script lang="ts">
  import type { SecretAsk } from '../host/data/needs-secret';

  type Props = { asks: SecretAsk[]; onallow: (key: string) => void };

  let { asks, onallow }: Props = $props();
</script>

{#each asks as ask (ask.key)}
  <div class="ask" data-testid="secret-ask">
    <div class="words">
      <strong>Send {ask.names.join(', ')} to {ask.host}?</strong>
      <span>This view reads its data there and sends {ask.names.length === 1 ? 'this value' : 'these values'} from your .env. Allow it only if you trust {ask.host}.</span>
    </div>
    <button type="button" data-testid="secret-allow" onclick={() => onallow(ask.key)}>Allow</button>
  </div>
{/each}

<style>
  .ask {
    display: flex;
    align-items: center;
    gap: 16px;
    margin-bottom: 14px;
    padding: 14px 16px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-lg, 10px);
    background: var(--ui-input);
  }

  .words {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .words span {
    color: var(--ui-text-2);
  }

  button {
    flex: none;
    height: 28px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-md, 8px);
    background: var(--ui-accent);
    color: var(--ui-on-accent, #fff);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }

  button:hover {
    filter: brightness(1.08);
  }
</style>
