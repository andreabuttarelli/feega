<script lang="ts">
  import { differenceLine, type Difference } from './design-roles';

  type Props = { difference: Difference; onkeep: () => void; onfix: () => void };

  let { difference, onkeep, onfix }: Props = $props();
</script>

<aside class="card" data-testid="role-card" aria-label="A difference to decide">
  <h3>{differenceLine(difference)}</h3>
  <p>{difference.route}</p>
  <div class="row">
    <button type="button" class="keep" data-testid="role-keep" onclick={onkeep}>keep it</button>
    <button type="button" class="fix" data-testid="role-fix" onclick={onfix}>make it one</button>
  </div>
</aside>

<style>
  .card {
    position: absolute;
    z-index: 30;
    bottom: 110px;
    left: calc(var(--cl-left, 0px) + 24px);
    width: calc(var(--cl-chat, 560px) - 48px);
    padding: 20px;
    border-radius: 28px;
    background: #1a1a1a;
    box-shadow: 0 18px 60px rgb(0 0 0 / 0.55);
    color: var(--ui-text);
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
    height: 52px;
    padding: 0 22px;
    border: 0;
    border-radius: 26px;
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }

  .keep {
    background: #262626;
    color: var(--ui-text);
  }

  .fix {
    flex: 1;
    background: #ff5100;
    color: #fff;
  }
</style>
