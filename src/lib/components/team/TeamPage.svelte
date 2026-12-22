<script lang="ts">
  import { _ } from 'svelte-i18n';
  import { enhance } from '$app/forms';
  import { invalidateAll } from '$app/navigation';
  import PageHead from '$lib/components/PageHead.svelte';
  import AppHead from '$lib/components/app/AppHead.svelte';
  import { Panel } from '$lib/components/ui/panel';
  import { Field } from '$lib/components/ui/field';
  import { Input } from '$lib/components/ui/input';
  import { Button } from '$lib/components/ui/button';
  import { Notice } from '$lib/components/ui/notice';
  import { chooseWorkspace } from '$lib/dashboard/api';
  import { Joined } from '$lib/team/joined';
  import { MAX_TEAM_NAME } from '$lib/team/name';
  import type { TeamPageData } from '$lib/server/team/page';
  import type { ActionDone, ActionFailed } from '$lib/server/team/page-actions';
  import PlanBanner from './PlanBanner.svelte';
  import MembersPanel from './MembersPanel.svelte';
  import InvitesPanel from './InvitesPanel.svelte';
  import { sendsInviteEmail } from '$lib/team/invite-outcome';

  type Form = (ActionDone | ActionFailed) | null | undefined;

  let { data, form = null, joined = null }: { data: TeamPageData; form?: Form; joined?: Joined | null } = $props();

  const SEATS_REQUIRED = 'seats_required';
  const KNOWN_ERRORS = ['not_member', 'forbidden', 'invalid_email', 'invalid_role', 'already_invited', 'already_member', 'not_found', 'owner_protected', 'self', 'invalid_name', 'billing_only', 'past_due'];
  const DONE = {
    rename: 'app.team.name.saved',
    resend_invite: 'app.team.pending.resent',
    revoke_invite: 'app.team.pending.revoked',
    invite_link: 'app.team.link.created',
    disable_invite_link: 'app.team.link.disabled',
    set_role: 'app.team.members.roleChanged',
    remove_member: 'app.team.members.removed',
    transfer_ownership: 'app.team.members.transferred'
  } as Record<string, string>;

  let renaming = $state(false);
  let switching = $state(false);

  const failed = $derived(form && 'error' in form ? form : null);
  const done = $derived(form && 'done' in form ? form : null);
  const seatsNeeded = $derived(failed?.error === SEATS_REQUIRED ? (failed.needed ?? data.plan.editors + 1) : null);
  const errorKey = $derived(failed && failed.error !== SEATS_REQUIRED ? (KNOWN_ERRORS.includes(failed.error) ? `app.team.error.${failed.error}` : 'app.team.error.generic') : null);
  const inviteSent = $derived(done?.done === 'invite' && done.email_sent === true);
  const inviteMissed = $derived(done !== null && sendsInviteEmail(done.done) && done.email_sent !== true);
  const linkUrl = $derived(done?.done === 'invite_link' ? (done.url ?? null) : null);
  const roleLabel = $derived($_(`app.team.role.${data.role}`));

  async function switchTeam(orgId: string) {
    switching = true;
    await chooseWorkspace(orgId);
    await invalidateAll();
    switching = false;
  }
</script>

<PageHead title={$_('app.team.title')} subtitle={null} />

<div>
  <AppHead title={$_('app.team.title')} lead={$_('app.team.subtitle')} />

  {#if data.workspaces.length > 1}
    <label class="switch">
      <span>{$_('app.team.switch')}</span>
      <select value={data.org.id} disabled={switching} onchange={(e) => switchTeam(e.currentTarget.value)} data-testid="team-switcher">
        {#each data.workspaces as workspace (workspace.id)}<option value={workspace.id}>{workspace.name}</option>{/each}
      </select>
    </label>
  {/if}

  <div class="notices" aria-live="polite">
    {#if joined}<div data-testid="joined"><Notice tone="success">{$_(`app.team.joined.${joined}`, { values: { team: data.org.name, role: roleLabel } })}</Notice></div>{/if}
    {#if done && DONE[done.done] && !inviteMissed}<Notice tone="success">{$_(DONE[done.done])}</Notice>{/if}
    {#if inviteSent}<Notice tone="success">{$_('app.team.invite.sent', { values: { email: done?.email ?? '' } })}</Notice>{/if}
    {#if inviteMissed}<Notice tone="error">{$_('app.team.invite.notSent')} <code>{done?.accept_url ?? ''}</code></Notice>{/if}
    {#if errorKey}<Notice tone="error">{$_(errorKey)}</Notice>{/if}
  </div>

  <PlanBanner plan={data.plan} canPay={data.can.billing} currency={data.currency} {seatsNeeded} />

  {#if !data.can.invite}<div data-testid="view-only"><Notice>{$_('app.team.viewOnly')}</Notice></div>{/if}

  <Panel title={$_('app.team.name.title')} description={$_('app.team.name.hint')}>
    {#if data.can.rename}
      <form
        method="POST"
        action="?/rename"
        class="rename"
        use:enhance={() => {
          renaming = true;
          return async ({ update }) => {
            await update({ reset: false });
            renaming = false;
          };
        }}
      >
        <Field label={$_('app.team.name.label')} for="team-name" class="grow">
          <Input id="team-name" name="name" value={data.org.name} maxlength={MAX_TEAM_NAME} required disabled={renaming} />
        </Field>
        <Button type="submit" disabled={renaming}>{$_('app.team.name.save')}</Button>
      </form>
    {:else}
      <p class="plain" data-testid="team-name">{data.org.name}</p>
    {/if}
  </Panel>

  <MembersPanel {data} />

  {#if data.can.invite}
    <InvitesPanel {data} {linkUrl} />
  {/if}
</div>

<style>
  .switch {
    display: inline-flex;
    align-items: center;
    gap: var(--ui-space-2);
    margin-bottom: var(--ui-space-4);
    font-size: var(--ui-type-body);
    color: var(--ui-text-secondary);
  }

  .switch select {
    height: 28px;
    padding: 0 var(--ui-space-2);
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  .rename {
    display: flex;
    align-items: flex-end;
    gap: var(--ui-space-3);
  }

  .rename :global(.grow) {
    flex: 1;
  }

  .plain {
    margin: 0;
    font-size: var(--ui-type-body);
  }

  code {
    word-break: break-all;
  }
</style>
