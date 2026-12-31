<script lang="ts">
  import type { LoadedFlow } from '../host/flow-record';
  import { pathOf } from './phone-flow';
  import { pageNameOf } from './phone';

  type Props = { flow: LoadedFlow | null; onopen: (route: string) => void; onask: () => void };

  let { flow, onopen, onask }: Props = $props();

  const steps = $derived(flow ? pathOf(flow) : []);
</script>

<section class="flow" aria-label="Flow" data-testid="phone-flow">
  {#if flow}
    <h1 data-testid="phone-flow-name">{flow.flow.name}</h1>
    <ol>
      {#each steps as step, at (at)}
        <li>
          <span class="rail" aria-hidden="true"><span class="dot">{step.number ?? ''}</span></span>
          <button type="button" class="step" data-testid="phone-flow-step" onclick={() => onopen(step.route)}>
            {#if step.image}<img src={step.image} alt="" loading="lazy" decoding="async" draggable="false" />{/if}
            <span class="label">{step.label}</span>
            <span class="route">{pageNameOf(step.route)}</span>
          </button>
        </li>
      {/each}
    </ol>
  {:else}
    <div class="empty" data-testid="phone-flow-empty">
      <h1>no flows yet</h1>
      <p>A flow is a path through your app, one step after another.</p>
      <button type="button" class="ask" onclick={onask}>ask your agent to record one</button>
    </div>
  {/if}
</section>

<style>
  .flow {
    position: fixed;
    inset: calc(52px + env(safe-area-inset-top)) 0 0;
    z-index: 15;
    box-sizing: border-box;
    overflow-y: auto;
    padding: 20px 20px calc(132px + env(safe-area-inset-bottom));
    background: var(--ui-bg);
    color: var(--ui-text);
    font-size: 16px;
    overscroll-behavior: contain;
  }

  h1 {
    margin: 0 0 20px;
    font-size: 30px;
    font-weight: 500;
    letter-spacing: -0.045em;
    line-height: 1;
  }

  ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    position: relative;
    display: grid;
    grid-template-columns: 32px 1fr;
    gap: 12px;
  }

  .rail {
    position: relative;
    display: flex;
    justify-content: center;
  }

  .rail::after {
    position: absolute;
    top: 32px;
    bottom: 0;
    width: 2px;
    background: var(--ui-line-strong);
    content: '';
  }

  li:last-child .rail::after {
    display: none;
  }

  .dot {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: 14px;
    font-weight: 500;
  }

  li:first-child .dot {
    width: 14px;
    height: 14px;
    margin-top: 9px;
    background: var(--phone-pick);
  }

  .step {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-height: 44px;
    margin-bottom: 14px;
    padding: 12px;
    border: 1px solid var(--ui-divider);
    border-radius: 18px;
    background: var(--ui-input);
    color: inherit;
    font: inherit;
    text-align: left;
  }

  img {
    display: block;
    width: 100%;
    max-height: 180px;
    margin-bottom: 8px;
    border-radius: 12px;
    object-fit: cover;
    object-position: top;
  }

  .label {
    font-weight: 500;
    overflow-wrap: anywhere;
  }

  .route {
    color: var(--ui-text-2);
    font-size: 14px;
  }

  .empty p {
    margin: 0 0 20px;
    color: var(--ui-text-2);
  }

  .ask {
    min-height: 44px;
    padding: 0 20px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--phone-feego);
    color: #fff;
    font: inherit;
    font-weight: 500;
  }
</style>
