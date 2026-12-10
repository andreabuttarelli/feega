<script lang="ts">
  import { _ } from 'svelte-i18n';
  import { goto } from '$app/navigation';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Field } from '$lib/components/ui/field';
  import { Input } from '$lib/components/ui/input';
  import { Button } from '$lib/components/ui/button';
  import { BILLING_PATH } from '$lib/billing-path';
  import { FREE_ORGS_PER_USER } from '$lib/credit-ladder';
  import { DASHBOARD_PATH } from '$lib/settings/paths';
  import { MAX_TEAM_NAME } from '$lib/team/name';
  import { newTeam, NewTeamOutcome, NEW_TEAM_ERROR_KEY, type NewTeamRefusal } from '$lib/team/new-team';

  let { open = $bindable(false), host }: { open: boolean; host: HTMLElement | null } = $props();

  let name = $state('');
  let refusal = $state<NewTeamRefusal | null>(null);
  let busy = $state(false);

  $effect(() => {
    if (open) {
      name = '';
      refusal = null;
    }
  });

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    refusal = null;

    const outcome = await newTeam(name);
    if (outcome === NewTeamOutcome.Created) {
      open = false;
      await goto(DASHBOARD_PATH, { invalidateAll: true });
    } else {
      refusal = outcome;
    }

    busy = false;
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="fd-dialog" data-testid="new-team-dialog"portalProps={{ to: host ?? undefined }}>
    <div class="head">
      <Dialog.Title>{$_('app.team.new.title')}</Dialog.Title>
      <Dialog.Description>{$_('app.team.new.hint')}</Dialog.Description>
    </div>

    <form class="form" onsubmit={submit}>
      <Field label={$_('app.team.new.label')} for="new-team-name" error={refusal ? $_(NEW_TEAM_ERROR_KEY[refusal], { values: { limit: FREE_ORGS_PER_USER } }) : null}>
        <Input id="new-team-name" name="name" bind:value={name} maxlength={MAX_TEAM_NAME} autocomplete="off" disabled={busy} aria-invalid={refusal === NewTeamOutcome.InvalidName} />
      </Field>

      {#if refusal === NewTeamOutcome.FreeLimit}
        <a class="upgrade" href={BILLING_PATH}>{$_('app.team.new.upgrade')}</a>
      {/if}

      <div class="actions">
        <Dialog.Close class="cancel" type="button" disabled={busy}>{$_('app.team.new.cancel')}</Dialog.Close>
        <Button type="submit" disabled={busy}>{$_('app.team.new.create')}</Button>
      </div>
    </form>
  </Dialog.Content>
</Dialog.Root>

<style>
  :global(.fd-dialog) {
    border: 1px solid rgb(255 255 255 / 0.1);
    border-radius: var(--sx-radius-xl);
    background: #161616;
    color: #fff;
  }

  :global(.fd-dialog [data-slot='dialog-title']),
  :global(.fd-dialog [data-slot='field'] label) {
    color: #fff;
  }

  :global(.fd-dialog [data-slot='dialog-description']) {
    color: var(--sx-ink-3);
  }

  :global(.fd-dialog [data-slot='input']) {
    height: 44px;
    padding: 0 18px;
    border: 1px solid var(--sx-line-strong);
    border-radius: 999px;
    background: var(--fd-app);
    color: #fff;
  }

  .head {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .form {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .upgrade {
    color: var(--ui-text);
    font-size: var(--ui-type-label);
    text-decoration: underline;
  }

  .actions {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 12px;
  }

  .actions :global(.cancel) {
    padding: 0 12px;
    height: 32px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-secondary);
    font: inherit;
    cursor: pointer;
  }

  .actions :global(.cancel:hover) {
    color: var(--ui-text);
  }
</style>
