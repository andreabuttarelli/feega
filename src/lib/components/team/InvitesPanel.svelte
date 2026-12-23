<script lang="ts">
  import { _ } from 'svelte-i18n';
  import { enhance } from '$app/forms';
  import { Panel } from '$lib/components/ui/panel';
  import { Field } from '$lib/components/ui/field';
  import { Input } from '$lib/components/ui/input';
  import { Button } from '$lib/components/ui/button';
  import { OrgRoleName, type OrgRole } from '$lib/org-roles';
  import { Expiry, expiryOf } from '$lib/team/invite-expiry';
  import type { TeamPageData } from '$lib/server/team/page';

  let { data, linkUrl = null }: { data: TeamPageData; linkUrl?: string | null } = $props();

  const COPIED_MS = 1800;

  let pending = $state(false);
  let copied = $state(false);

  const roleLabel = (role: OrgRole) => $_(`app.team.role.${role}`);
  const now = new Date();

  const submitting = () => {
    pending = true;
    return async ({ update }: { update: (options?: { reset?: boolean }) => Promise<void> }) => {
      await update();
      pending = false;
    };
  };

  async function copy(text: string) {
    await navigator.clipboard.writeText(text);
    copied = true;
    setTimeout(() => (copied = false), COPIED_MS);
  }
</script>

<Panel title={$_('app.team.invite.title')} description={$_('app.team.invite.hint')}>
  <form method="POST" action="?/invite" use:enhance={submitting} class="invite" data-testid="invite-form">
    <Field label={$_('app.team.invite.email')} for="invite-email" class="grow">
      <Input id="invite-email" name="email" type="email" required autocomplete="off" placeholder={$_('app.team.invite.emailPlaceholder')} disabled={pending} />
    </Field>
    <Field label={$_('app.team.invite.role')} for="invite-role">
      <select id="invite-role" name="role" disabled={pending}>
        {#each [...data.assignable].reverse() as role (role)}
          <option value={role} selected={role === OrgRoleName.Viewer}>{roleLabel(role)}</option>
        {/each}
      </select>
    </Field>
    <Button type="submit" disabled={pending}>{pending ? $_('app.team.invite.sending') : $_('app.team.invite.send')}</Button>
  </form>
</Panel>

<Panel title={$_('app.team.pending.title')}>
  {#if data.invites.length === 0}
    <p class="empty" data-testid="invites-empty">{$_('app.team.pending.empty')}</p>
  {:else}
    <ul class="invites" data-testid="invites">
      {#each data.invites as invite (invite.id)}
        {@const expiry = expiryOf(invite.expiresAt, now)}
        <li data-testid="invite-row">
          <div class="who">
            <span class="name">{invite.email}</span>
            <span class="meta" class:expired={expiry.kind === Expiry.Expired}>
              {roleLabel(invite.role)}
              {#if expiry.kind === Expiry.None}
              {:else if expiry.kind === Expiry.Expired}· 
                {$_('app.team.pending.expired')}
              {:else if expiry.kind === Expiry.Today}·                 {$_('app.team.pending.expiresToday')}
              {:else}
                · {$_('app.team.pending.expires', { values: { days: expiry.days } })}
              {/if}
            </span>
          </div>
          <div class="row-actions">
            <form method="POST" action="?/resend" use:enhance={submitting}>
              <input type="hidden" name="inviteId" value={invite.id} />
              <Button type="submit" variant="secondary" size="sm" disabled={pending}>{$_('app.team.pending.resend')}</Button>
            </form>
            <form method="POST" action="?/revoke" use:enhance={submitting}>
              <input type="hidden" name="inviteId" value={invite.id} />
              <Button type="submit" variant="ghost" size="sm" disabled={pending}>{$_('app.team.pending.revoke')}</Button>
            </form>
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</Panel>

<Panel title={$_('app.team.link.title')} description={$_('app.team.link.hint')}>
  <div class="link" data-testid="invite-link" data-active={data.linkActive}>
    {#if linkUrl}
      <div class="copy">
        <Input readonly value={linkUrl} aria-label={$_('app.team.link.title')} onfocus={(e) => e.currentTarget.select()} />
        <Button variant="secondary" onclick={() => copy(linkUrl)}>{copied ? $_('app.team.invite.copied') : $_('app.team.invite.copy')}</Button>
      </div>
    {/if}
    <div class="row-actions">
      <span class="state">{data.linkActive ? $_('app.team.link.active') : $_('app.team.link.off')}</span>
      <form method="POST" action="?/enableLink" use:enhance={submitting}>
        <Button type="submit" variant="secondary" size="sm" disabled={pending}>{data.linkActive ? $_('app.team.link.renew') : $_('app.team.link.enable')}</Button>
      </form>
      {#if data.linkActive}
        <form method="POST" action="?/disableLink" use:enhance={submitting}>
          <Button type="submit" variant="ghost" size="sm" disabled={pending}>{$_('app.team.link.disable')}</Button>
        </form>
      {/if}
    </div>
  </div>
</Panel>

<style>
  .invite {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--ui-space-3);
  }

  .invite :global(.grow) {
    flex: 1 1 220px;
  }

  select {
    height: 32px;
    padding: 0 var(--ui-space-2);
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-type-body);
  }

  .empty {
    margin: 0;
    font-size: var(--ui-type-body);
    color: var(--ui-text-tertiary);
  }

  .invites {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--ui-space-3);
    padding: var(--ui-space-3) 0;
  }

  .who {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: var(--ui-type-body);
  }

  .meta {
    font-size: var(--ui-text-xs, 12px);
    color: var(--ui-text-tertiary);
  }

  .meta.expired {
    color: var(--ui-danger);
  }

  .link {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-3);
  }

  .copy {
    display: flex;
    gap: var(--ui-space-2);
  }

  .row-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--ui-space-2);
  }

  .state {
    margin-right: auto;
    font-size: var(--ui-text-sm, 13px);
    color: var(--ui-text-secondary);
  }
</style>
