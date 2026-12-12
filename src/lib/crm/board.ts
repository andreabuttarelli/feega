import { isSettled, type Stage } from './stages';
import type { Contact } from './types';

export type Filters = { stage?: Stage; tag?: string; minScore?: number; search?: string };

const NEVER = '9999-12-31';

export const sortByNextAction = (contacts: readonly Contact[]) => [...contacts].sort((a, b) => (a.nextActionAt ?? NEVER).localeCompare(b.nextActionAt ?? NEVER));

export const isOverdue = (contact: Contact, today: string) => contact.nextActionAt !== null && contact.nextActionAt < today;

export const dueByToday = (contacts: readonly Contact[], today: string) =>
  sortByNextAction(contacts.filter((contact) => contact.nextActionAt !== null && contact.nextActionAt <= today && !isSettled(contact.stage)));

const haystack = (contact: Contact) => [contact.name, contact.company, contact.email, contact.website, contact.country, contact.role, ...contact.tags].filter(Boolean).join(' ').toLowerCase();

export function filterContacts(contacts: readonly Contact[], filters: Filters): Contact[] {
  const needle = filters.search?.trim().toLowerCase();

  return contacts.filter(
    (contact) =>
      (!filters.stage || contact.stage === filters.stage) &&
      (!filters.tag || contact.tags.includes(filters.tag)) &&
      (!filters.minScore || (contact.score ?? 0) >= filters.minScore) &&
      (!needle || haystack(contact).includes(needle))
  );
}
