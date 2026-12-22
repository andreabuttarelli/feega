<script lang="ts">
  import type { FoundView } from '../agents/agent-import/found';
  import { appsLine, countTitle } from './agent-import-view';

  type Props = { found: FoundView[]; asked: boolean; blocked?: boolean; lift?: number; aside?: number; onadd: (refs: string[]) => void; onignore: (refs: string[]) => void; onlater: () => void };

  let { found, asked, blocked = false, lift = 0, aside = 0, onadd, onignore, onlater }: Props = $props();

  const refs = $derived(found.map((each) => each.ref));
</script>

{#if found.length > 0 && !asked && !blocked}
  <section class="card" data-testid="agent-import-ask" aria-label={countTitle(found.length)} style:--lift="{lift}px" style:--aside="{aside}px">
    <h2>{countTitle(found.length)}</h2>
    <p class="count">1/1</p>
    <p class="question">We found agents from {appsLine(found)}. Import them?</p>
    <p class="later" data-testid="agent-import-ask-hint">Decide later: review them any time from the more button in the rail.</p>
    <div class="cards">
      <button type="button" class="choice" data-testid="agent-import-ask-all" onclick={() => onadd(refs)}>Add all</button>
      <button type="button" class="choice" data-testid="agent-import-ask-ignore" onclick={() => onignore(refs)}>Ignore all</button>
      <button type="button" class="choice" data-testid="agent-import-ask-later" onclick={onlater}>Decide later</button>
    </div>
  </section>
{/if}

<style>
  .card {
    position: fixed;
    right: calc(16px + var(--aside, 0px));
    bottom: calc(16px + var(--lift, 0px));
    z-index: 40;
    box-sizing: border-box;
    width: 340px;
    max-width: calc(100vw - 32px);
    padding: 16px;
    border-radius: var(--ui-radius-lg, 12px);
    background: var(--ui-panel);
    color: var(--ui-text);
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.35);
  }

  h2 {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
  }

  p {
    margin: 4px 0 0;
    font-size: 12px;
    color: var(--ui-text-2);
  }

  .count {
    margin-top: 12px;
    font-size: 11px;
    color: var(--vscode-descriptionForeground, #9a9a9a);
  }

  .question {
    margin-top: 4px;
    color: var(--vscode-descriptionForeground, #9a9a9a);
  }

  .later {
    margin: 4px 0 0;
    color: var(--vscode-descriptionForeground, #9a9a9a);
    font-size: 12px;
  }

  .cards {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    gap: 6px;
    margin-top: 8px;
  }

  .choice {
    display: flex;
    align-items: center;
    min-height: 32px;
    padding: 6px 10px;
    border: 0;
    border-radius: 8px;
    background: var(--ui-input);
    color: inherit;
    font: inherit;
    font-size: 13px;
    text-align: left;
    cursor: pointer;
  }

  .choice:hover {
    background: var(--ui-input-hover);
  }
</style>
