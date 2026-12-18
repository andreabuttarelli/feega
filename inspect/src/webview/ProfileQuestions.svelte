<script lang="ts">
  import { asksTeamSize, FOUND_VIA_LABEL, FOUND_VIA_QUESTION, FOUND_VIAS, ROLE_LABEL, ROLE_QUESTION, ROLES, SETTING_LABEL, SETTING_QUESTION, SETTINGS, TEAM_SIZE_LABEL, TEAM_SIZE_QUESTION, TEAM_SIZES, type Setting } from '../../../src/lib/onboarding/profile';
  import type { AnswerInput } from '../host/onboarding-profile';

  let { onanswer, onskip }: { onanswer: (answer: AnswerInput) => void; onskip: () => void } = $props();

  let role = $state('');
  let setting = $state('');
  let teamSize = $state('');
  let foundVia = $state('');

  const sized = $derived(asksTeamSize(setting as Setting));
  const ready = $derived(Boolean(role && setting));

  function choose(next: string) {
    setting = next;
    teamSize = '';
  }

  function submit() {
    onanswer({ role, setting, teamSize: sized && teamSize ? teamSize : undefined, foundVia: foundVia || undefined });
  }
</script>

<div class="ask" data-testid="onboarding-profile">
  <p class="question">{ROLE_QUESTION}</p>
  <div class="cards">
    {#each ROLES as option (option)}
      <button type="button" class="choice" class:on={role === option} data-testid="profile-role-{option}" aria-pressed={role === option} onclick={() => (role = option)}>{ROLE_LABEL[option]}</button>
    {/each}
  </div>

  <p class="question">{SETTING_QUESTION}</p>
  <div class="cards">
    {#each SETTINGS as option (option)}
      <button type="button" class="choice" class:on={setting === option} data-testid="profile-setting-{option}" aria-pressed={setting === option} onclick={() => choose(option)}>{SETTING_LABEL[option]}</button>
    {/each}
  </div>

  {#if sized}
    <p class="question">{TEAM_SIZE_QUESTION}</p>
    <div class="cards">
      {#each TEAM_SIZES as option (option)}
        <button type="button" class="choice" class:on={teamSize === option} data-testid="profile-team-{option}" aria-pressed={teamSize === option} onclick={() => (teamSize = option)}>{TEAM_SIZE_LABEL[option]}</button>
      {/each}
    </div>
  {/if}

  <p class="question">{FOUND_VIA_QUESTION}</p>
  <div class="cards">
    {#each FOUND_VIAS as option (option)}
      <button type="button" class="choice" class:on={foundVia === option} data-testid="profile-found-{option}" aria-pressed={foundVia === option} onclick={() => (foundVia = foundVia === option ? '' : option)}>{FOUND_VIA_LABEL[option]}</button>
    {/each}
  </div>

  <button type="button" class="primary" data-primary data-testid="profile-done" disabled={!ready} onclick={submit}>Done</button>
  <button type="button" class="ghost" data-testid="profile-skip" onclick={onskip}>skip</button>
</div>

<style>
  .ask {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 100%;
    margin-top: 12px;
  }
  .question {
    margin: 4px 0 0;
    font-size: 12px;
    color: var(--vscode-descriptionForeground, #9a9a9a);
    text-align: left;
  }
  .cards {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    gap: 6px;
  }
  .choice {
    display: flex;
    align-items: center;
    min-height: 32px;
    padding: 6px 10px;
    border: 0;
    border-radius: 8px;
    background: var(--vscode-input-background, #2a2a2a);
    color: inherit;
    font: inherit;
    font-size: 13px;
    text-align: left;
    cursor: pointer;
  }
  .choice:hover {
    background: var(--vscode-list-hoverBackground, #333);
  }
  .choice.on {
    box-shadow: inset 0 0 0 2px var(--vscode-focusBorder, #ff5100);
  }
  .primary {
    width: 100%;
    height: 30px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-text);
    color: var(--ui-panel);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }
  .primary:hover:not(:disabled) {
    filter: brightness(1.1);
  }
  .primary:disabled {
    opacity: 0.7;
    cursor: default;
  }
  .ghost {
    height: 26px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }
  .ghost:hover,
  .ghost:focus-visible {
    background: var(--ui-input);
    color: var(--ui-text);
  }
</style>
