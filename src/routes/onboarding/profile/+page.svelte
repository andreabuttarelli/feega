<script lang="ts">
  import { enhance } from '$app/forms';
  import { asksTeamSize, FOUND_VIA_LABEL, FOUND_VIA_QUESTION, FOUND_VIAS, ROLE_LABEL, ROLE_QUESTION, ROLES, SETTING_LABEL, SETTING_QUESTION, SETTINGS, TEAM_SIZE_LABEL, TEAM_SIZE_QUESTION, TEAM_SIZES, settingOf } from '$lib/onboarding/profile';
  import { ProfileStep, stepsFor } from '$lib/onboarding/profile-steps';
  import Step from '../Step.svelte';

  let { data, form } = $props();

  let role = $state<string>(form?.role ?? '');
  let setting = $state<string>(form?.setting ?? '');
  let teamSize = $state<string>(form?.teamSize ?? '');
  let foundVia = $state<string>(form?.foundVia ?? '');
  let at = $state(0);
  let saving = $state(false);

  const sized = $derived(asksTeamSize(settingOf(setting)));
  const steps = $derived(stepsFor(!setting || sized));
  const step = $derived(steps[at]);
  const last = $derived(at === steps.length - 1);
  const action = $derived(`?/answer&next=${encodeURIComponent(data.next)}`);
  const skipAction = $derived(`?/skip&next=${encodeURIComponent(data.next)}`);

  const QUESTION: Record<ProfileStep, string> = {
    [ProfileStep.Role]: ROLE_QUESTION,
    [ProfileStep.Setting]: SETTING_QUESTION,
    [ProfileStep.Team]: TEAM_SIZE_QUESTION,
    [ProfileStep.Found]: FOUND_VIA_QUESTION
  };

  function pickRole(next: string) {
    role = next;
    at += 1;
  }

  function pickSetting(next: string) {
    setting = next;
    teamSize = '';
    at += 1;
  }

  function pickTeam(next: string) {
    teamSize = next;
    at += 1;
  }

  function pickFound(next: string) {
    foundVia = foundVia === next ? '' : next;
  }
</script>

<svelte:head>
  <title>about you · feega</title>
</svelte:head>

<Step title="tell us about you">
  <form
    method="POST"
    {action}
    class="form"
    data-testid="profile-form"
    use:enhance={() => {
      saving = true;
      return async ({ update }) => {
        await update({ reset: false });
        saving = false;
      };
    }}
  >
    <input type="hidden" name="role" value={role} />
    <input type="hidden" name="setting" value={setting} />
    <input type="hidden" name="teamSize" value={sized ? teamSize : ''} />
    <input type="hidden" name="foundVia" value={foundVia} />

    <p class="count">{at + 1}/{steps.length}</p>
    <p class="legend">{QUESTION[step]}</p>

    <div class="cards">
      {#if step === ProfileStep.Role}
        {#each ROLES as option (option)}
          <button type="button" class="card-option" class:on={role === option} data-testid="profile-role-{option}" onclick={() => pickRole(option)}><span class="title">{ROLE_LABEL[option]}</span></button>
        {/each}
      {:else if step === ProfileStep.Setting}
        {#each SETTINGS as option (option)}
          <button type="button" class="card-option" class:on={setting === option} data-testid="profile-setting-{option}" onclick={() => pickSetting(option)}><span class="title">{SETTING_LABEL[option]}</span></button>
        {/each}
      {:else if step === ProfileStep.Team}
        {#each TEAM_SIZES as option (option)}
          <button type="button" class="card-option" class:on={teamSize === option} data-testid="profile-team-{option}" onclick={() => pickTeam(option)}><span class="title">{TEAM_SIZE_LABEL[option]}</span></button>
        {/each}
      {:else}
        {#each FOUND_VIAS as option (option)}
          <button type="button" class="card-option" class:on={foundVia === option} aria-pressed={foundVia === option} data-testid="profile-found-{option}" onclick={() => pickFound(option)}><span class="title">{FOUND_VIA_LABEL[option]}</span></button>
        {/each}
      {/if}
    </div>

    {#if form?.error}<p class="err" role="alert">pick a role and where you work, or skip</p>{/if}

    {#if last}
      <button type="submit" class="cta" disabled={saving} data-testid="profile-continue">continue</button>
    {/if}

    {#if at > 0}
      <button type="button" class="skip" data-testid="profile-back" onclick={() => (at -= 1)}>back</button>
    {/if}
  </form>

  <form method="POST" action={skipAction} use:enhance>
    <button type="submit" class="skip" data-testid="profile-skip">skip</button>
  </form>
</Step>

<style>
  .form {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-6);
  }
  .count {
    margin: 0;
    font-size: 12px;
    color: var(--ui-text-tertiary);
  }
  .legend {
    margin: 0;
    font-size: 13px;
    font-weight: var(--ui-weight-medium);
    color: var(--ui-text-tertiary);
  }
  .cards {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--ui-space-2);
  }
  .card-option {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-height: 56px;
    justify-content: center;
    padding: 10px 14px;
    box-sizing: border-box;
    border-radius: var(--ui-radius-md);
    border: 0;
    font: inherit;
    text-align: left;
    background: var(--ui-wash);
    color: var(--ui-text);
    cursor: pointer;
    transition: background var(--ui-dur-fast) var(--ui-ease), box-shadow var(--ui-dur-fast) var(--ui-ease);
  }
  .card-option:hover {
    background: var(--ui-divider);
  }
  .card-option.on {
    box-shadow: inset 0 0 0 2px var(--ui-accent-solid);
  }
  .card-option:focus-visible {
    box-shadow: var(--ui-ring);
  }
  .title {
    font-size: 15px;
    font-weight: var(--ui-weight-medium);
  }
  .cta {
    height: 40px;
    border: 0;
    border-radius: 999px;
    font-size: var(--ui-text-lg);
    font-weight: var(--ui-weight-medium);
    cursor: pointer;
    background: var(--ui-accent-solid);
    color: var(--ui-on-accent);
  }
  .cta:hover:not(:disabled) {
    filter: brightness(1.1);
  }
  .cta:disabled {
    cursor: default;
    opacity: 0.5;
  }
  .skip {
    width: 100%;
    margin-top: calc(-1 * var(--ui-space-2));
    height: 32px;
    border: 0;
    background: none;
    color: var(--ui-text-tertiary);
    font-size: 14px;
    cursor: pointer;
  }
  .skip:hover {
    color: var(--ui-text);
  }
  .err {
    margin: 0;
    color: var(--ui-danger, #e5484d);
    font-size: 14px;
    text-align: center;
  }
  @media (max-width: 480px) {
    .cards {
      grid-template-columns: 1fr 1fr;
    }
  }
</style>
