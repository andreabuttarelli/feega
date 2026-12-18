<script lang="ts">
  import { asksTeamSize, FOUND_VIA_LABEL, FOUND_VIA_QUESTION, FOUND_VIAS, ROLE_LABEL, ROLE_QUESTION, ROLES, SETTING_LABEL, SETTING_QUESTION, SETTINGS, TEAM_SIZE_LABEL, TEAM_SIZE_QUESTION, TEAM_SIZES, type Setting } from '../../../src/lib/onboarding/profile';
  import { ProfileStep as Step, stepsFor } from '../../../src/lib/onboarding/profile-steps';
  import type { AnswerInput } from '../host/onboarding-profile';

  let { onanswer, onskip }: { onanswer: (answer: AnswerInput) => void; onskip: () => void } = $props();

  let role = $state('');
  let setting = $state('');
  let teamSize = $state('');
  let foundVia = $state('');
  let at = $state(0);

  const sized = $derived(asksTeamSize(setting as Setting));
  const steps = $derived(stepsFor(!setting || sized));
  const step = $derived(steps[at]);
  const last = $derived(at === steps.length - 1);

  const QUESTION: Record<Step, string> = {
    [Step.Role]: ROLE_QUESTION,
    [Step.Setting]: SETTING_QUESTION,
    [Step.Team]: TEAM_SIZE_QUESTION,
    [Step.Found]: FOUND_VIA_QUESTION
  };

  function advance() {
    at += 1;
  }

  function pickRole(next: string) {
    role = next;
    advance();
  }

  function pickSetting(next: string) {
    setting = next;
    teamSize = '';
    advance();
  }

  function pickTeam(next: string) {
    teamSize = next;
    advance();
  }

  function pickFound(next: string) {
    foundVia = foundVia === next ? '' : next;
  }

  function back() {
    at -= 1;
  }

  function submit() {
    onanswer({ role, setting, teamSize: sized && teamSize ? teamSize : undefined, foundVia: foundVia || undefined });
  }
</script>

<div class="ask" data-testid="onboarding-profile">
  <p class="count">{at + 1}/{steps.length}</p>
  <p class="question">{QUESTION[step]}</p>

  <div class="cards">
    {#if step === Step.Role}
      {#each ROLES as option (option)}
        <button type="button" class="choice" class:on={role === option} data-testid="profile-role-{option}" onclick={() => pickRole(option)}>{ROLE_LABEL[option]}</button>
      {/each}
    {:else if step === Step.Setting}
      {#each SETTINGS as option (option)}
        <button type="button" class="choice" class:on={setting === option} data-testid="profile-setting-{option}" onclick={() => pickSetting(option)}>{SETTING_LABEL[option]}</button>
      {/each}
    {:else if step === Step.Team}
      {#each TEAM_SIZES as option (option)}
        <button type="button" class="choice" class:on={teamSize === option} data-testid="profile-team-{option}" onclick={() => pickTeam(option)}>{TEAM_SIZE_LABEL[option]}</button>
      {/each}
    {:else}
      {#each FOUND_VIAS as option (option)}
        <button type="button" class="choice" class:on={foundVia === option} data-testid="profile-found-{option}" aria-pressed={foundVia === option} onclick={() => pickFound(option)}>{FOUND_VIA_LABEL[option]}</button>
      {/each}
    {/if}
  </div>

  {#if last}
    <button type="button" class="primary" data-primary data-testid="profile-done" onclick={submit}>Done</button>
  {/if}

  <div class="nav">
    {#if at > 0}
      <button type="button" class="ghost" data-testid="profile-back" onclick={back}>Back</button>
    {/if}
    <button type="button" class="ghost" data-testid="profile-skip" onclick={onskip}>skip</button>
  </div>
</div>

<style>
  .ask {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 100%;
    margin-top: 12px;
  }
  .count {
    margin: 0;
    font-size: 11px;
    color: var(--vscode-descriptionForeground, #9a9a9a);
    text-align: left;
  }
  .nav {
    display: flex;
    justify-content: space-between;
  }
  .nav :global(.ghost:only-child) {
    margin-left: auto;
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
