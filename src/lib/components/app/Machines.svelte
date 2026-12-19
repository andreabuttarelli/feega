<script lang="ts">
  import { _ } from 'svelte-i18n';
  import { enhance } from '$app/forms';
  import { platformLabel } from '$lib/cloud/platform-label';
  import type { Machine } from '$lib/server/cloud/machines';
  import type { MachineDone, MachineFailed } from '$lib/server/cloud/machines-page';
  import Face from './Face.svelte';

  type Form = (MachineDone | MachineFailed) | null | undefined;

  const KNOWN_ERRORS = ['not_found', 'not_allowed', 'invalid_name', 'cannot_remove_owner'];
  const Step = { Rename: 'rename', Remove: 'remove', Revoke: 'revoke' } as const;

  let { machines, form = null }: { machines: Machine[]; form?: Form } = $props();

  let step = $state<string | null>(null);
  let pending = $state(false);

  const keyOf = (kind: string, id: string) => `${kind}:${id}`;
  const done = $derived(form && 'done' in form ? form.done : null);
  const failed = $derived(form && 'error' in form ? (KNOWN_ERRORS.includes(form.error) ? form.error : 'generic') : null);

  const when = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const metaOf = (machine: Machine) => [`${$_('app.machines.owner')}: ${machine.owner.name}`, platformLabel(machine.platform), machine.version].filter(Boolean).join(' · ');

  const submitting = () => {
    pending = true;

    return async ({ update }: { update: () => Promise<void> }) => {
      await update();
      pending = false;
      step = null;
    };
  };
</script>

<section class="machines" data-testid="machines" aria-live="polite">
  {#if done}<p class="notice ok" data-testid="machines-done">{$_(`app.machines.done.${done}`)}</p>{/if}
  {#if failed}<p class="notice bad" data-testid="machines-error">{$_(`app.machines.error.${failed}`)}</p>{/if}

  {#if !machines.length}
    <div class="empty" data-testid="machines-empty">
      <p>{$_('app.machines.empty')}</p>
      <p class="add"><strong>{$_('app.machines.addTitle')}</strong> <span class="soon">{$_('app.machines.addSoon')}</span></p>
    </div>
  {:else}
    <ul>
      {#each machines as machine (machine.id)}
        <li data-testid="machine-row" data-online={machine.online} data-kind={machine.kind}>
          <div class="top">
            <div class="info">
              {#if step === keyOf(Step.Rename, machine.id)}
                <form method="POST" action="?/rename" class="rename" use:enhance={submitting}>
                  <input type="hidden" name="id" value={machine.id} />
                  <input class="name-input" name="name" value={machine.name} maxlength="200" required aria-label={$_('app.machines.nameLabel')} disabled={pending} />
                  <button type="submit" class="fd-pill compact" disabled={pending}>{$_('app.machines.save')}</button>
                  <button type="button" class="fd-pill compact" onclick={() => (step = null)}>{$_('app.machines.cancel')}</button>
                </form>
              {:else}
                <span class="name">{machine.name} <span class="kind" data-testid="machine-kind">{$_(`app.machines.${machine.kind}`)}</span></span>
              {/if}
              <span class="meta">{metaOf(machine)}</span>
            </div>

            <div class="state">
              <span class="status" class:live={machine.online} data-testid="machine-status">{$_(machine.online ? 'app.machines.online' : 'app.machines.offline')}</span>
              <span class="seen">{machine.lastSeenAt ? $_('app.machines.lastSeen', { values: { when: when(machine.lastSeenAt) } }) : $_('app.machines.neverSeen')}</span>
            </div>

            {#if machine.canManage}
              <div class="actions">
                {#if step !== keyOf(Step.Rename, machine.id)}
                  <button type="button" class="fd-pill compact" onclick={() => (step = keyOf(Step.Rename, machine.id))}>{$_('app.machines.rename')}</button>
                {/if}
                {#if step === keyOf(Step.Revoke, machine.id)}
                  <form method="POST" action="?/revoke" use:enhance={submitting}>
                    <input type="hidden" name="id" value={machine.id} />
                    <button type="submit" class="fd-pill compact danger" disabled={pending}>{$_('app.machines.confirmRevoke')}</button>
                  </form>
                  <button type="button" class="fd-pill compact" onclick={() => (step = null)}>{$_('app.machines.cancel')}</button>
                {:else}
                  <button type="button" class="fd-pill compact" onclick={() => (step = keyOf(Step.Revoke, machine.id))}>{$_('app.machines.revoke')}</button>
                {/if}
              </div>
            {/if}
          </div>

          {#if step === keyOf(Step.Revoke, machine.id)}<p class="hint">{$_('app.machines.revokeHint')}</p>{/if}

          <div class="people" data-testid="machine-people">
            <span class="people-title">{$_('app.machines.people')}</span>
            {#if !machine.people.length}
              <span class="seen">{$_('app.machines.noPeople')}</span>
            {/if}
            {#each machine.people as person (person.userId)}
              <div class="person" data-testid="machine-person" data-role={person.role}>
                <Face name={person.name} url={person.avatar} />
                <span class="person-name">{person.name}</span>
                <span class="role">{$_(`app.machines.role.${person.role}`)}</span>
                {#if machine.canManage}
                  {#if step === keyOf(Step.Remove, `${machine.id}:${person.userId}`)}
                    <form method="POST" action="?/removeMember" use:enhance={submitting}>
                      <input type="hidden" name="id" value={machine.id} />
                      <input type="hidden" name="userId" value={person.userId} />
                      <button type="submit" class="fd-pill compact danger" disabled={pending}>{$_('app.machines.confirmRemove')}</button>
                    </form>
                    <button type="button" class="fd-pill compact" onclick={() => (step = null)}>{$_('app.machines.cancel')}</button>
                  {:else}
                    <button type="button" class="fd-pill compact" onclick={() => (step = keyOf(Step.Remove, `${machine.id}:${person.userId}`))}>{$_('app.machines.removeMember')}</button>
                  {/if}
                {/if}
              </div>
            {/each}
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .machines {
    width: 100%;
    color: #fff;
  }

  .notice {
    margin: 0 0 var(--sx-s4);
    padding: 12px 18px;
    border-radius: var(--sx-radius-xl);
    background: var(--sx-pill);
    font-size: 14px;
  }

  .notice.ok {
    color: #3ecf6e;
  }

  .notice.bad {
    color: var(--sx-accent);
  }

  ul {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    border: 1px solid var(--sx-line);
    border-radius: var(--sx-radius-xl);
    background: var(--fd-card);
    list-style: none;
    overflow: hidden;
  }

  li {
    display: flex;
    flex-direction: column;
    gap: var(--sx-s3);
    padding: 18px 26px;
  }

  li + li {
    border-top: 1px solid var(--sx-line);
  }

  .top {
    display: flex;
    align-items: center;
    gap: var(--sx-s3);
  }

  .info {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }

  .name {
    overflow: hidden;
    font-size: 18px;
    letter-spacing: -0.02em;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .kind {
    margin-left: var(--sx-s2);
    padding: 3px 9px;
    border-radius: var(--sx-radius-md);
    background: var(--sx-pill);
    font-size: 13px;
    color: #fff;
    text-transform: lowercase;
  }

  .meta,
  .seen,
  .hint {
    font-size: 13px;
    color: var(--sx-ink-3);
  }

  .hint {
    margin: 0;
  }

  .state {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
  }

  .status {
    font-family: var(--sx-mono);
    font-size: 12px;
    color: var(--sx-ink-3);
  }

  .status.live {
    color: var(--sx-blue);
  }

  .actions,
  .rename {
    display: flex;
    align-items: center;
    gap: var(--sx-s2);
  }

  .name-input {
    flex: 1;
    min-width: 0;
    height: 34px;
    padding: 0 14px;
    border: 0;
    border-radius: 999px;
    background: var(--sx-line);
    color: #fff;
    font: inherit;
  }

  .name-input:focus-visible {
    outline: 2px solid var(--sx-accent);
    outline-offset: 2px;
  }

  .people {
    display: flex;
    flex-direction: column;
    gap: var(--sx-s2);
    padding-top: var(--sx-s3);
    border-top: 1px solid var(--sx-line);
  }

  .people-title {
    font-size: 13px;
    color: var(--sx-ink-3);
    text-transform: lowercase;
  }

  .person {
    display: flex;
    align-items: center;
    gap: var(--sx-s2);
  }

  .person-name {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .role {
    font-size: 13px;
    color: var(--sx-ink-2);
  }

  .danger {
    color: var(--sx-accent);
  }

  .empty {
    padding: 36px;
    border: 1px solid var(--sx-line);
    border-radius: var(--sx-radius-xl);
    background: var(--fd-card);
    font-size: 17px;
    line-height: 1.5;
    color: var(--sx-ink-2);
  }

  .empty p {
    margin: 0;
  }

  .add {
    margin-top: var(--sx-s4);
    color: #fff;
  }

  .soon {
    color: var(--sx-ink-3);
  }

  @media (max-width: 767px) {
    li {
      padding: 16px 18px;
    }

    .top {
      flex-wrap: wrap;
    }

    .state {
      align-items: flex-start;
    }
  }
</style>
