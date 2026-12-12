import type { Contact, ContactDraft, ContactPatch, CrmEvent, NewEvent } from '$lib/crm/types';

export type CrmRepository = {
  orgIdOf: (userId: string) => Promise<string>;
  listContacts: (orgId: string) => Promise<Contact[]>;
  getContact: (orgId: string, id: string) => Promise<Contact | null>;
  insertContacts: (orgId: string, drafts: readonly ContactDraft[]) => Promise<Contact[]>;
  updateContact: (orgId: string, id: string, patch: ContactPatch) => Promise<Contact | null>;
  listEvents: (orgId: string, contactId?: string) => Promise<CrmEvent[]>;
  addEvent: (orgId: string, event: NewEvent) => Promise<void>;
};
