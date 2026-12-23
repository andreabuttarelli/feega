<script lang="ts">
  import { _ } from 'svelte-i18n';
  import { enhance } from '$app/forms';
  import { Panel } from '$lib/components/ui/panel';
  import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
  import { Button } from '$lib/components/ui/button';
  import * as DropdownMenu from '$lib/components/ui/dropdown-menu';
  import Face from '$lib/components/app/Face.svelte';
  import { OrgRoleName, type OrgRole } from '$lib/org-roles';
  import type { TeamPageData } from '$lib/server/team/page';

  let { data }: { data: TeamPageData } = $props();

  const Confirm = { Remove: 'remove', Transfer: 'transfer', Leave: 'leave' } as const;
  type ConfirmKind = (typeof Confirm)[keyof typeof Confirm];

  let confirming = $state<string | null>(null);
  let pending = $state(false);

  const keyOf = (kind: ConfirmKind, id: string) => `${kind}:${id}`;
  const isSelf = (userId: string) => userId === data.userId;
  const roleLabel = (role: OrgRole) => $_(`app.team.role.${role}`);
  const editable = (member: TeamPageData['members'][number]) => data.can.manageMembers && member.role !== OrgRoleName.Owner && !isSelf(member.userId);
  const transferable = (member: TeamPageData['members'][number]) => data.can.transfer && !isSelf(member.userId);

  const submitting = () => {
    pending = true;
    return async ({ update }: { update: () => Promise<void> }) => {
      await update();
      pending = false;
      confirming = null;
    };
  };
</script>

<Panel title={$_('app.team.members.title')}>
  <ul class="members" data-testid="members">
    {#each data.members as member (member.userId)}
      <li data-testid="member-row" data-role={member.role}>
        <Face name={member.name?.trim() || member.email} url={member.avatarUrl} />
        <div class="who">
          <span class="name">{member.name?.trim() || member.email}{#if isSelf(member.userId)}{' '}<em>{$_('app.team.members.you')}</em>{/if}</span>
          {#if member.name?.trim()}<span class="email">{member.email}</span>{/if}
          {#if editable(member)}
            <form method="POST" action="?/setRole" use:enhance={submitting} class="role">
              <input type="hidden" name="userId" value={member.userId} />
              <select name="role" value={member.role} aria-label={$_('app.team.members.changeRole')} disabled={pending} onchange={(e) => e.currentTarget.form?.requestSubmit()}>
                {#each data.assignable as role (role)}<option value={role}>{roleLabel(role)}</option>{/each}
              </select>
            </form>
          {:else}
            <span class="role label">{roleLabel(member.role)}</span>
          {/if}
        </div>
        <div class="row-actions">
          {#if confirming === keyOf(Confirm.Transfer, member.userId)}
            <form method="POST" action="?/transfer" use:enhance={submitting}>
              <input type="hidden" name="userId" value={member.userId} />
              <Button type="submit" variant="danger" size="sm" disabled={pending}>{$_('app.team.members.confirmTransfer')}</Button>
            </form>
            <Button variant="ghost" size="sm" onclick={() => (confirming = null)}>{$_('app.team.members.cancel')}</Button>
          {:else if confirming === keyOf(Confirm.Remove, member.userId)}
            <form method="POST" action="?/remove" use:enhance={submitting}>
              <input type="hidden" name="userId" value={member.userId} />
              <Button type="submit" variant="danger" size="sm" disabled={pending}>{$_('app.team.members.confirmRemove')}</Button>
            </form>
            <Button variant="ghost" size="sm" onclick={() => (confirming = null)}>{$_('app.team.members.cancel')}</Button>
          {:else if transferable(member) || editable(member)}
            <DropdownMenu.Root>
              <DropdownMenu.Trigger class="more" aria-label={$_('app.projects.more')} data-testid="member-more"><EllipsisIcon size={16} /></DropdownMenu.Trigger>
              <DropdownMenu.Content align="end" class="fd-menu">
                {#if transferable(member)}
                  <DropdownMenu.Item onSelect={() => (confirming = keyOf(Confirm.Transfer, member.userId))}>{$_('app.team.members.transfer')}</DropdownMenu.Item>
                {/if}
                {#if editable(member)}
                  <DropdownMenu.Item onSelect={() => (confirming = keyOf(Confirm.Remove, member.userId))}>{$_('app.team.members.remove')}</DropdownMenu.Item>
                {/if}
              </DropdownMenu.Content>
            </DropdownMenu.Root>
          {/if}
        </div>
      </li>
    {/each}
  </ul>

  {#if data.can.leave}
    <div class="leave">
      <p>{$_('app.team.members.leaveHint')}</p>
      {#if confirming === keyOf(Confirm.Leave, data.userId)}
        <form method="POST" action="?/leave" use:enhance={submitting}>
          <Button type="submit" variant="danger" size="sm" disabled={pending}>{$_('app.team.members.confirmLeave')}</Button>
        </form>
        <Button variant="ghost" size="sm" onclick={() => (confirming = null)}>{$_('app.team.members.cancel')}</Button>
      {:else}
        <Button variant="secondary" size="sm" onclick={() => (confirming = keyOf(Confirm.Leave, data.userId))}>{$_('app.team.members.leave')}</Button>
      {/if}
    </div>
  {/if}
</Panel>

<style>
  .members {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: start;
    gap: var(--ui-space-3);
    padding: var(--ui-space-3) 0;
  }

  .who {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .name,
  .email {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .name {
    font-size: var(--ui-type-body);
  }

  .name em {
    margin-left: var(--ui-space-1);
    font-style: normal;
    color: var(--ui-text-tertiary);
  }

  .email {
    font-size: var(--ui-text-xs, 12px);
    color: var(--ui-text-tertiary);
  }

  .role select {
    height: 28px;
    padding: 0 var(--ui-space-2);
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm, 13px);
  }

  .role.label {
    padding: 0;
    font-size: var(--ui-text-sm, 13px);
    color: var(--ui-text-secondary);
  }

  .row-actions {
    display: flex;
    gap: var(--ui-space-1);
    justify-content: flex-end;
  }

  .leave {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--ui-space-3);
  }

  .leave p {
    margin: 0;
    font-size: var(--ui-text-sm, 13px);
    color: var(--ui-text-tertiary);
  }

  .row-actions :global(.more) {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: transparent;
    color: var(--ui-text-secondary);
    cursor: pointer;
  }

  .row-actions :global(.more:hover) {
    background: var(--sx-hover);
  }

  .role select {
    margin-top: var(--ui-space-1);
  }

</style>
