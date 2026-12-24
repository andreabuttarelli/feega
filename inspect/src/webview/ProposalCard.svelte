<script lang="ts">
  import type { Proposal } from './view-proposals';

  type Props = { proposal: Proposal; onkeep: () => void; ondecline: () => void };

  let { proposal, onkeep, ondecline }: Props = $props();
</script>

<aside class="card" data-testid="proposal-card" aria-label="A view for you">
  <div class="body">
    <h3>pin {proposal.label}?</h3>
    <p>{proposal.line}</p>
    <div class="row">
      <button type="button" class="no" data-testid="proposal-no" onclick={ondecline}>no</button>
      <button type="button" class="yes" data-testid="proposal-yes" onclick={onkeep}>pin it as a tab</button>
    </div>
  </div>
</aside>

<style>
  .card {
    position: absolute;
    z-index: 30;
    bottom: 110px;
    left: calc(var(--cl-left, 0px) + 24px);
    display: flex;
    gap: 16px;
    align-items: center;
    width: calc(var(--cl-chat, 560px) - 48px);
    padding: 20px;
    border-radius: 28px;
    background: #1a1a1a;
    box-shadow: 0 18px 60px rgb(0 0 0 / 0.55);
    color: var(--ui-text);
  }

  .body {
    flex: 1;
    min-width: 0;
  }

  h3 {
    margin: 0;
    font-size: 27px;
    font-weight: 500;
    letter-spacing: -0.045em;
    line-height: 1.05;
  }

  p {
    margin: 8px 0 14px;
    color: var(--ui-text-3);
  }

  .row {
    display: flex;
    gap: 10px;
  }

  button {
    height: 48px;
    padding: 0 20px;
    border: 0;
    border-radius: 24px;
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }

  .no {
    background: #262626;
    color: var(--ui-text);
  }

  .yes {
    flex: 1;
    background: #ff5100;
    color: #fff;
  }
</style>
