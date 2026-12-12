<script lang="ts">
  import { isOverdue } from '$lib/crm/board';
  import { shortDay } from '$lib/crm/format';
  import type { Contact } from '$lib/crm/types';

  let { due, today, href }: { due: Contact[]; today: string; href: (id: string) => string } = $props();
</script>

<section class="today" data-testid="crm-today" aria-label="Today">
  <h2>Today <span class="count">{due.length}</span></h2>
  {#if due.length === 0}
    <p class="note">Nothing due. Add a next action to a contact.</p>
  {:else}
    <ul>
      {#each due as contact (contact.id)}
        <li>
          <a href={href(contact.id)}>
            <span class="who">{contact.name}{contact.company && contact.company !== contact.name ? ` · ${contact.company}` : ''}</span>
            <span class="what">{contact.nextAction ?? 'Follow up'}</span>
            <span class="when" class:overdue={isOverdue(contact, today)}>{shortDay(contact.nextActionAt)}</span>
          </a>
        </li>
      {/each}
    </ul>
  {/if}
</section>
