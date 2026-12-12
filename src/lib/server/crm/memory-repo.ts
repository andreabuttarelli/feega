import type { Contact, ContactDraft, CrmEvent } from '$lib/crm/types';
import { Stage } from '$lib/crm/stages';
import type { CrmRepository } from './port';

export type MemoryRepo = CrmRepository & { contacts: Contact[]; events: CrmEvent[] };

const ORG = 'org-1';

export function memoryRepo(seed: { contacts?: Contact[]; events?: CrmEvent[] } = {}): MemoryRepo {
  const contacts = [...(seed.contacts ?? [])];
  const events = [...(seed.events ?? [])];
  let serial = 0;
  const nextId = (prefix: string) => `${prefix}-${++serial}`;

  const create = (draft: ContactDraft): Contact => {
    const now = new Date().toISOString();

    return { ...draft, id: nextId('c'), stage: draft.stage ?? Stage.Lead, createdAt: now, updatedAt: now, lastContactedAt: null };
  };

  return {
    contacts,
    events,
    orgIdOf: async () => ORG,
    listContacts: async () => [...contacts],
    getContact: async (_org, id) => contacts.find((contact) => contact.id === id) ?? null,
    insertContacts: async (_org, drafts) => {
      const created = drafts.map(create);
      contacts.push(...created);

      return created;
    },
    updateContact: async (_org, id, patch) => {
      const index = contacts.findIndex((contact) => contact.id === id);
      if (index < 0) {
        return null;
      }
      contacts[index] = { ...contacts[index], ...patch, updatedAt: new Date().toISOString() };

      return contacts[index];
    },
    listEvents: async (_org, contactId) => events.filter((event) => !contactId || event.contactId === contactId),
    addEvent: async (_org, event) => {
      events.push({ ...event, id: nextId('e') });
    }
  };
}
